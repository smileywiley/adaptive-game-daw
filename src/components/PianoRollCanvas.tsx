import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useDawStore } from '../store/useDawStore';
import { audioEngine } from '../audio/audioEngine';
import { NoteRepeatHandle, startNoteRepeat } from '../audio/noteRepeat';
import {
  buildArpPool,
  formatMidiForScale,
  generateArpStepNotes,
  getBeatsPerBar,
  getNoteRole,
  getScaleMidiNotes,
  getScaleStepDelta,
  isPitchInScale,
  shiftMidiByScaleSteps,
  snapMidiToScale,
} from '../theory/musicTheory';
import { DRUM_LANES, getSectionStemIds, MidiNote } from '../types/daw';
import { ChordTrack } from './ChordTrack';
import { VelocityLane } from './VelocityLane';

const KEY_GUTTER_WIDTH = 108;
const BLACK_KEY_WIDTH = 70;
const BLACK_KEY_PCS = new Set([1, 3, 6, 8, 10]);
const BEAT_WIDTH_PX = 64;
const MELODIC_ROW_HEIGHT = 20;
const DRUM_ROW_HEIGHT = 46;
const MIN_MIDI = 24; // C1
const MAX_MIDI = 96; // C7

interface MoveNoteSnapshot {
  id: string;
  startBeat: number;
  midi: number;
  durationBeats: number;
}

type DragMode =
  | null
  | { type: 'draw'; midi: number; startBeat: number; endBeat: number }
  | { type: 'arp'; lastStepBeat: number; arpIndex: number }
  | {
      type: 'move';
      anchorId: string;
      anchorStartBeat: number;
      anchorMidi: number;
      offsetBeat: number;
      lastBeat: number;
      lastMidi: number;
      initialNotes: MoveNoteSnapshot[];
      didMutate: boolean;
      deleteOnClick: boolean;
    }
  | {
      type: 'marquee';
      startX: number;
      startY: number;
      curX: number;
      curY: number;
      baseSelectedIds: string[];
    }
  | {
      type: 'resize';
      noteId: string;
      startBeat: number;
      lastDur: number;
      didMutate: boolean;
    }
  | { type: 'erase' }
  | { type: 'scrub' }
  | {
      type: 'gutter';
      lastMidi: number;
      recorded?: {
        noteId: string;
        startBeat: number;
        startTimeMs: number;
        bpm: number;
        grid: number;
        totalBeats: number;
      };
    };

export const PianoRollCanvas: React.FC = () => {
  const project = useDawStore((s) => s.project);
  const section = useDawStore((s) => s.getActiveSection());
  const activeStemId = useDawStore((s) => s.activeStemId);
  const isPlaying = useDawStore((s) => s.isPlaying);
  const isRecording = useDawStore((s) => s.isRecording);
  const tool = useDawStore((s) => s.tool);
  const quantizeGrid = useDawStore((s) => s.quantizeGrid);
  const scaleLock = useDawStore((s) => s.scaleLock);
  const foldToScale = useDawStore((s) => s.foldToScale);
  const velocityLaneOpen = useDawStore((s) => s.velocityLaneOpen);
  const arpSettings = useDawStore((s) => s.arpSettings);
  const activeLiveMidis = useDawStore((s) => s.activeLiveMidis);
  const highlightedLegendTier = useDawStore((s) => s.highlightedLegendTier);
  const selectedNoteIds = useDawStore((s) => s.selectedNoteIds);

  const addNotes = useDawStore((s) => s.addNotes);
  const updateNote = useDawStore((s) => s.updateNote);
  const moveNotesBatch = useDawStore((s) => s.moveNotesBatch);
  const removeNote = useDawStore((s) => s.removeNote);
  const setSelectedNoteIds = useDawStore((s) => s.setSelectedNoteIds);
  const pushUndoSnapshot = useDawStore((s) => s.pushUndoSnapshot);
  const commitProjectChanges = useDawStore((s) => s.commitProjectChanges);
  const markAudioUnlocked = useDawStore((s) => s.markAudioUnlocked);
  const addLiveMidi = useDawStore((s) => s.addLiveMidi);
  const removeLiveMidi = useDawStore((s) => s.removeLiveMidi);
  const triggerScaleLockFlash = useDawStore((s) => s.triggerScaleLockFlash);

  const activeStem = section.stems[activeStemId];
  const beatsPerBar = getBeatsPerBar(project.timeSignature);
  const totalBeats = section.bars * beatsPerBar;
  const barWidthPx = beatsPerBar * BEAT_WIDTH_PX;
  const gridWidthPx = totalBeats * BEAT_WIDTH_PX;

  // Displayed MIDI rows from top (high) to bottom (low)
  const displayedMidis = useMemo(() => {
    if (activeStem.isDrum) {
      return DRUM_LANES.map((l) => l.midi);
    }
    if (foldToScale) {
      return getScaleMidiNotes(section.root, section.scaleId, MIN_MIDI, MAX_MIDI).reverse();
    }
    const all: number[] = [];
    for (let m = MAX_MIDI; m >= MIN_MIDI; m--) all.push(m);
    return all;
  }, [activeStem.isDrum, foldToScale, section.root, section.scaleId]);

  const midiToRowIdx = useMemo(() => {
    const map = new Map<number, number>();
    displayedMidis.forEach((m, idx) => map.set(m, idx));
    return map;
  }, [displayedMidis]);

  const rowHeight = activeStem.isDrum ? DRUM_ROW_HEIGHT : MELODIC_ROW_HEIGHT;
  const contentHeight = displayedMidis.length * rowHeight;

  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [scrollLeft, setScrollLeft] = useState(0);
  const [scrollTop, setScrollTop] = useState(0);
  const [viewport, setViewport] = useState({ width: 900, height: 420 });
  const dragRef = useRef<DragMode>(null);
  const hoverBarRef = useRef<number>(0);
  const hoverMidiRef = useRef<number | null>(null);
  const layoutRef = useRef({ displayedMidis, rowHeight });
  layoutRef.current = { displayedMidis, rowHeight };

  // Center vertically around C4 on initial mount or stem/fold switch
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    if (activeStem.isDrum) {
      el.scrollTop = 0;
      setScrollTop(0);
    } else {
      const { displayedMidis: rows, rowHeight: rh } = layoutRef.current;
      const targetMidi = activeStemId === '03_Bass' ? 45 : 64;
      const idx = rows.findIndex((m) => m <= targetMidi);
      const y = Math.max(0, (idx >= 0 ? idx : 16) * rh - el.clientHeight / 2);
      el.scrollTop = y;
      setScrollTop(y);
    }
  }, [activeStemId, activeStem.isDrum, foldToScale]);

  // Track container resize
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const obs = new ResizeObserver(() => {
      setViewport({ width: el.clientWidth, height: el.clientHeight });
    });
    obs.observe(el);
    setViewport({ width: el.clientWidth, height: el.clientHeight });
    return () => obs.disconnect();
  }, []);

  const hitTestNote = useCallback(
    (beat: number, midi: number): { note: MidiNote; isRightEdge: boolean } | null => {
      for (let i = activeStem.notes.length - 1; i >= 0; i--) {
        const n = activeStem.notes[i];
        if (n.midi === midi && beat >= n.startBeat && beat <= n.startBeat + n.durationBeats) {
          const noteWidthPx = n.durationBeats * BEAT_WIDTH_PX;
          const pxFromEnd = (n.startBeat + n.durationBeats - beat) * BEAT_WIDTH_PX;
          const resizeZonePx = Math.min(8, noteWidthPx * 0.3);
          return { note: n, isRightEdge: pxFromEnd <= resizeZonePx };
        }
      }
      return null;
    },
    [activeStem.notes],
  );

  const clientToGrid = useCallback(
    (clientX: number, clientY: number) => {
      const canvas = canvasRef.current;
      if (!canvas) return null;
      const rect = canvas.getBoundingClientRect();
      const x = clientX - rect.left;
      const y = clientY - rect.top;
      const worldX = x - KEY_GUTTER_WIDTH + scrollLeft;
      const worldY = y + scrollTop;
      const rowIdx = Math.floor(worldY / rowHeight);
      const clampedIdx = Math.max(0, Math.min(displayedMidis.length - 1, rowIdx));
      const rawMidi = displayedMidis[clampedIdx];
      const beat = worldX / BEAT_WIDTH_PX;
      return { x, y, worldX, worldY, rawMidi, beat, inGutter: x < KEY_GUTTER_WIDTH };
    },
    [displayedMidis, rowHeight, scrollLeft, scrollTop],
  );

  const renderCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = window.devicePixelRatio || 1;
    const w = viewport.width;
    const h = viewport.height;
    if (canvas.width !== Math.floor(w * dpr) || canvas.height !== Math.floor(h * dpr)) {
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

      ctx.save();
      ctx.scale(dpr, dpr);

      // Background
      ctx.fillStyle = '#09090b';
      ctx.fillRect(0, 0, w, h);

      const playheadBeat = audioEngine.getCurrentBeat();
      const activeBarForBadges =
        playheadBeat > 0
          ? Math.min(section.bars - 1, Math.floor(playheadBeat / beatsPerBar))
          : hoverBarRef.current;

      // --- 1. GRID AREA (clipped to right of key gutter) ---
      ctx.save();
      ctx.beginPath();
      ctx.rect(KEY_GUTTER_WIDTH, 0, w - KEY_GUTTER_WIDTH, h);
      ctx.clip();

      const firstRow = Math.max(0, Math.floor(scrollTop / rowHeight));
      const lastRow = Math.min(displayedMidis.length - 1, Math.ceil((scrollTop + h) / rowHeight));

      const activeHoverMidi =
        dragRef.current?.type === 'draw'
          ? dragRef.current.midi
          : dragRef.current?.type === 'move' || dragRef.current?.type === 'gutter'
            ? dragRef.current.lastMidi
            : hoverMidiRef.current;

      // Draw per-bar theory-aware row backgrounds
      for (let r = firstRow; r <= lastRow; r++) {
        const midi = displayedMidis[r];
        const y = r * rowHeight - scrollTop;
        const isHoveredRow = activeHoverMidi === midi;
        const isLiveRow = activeLiveMidis.includes(midi);

        if (activeStem.isDrum) {
          ctx.fillStyle = isLiveRow
            ? `${DRUM_LANES[r].color}33`
            : isHoveredRow
              ? 'rgba(34, 211, 238, 0.12)'
              : r % 2 === 0
                ? '#111114'
                : '#16161b';
          ctx.fillRect(KEY_GUTTER_WIDTH, y, w - KEY_GUTTER_WIDTH, rowHeight);
        } else {
          for (let bar = 0; bar < section.bars; bar++) {
            const barX = KEY_GUTTER_WIDTH + bar * barWidthPx - scrollLeft;
            if (barX + barWidthPx < KEY_GUTTER_WIDTH || barX > w) continue;

            const chord = section.chords[bar];
            const role = getNoteRole(midi, section.root, section.scaleId, chord);
            const isChordRole =
              role === 'root' || role === 'third' || role === 'fifth' || role === 'seventh';

            if (highlightedLegendTier) {
              const matches =
                (highlightedLegendTier === 'chord' && isChordRole) ||
                (highlightedLegendTier === 'scale' && role === 'scale') ||
                (highlightedLegendTier === 'outside' && role === 'outside');

              if (matches) {
                if (highlightedLegendTier === 'chord') {
                  ctx.fillStyle =
                    role === 'root' ? 'rgba(245, 158, 11, 0.45)' : 'rgba(245, 158, 11, 0.28)';
                } else if (highlightedLegendTier === 'scale') {
                  ctx.fillStyle = 'rgba(34, 211, 238, 0.30)';
                } else {
                  ctx.fillStyle = 'rgba(161, 161, 170, 0.24)';
                }
              } else {
                ctx.fillStyle = 'rgba(9, 9, 11, 0.92)';
              }
            } else if (role === 'root') {
              ctx.fillStyle = 'rgba(245, 158, 11, 0.22)';
            } else if (isChordRole) {
              ctx.fillStyle = 'rgba(245, 158, 11, 0.11)';
            } else if (role === 'scale') {
              ctx.fillStyle = 'rgba(34, 211, 238, 0.06)';
            } else {
              ctx.fillStyle = 'rgba(9, 9, 11, 0.82)';
            }
            ctx.fillRect(barX, y, barWidthPx, rowHeight);
          }

          if (isLiveRow) {
            ctx.fillStyle = 'rgba(245, 158, 11, 0.24)';
            ctx.fillRect(KEY_GUTTER_WIDTH, y, w - KEY_GUTTER_WIDTH, rowHeight);
          } else if (isHoveredRow) {
            ctx.fillStyle = 'rgba(255, 255, 255, 0.07)';
            ctx.fillRect(KEY_GUTTER_WIDTH, y, w - KEY_GUTTER_WIDTH, rowHeight);
          }
        }

        // Row horizontal divider
        ctx.strokeStyle = 'rgba(63, 63, 70, 0.35)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(KEY_GUTTER_WIDTH, y + rowHeight);
        ctx.lineTo(w, y + rowHeight);
        ctx.stroke();
      }

      // Vertical beat / subdivision / bar lines
      const stepsPerBeat = Math.round(1 / quantizeGrid);
      for (let step = 0; step <= totalBeats * stepsPerBeat; step++) {
        const beat = step / stepsPerBeat;
        const x = KEY_GUTTER_WIDTH + beat * BEAT_WIDTH_PX - scrollLeft;
        if (x < KEY_GUTTER_WIDTH || x > w) continue;

        const isBarLine = Math.abs(beat % beatsPerBar) < 0.001;
        const isBeatLine = Math.abs(beat % 1) < 0.001;

        ctx.strokeStyle = isBarLine
          ? 'rgba(161, 161, 170, 0.45)'
          : isBeatLine
            ? 'rgba(82, 82, 91, 0.42)'
            : 'rgba(63, 63, 70, 0.22)';
        ctx.lineWidth = isBarLine ? 1.5 : 1;
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
        ctx.stroke();
      }

      // Ghost notes from other unmuted melodic stems (when editing a melodic stem)
      if (!activeStem.isDrum) {
        for (const sid of getSectionStemIds(section)) {
          if (sid === activeStemId) continue;
          const other = section.stems[sid];
          if (other.isDrum || other.muted) continue;
          ctx.fillStyle = `${other.color}26`;
          for (const n of other.notes) {
            const rowIdx = midiToRowIdx.get(n.midi) ?? -1;
            if (rowIdx === -1) continue;
            const nx = KEY_GUTTER_WIDTH + n.startBeat * BEAT_WIDTH_PX - scrollLeft;
            const ny = rowIdx * rowHeight - scrollTop + 2;
            const nw = Math.max(6, n.durationBeats * BEAT_WIDTH_PX - 2);
            ctx.fillRect(nx, ny, nw, rowHeight - 4);
          }
        }
      }

      // Active stem notes
      const selectedSet = new Set(selectedNoteIds);
      for (const n of activeStem.notes) {
        const rowIdx = midiToRowIdx.get(n.midi) ?? -1;
        if (rowIdx === -1) continue;
        const nx = KEY_GUTTER_WIDTH + n.startBeat * BEAT_WIDTH_PX - scrollLeft;
        const ny = rowIdx * rowHeight - scrollTop + 2;
        const nw = Math.max(8, n.durationBeats * BEAT_WIDTH_PX - 2);
        const nh = rowHeight - 4;
        if (nx + nw < KEY_GUTTER_WIDTH || nx > w || ny + nh < 0 || ny > h) continue;

        const bar = Math.min(section.bars - 1, Math.floor(n.startBeat / beatsPerBar));
        const role = activeStem.isDrum
          ? 'root'
          : getNoteRole(n.midi, section.root, section.scaleId, section.chords[bar]);

        let fill = activeStem.color;
        if (activeStem.isDrum) {
          fill = DRUM_LANES[rowIdx]?.color ?? activeStem.color;
        } else if (role === 'outside') {
          fill = '#71717a';
        }

        const velNorm = Math.max(0.15, Math.min(1, n.velocity ?? 0.85));
        ctx.save();
        ctx.globalAlpha = 0.42 + velNorm * 0.58;
        ctx.fillStyle = fill;
        ctx.beginPath();
        ctx.roundRect(nx, ny, nw, nh, 4);
        ctx.fill();

        // Top highlight bevel
        ctx.fillStyle = 'rgba(255,255,255,0.22)';
        ctx.fillRect(nx + 2, ny + 1, Math.max(2, nw - 4), 2);
        ctx.restore();

        // Subtle bottom velocity indicator bar (shows ghost notes vs accents clearly)
        const velBarW = Math.max(2, Math.round((nw - 4) * velNorm));
        ctx.fillStyle = 'rgba(9,9,11,0.38)';
        ctx.fillRect(nx + 2, ny + nh - 3, Math.max(2, nw - 4), 2);
        ctx.fillStyle = 'rgba(255,255,255,0.65)';
        ctx.fillRect(nx + 2, ny + nh - 3, velBarW, 2);

        // Selected note crisp outline
        if (selectedSet.has(n.id)) {
          ctx.strokeStyle = '#f8fafc';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.roundRect(nx + 0.5, ny + 0.5, nw - 1, nh - 1, 4);
          ctx.stroke();
        }

        // Note label inside wider notes
        if (nw >= 26 && !activeStem.isDrum) {
          ctx.fillStyle = '#09090b';
          ctx.font = 'bold 10px ui-monospace, SFMono-Regular, monospace';
          ctx.fillText(formatMidiForScale(n.midi, section.root, section.scaleId), nx + 4, ny + nh - 4);
        }
      }

      // Drag preview for Pen tool
      if (dragRef.current?.type === 'draw') {
        const d = dragRef.current;
        const rowIdx = midiToRowIdx.get(d.midi) ?? -1;
        if (rowIdx !== -1) {
          const start = Math.min(d.startBeat, d.endBeat);
          const dur = Math.max(quantizeGrid, Math.abs(d.endBeat - d.startBeat) + quantizeGrid);
          const nx = KEY_GUTTER_WIDTH + start * BEAT_WIDTH_PX - scrollLeft;
          const ny = rowIdx * rowHeight - scrollTop + 2;
          ctx.fillStyle = 'rgba(245, 158, 11, 0.55)';
          ctx.strokeStyle = '#fbbf24';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.roundRect(nx, ny, dur * BEAT_WIDTH_PX - 2, rowHeight - 4, 4);
          ctx.fill();
          ctx.stroke();
        }
      }

      // Marquee box-selection rectangle
      if (dragRef.current?.type === 'marquee') {
        const m = dragRef.current;
        const rx = Math.min(m.startX, m.curX);
        const ry = Math.min(m.startY, m.curY);
        const rw = Math.abs(m.curX - m.startX);
        const rh = Math.abs(m.curY - m.startY);
        ctx.fillStyle = 'rgba(34, 211, 238, 0.14)';
        ctx.strokeStyle = 'rgba(34, 211, 238, 0.85)';
        ctx.lineWidth = 1.5;
        ctx.fillRect(rx, ry, rw, rh);
        ctx.strokeRect(rx, ry, rw, rh);
      }

      // 60 FPS Playhead line + draggable top handle
      const playX = KEY_GUTTER_WIDTH + playheadBeat * BEAT_WIDTH_PX - scrollLeft;
      if (playX >= KEY_GUTTER_WIDTH && playX <= w) {
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(playX, 0);
        ctx.lineTo(playX, h);
        ctx.stroke();

        // Top amber scrub handle
        ctx.fillStyle = '#fbbf24';
        ctx.beginPath();
        ctx.moveTo(playX - 7, 0);
        ctx.lineTo(playX + 7, 0);
        ctx.lineTo(playX + 7, 8);
        ctx.lineTo(playX, 15);
        ctx.lineTo(playX - 7, 8);
        ctx.closePath();
        ctx.fill();
      }

      ctx.restore();

      // --- 2. LEFT PIANO KEYS / DRUM LANE GUTTER ---
      ctx.fillStyle = '#121216';
      ctx.fillRect(0, 0, KEY_GUTTER_WIDTH, h);

      if (activeStem.isDrum) {
        for (let r = firstRow; r <= lastRow; r++) {
          const midi = displayedMidis[r];
          const y = r * rowHeight - scrollTop;
          const isLive = activeLiveMidis.includes(midi);
          const isHovered = activeHoverMidi === midi;
          const lane = DRUM_LANES[r];

          ctx.fillStyle = isLive
            ? `${lane.color}44`
            : isHovered
              ? '#272730'
              : '#18181b';
          ctx.fillRect(0, y, KEY_GUTTER_WIDTH - 1, rowHeight - 1);
          ctx.fillStyle = lane.color;
          ctx.fillRect(0, y, isHovered ? 6 : 4, rowHeight - 1);

          ctx.fillStyle = isHovered ? '#ffffff' : '#f4f4f5';
          ctx.font = 'bold 11px system-ui, sans-serif';
          ctx.fillText(lane.name, 10, y + 19);

          ctx.fillStyle = isHovered ? '#cbd5e1' : '#71717a';
          ctx.font = '9px system-ui, sans-serif';
          ctx.fillText(lane.shortName, 10, y + 34);
        }
      } else {
        const chord = section.chords[activeBarForBadges];
        const extFirstRow = Math.max(0, firstRow - 1);
        const extLastRow = Math.min(displayedMidis.length - 1, lastRow + 1);

        const getBadgeForRole = (role: string) =>
          role === 'root'
            ? 'R'
            : role === 'third'
              ? '3'
              : role === 'fifth'
                ? '5'
                : role === 'seventh'
                  ? '7'
                  : null;

        const NOTE_LABEL_X = 24;
        const drawRoleBadge = (badge: string | null, role: string, rowY: number) => {
          if (!badge) return;
          const bx = 3;
          const by = rowY + 3;
          const bw = 16;
          const bh = rowHeight - 6;
          ctx.fillStyle = role === 'root' ? '#f59e0b' : '#fcd34d';
          ctx.strokeStyle = role === 'root' ? '#78350f' : '#92400e';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.roundRect(bx, by, bw, bh, 3);
          ctx.fill();
          ctx.stroke();

          ctx.fillStyle = '#09090b';
          ctx.font = 'bold 9px ui-monospace, SFMono-Regular, monospace';
          ctx.fillText(badge, bx + 5, rowY + rowHeight - 6);
        };

        // Pass 1: White keys (wider, overlapping into adjacent black-key halves like a real piano)
        for (let r = extFirstRow; r <= extLastRow; r++) {
          const midi = displayedMidis[r];
          const pc = midi % 12;
          if (BLACK_KEY_PCS.has(pc)) continue;

          const y = r * rowHeight - scrollTop;
          const isLive = activeLiveMidis.includes(midi);
          const isHovered = activeHoverMidi === midi;
          const role = getNoteRole(midi, section.root, section.scaleId, chord);

          // In chromatic mode, white keys expand into half of adjacent black-key rows
          const expandUp = !foldToScale && BLACK_KEY_PCS.has((pc + 1) % 12) ? rowHeight * 0.5 : 0;
          const expandDown = !foldToScale && BLACK_KEY_PCS.has((pc + 11) % 12) ? rowHeight * 0.5 : 0;
          const keyTop = y - expandUp;
          const keyHeight = rowHeight + expandUp + expandDown;

          if (isLive) {
            ctx.fillStyle = '#f59e0b';
          } else if (isHovered) {
            ctx.fillStyle = dragRef.current?.type === 'draw' ? '#fde68a' : '#bae6fd';
          } else if (role === 'outside') {
            ctx.fillStyle = '#9ca3af';
          } else {
            ctx.fillStyle = '#e4e4e7';
          }
          ctx.fillRect(0, keyTop, KEY_GUTTER_WIDTH - 1, keyHeight);

          // Crisp key seam divider at bottom of white key
          ctx.strokeStyle = '#52525b';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(0, keyTop + keyHeight - 0.5);
          ctx.lineTo(KEY_GUTTER_WIDTH - 1, keyTop + keyHeight - 0.5);
          ctx.stroke();

          // Subtle right-edge hover accent
          if (isHovered && !isLive) {
            ctx.fillStyle = dragRef.current?.type === 'draw' ? '#d97706' : '#0284c7';
            ctx.fillRect(KEY_GUTTER_WIDTH - 4, keyTop, 3, keyHeight - 1);
          }

          // Chord-tone role badge (R, 3, 5, 7) on far left
          drawRoleBadge(getBadgeForRole(role), role, y);

          // White key note name (aligned vertically with black keys)
          ctx.fillStyle = isLive
            ? '#09090b'
            : isHovered
              ? '#09090b'
              : role === 'outside'
                ? '#3f3f46'
                : '#18181b';
          ctx.font = isHovered || pc === 0
            ? 'bold 10px ui-monospace, SFMono-Regular, monospace'
            : '10px ui-monospace, SFMono-Regular, monospace';
          ctx.fillText(formatMidiForScale(midi, section.root, section.scaleId), NOTE_LABEL_X, y + rowHeight - 6);
        }

        // Pass 2: Shorter Black keys drawn ON TOP of white keys on the left side
        for (let r = extFirstRow; r <= extLastRow; r++) {
          const midi = displayedMidis[r];
          const pc = midi % 12;
          if (!BLACK_KEY_PCS.has(pc)) continue;

          const y = r * rowHeight - scrollTop;
          const isLive = activeLiveMidis.includes(midi);
          const isHovered = activeHoverMidi === midi;
          const role = getNoteRole(midi, section.root, section.scaleId, chord);

          // In Fold-to-Scale mode, fill subtle background behind right half of a black-key row
          if (foldToScale) {
            ctx.fillStyle = isHovered ? '#1e3a4a' : '#18181b';
            ctx.fillRect(0, y, KEY_GUTTER_WIDTH - 1, rowHeight - 1);
          }

          if (isLive) {
            ctx.fillStyle = '#f59e0b';
          } else if (isHovered) {
            ctx.fillStyle = dragRef.current?.type === 'draw' ? '#b45309' : '#0369a1';
          } else if (role === 'outside') {
            ctx.fillStyle = '#09090b';
          } else {
            ctx.fillStyle = '#18181b';
          }

          const bkY = y + 1;
          const bkH = rowHeight - 2;
          ctx.beginPath();
          ctx.roundRect(0, bkY, BLACK_KEY_WIDTH, bkH, [0, 3, 3, 0]);
          ctx.fill();

          // Subtle 3D border on black key cap
          ctx.strokeStyle = isHovered ? '#38bdf8' : '#3f3f46';
          ctx.lineWidth = 1;
          ctx.stroke();

          // Chord-tone role badge (R, 3, 5, 7) on far left
          drawRoleBadge(getBadgeForRole(role), role, y);

          // Black key note name (aligned vertically with white keys)
          ctx.fillStyle = isLive
            ? '#09090b'
            : isHovered
              ? '#ffffff'
              : role === 'outside'
                ? '#71717a'
                : '#e4e4e7';
          ctx.font = isHovered
            ? 'bold 10px ui-monospace, SFMono-Regular, monospace'
            : '10px ui-monospace, SFMono-Regular, monospace';
          ctx.fillText(formatMidiForScale(midi, section.root, section.scaleId), NOTE_LABEL_X, y + rowHeight - 6);
        }
      }

      // Gutter right divider
      ctx.strokeStyle = '#3f3f46';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(KEY_GUTTER_WIDTH, 0);
      ctx.lineTo(KEY_GUTTER_WIDTH, h);
      ctx.stroke();

      ctx.restore();
  }, [
    viewport,
    scrollLeft,
    scrollTop,
    displayedMidis,
    midiToRowIdx,
    rowHeight,
    section,
    activeStem,
    activeStemId,
    beatsPerBar,
    barWidthPx,
    totalBeats,
    quantizeGrid,
    foldToScale,
    activeLiveMidis,
    highlightedLegendTier,
    selectedNoteIds,
  ]);

  // Immediately redraw playhead when Stop or Seek moves it while paused/stopped
  useEffect(() => {
    return audioEngine.subscribePlayheadChange(() => {
      renderCanvas();
    });
  }, [renderCanvas]);

  // Keyboard shortcuts for multi-note selection & pitch shifting
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }

      const state = useDawStore.getState();
      if (
        state.presetModalOpen ||
        state.instrumentModalOpen ||
        state.drumKitBuilderOpen ||
        state.exportModalOpen ||
        state.flowMapOpen ||
        state.sequenceModalOpen ||
        state.helpModalTopic !== null
      ) {
        return;
      }

      const stem = state.getActiveSection().stems[state.activeStemId];
      if (!stem) return;

      // Ctrl/Cmd + A: select all notes in active stem
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'a') {
        e.preventDefault();
        state.setSelectedNoteIds(stem.notes.map((n) => n.id));
        return;
      }

      // Ctrl/Cmd + D: duplicate selected notes
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'd' && state.selectedNoteIds.length > 0) {
        e.preventDefault();
        state.duplicateNotes(state.activeStemId, state.selectedNoteIds);
        return;
      }

      if (e.key === 'Escape' && state.selectedNoteIds.length > 0) {
        state.setSelectedNoteIds([]);
        return;
      }

      if ((e.key === 'Delete' || e.key === 'Backspace') && state.selectedNoteIds.length > 0) {
        e.preventDefault();
        state.removeNotes(state.activeStemId, state.selectedNoteIds);
        return;
      }

      if ((e.key === 'ArrowUp' || e.key === 'ArrowDown') && state.selectedNoteIds.length > 0) {
        e.preventDefault();
        const dir = e.key === 'ArrowUp' ? 1 : -1;
        if (e.shiftKey && !stem.isDrum) {
          state.shiftNotesPitch(state.activeStemId, state.selectedNoteIds, dir * 12, 'semitone');
        } else {
          const mode = !stem.isDrum && state.scaleLock ? 'scale' : 'semitone';
          state.shiftNotesPitch(state.activeStemId, state.selectedNoteIds, dir, mode);
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Render on-demand when idle; run 60 FPS playhead loop only while playing
  useEffect(() => {
    renderCanvas();
    if (!isPlaying) return;
    let rafId = 0;
    const tick = () => {
      renderCanvas();
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [renderCanvas, isPlaying]);

  const resolveGutterMidi = (pos: { x: number; worldY: number; rawMidi: number }): number => {
    if (
      !activeStem.isDrum &&
      !foldToScale &&
      pos.x > BLACK_KEY_WIDTH &&
      BLACK_KEY_PCS.has(pos.rawMidi % 12)
    ) {
      const localY = ((pos.worldY % rowHeight) + rowHeight) % rowHeight;
      return localY < rowHeight * 0.5
        ? Math.min(MAX_MIDI, pos.rawMidi + 1)
        : Math.max(MIN_MIDI, pos.rawMidi - 1);
    }
    return pos.rawMidi;
  };

  const isGutterKeyLockedOut = (midi: number): boolean =>
    !activeStem.isDrum && scaleLock && !isPitchInScale(midi, section.root, section.scaleId);

  type GutterRecordedMeta = {
    noteId: string;
    startBeat: number;
    startTimeMs: number;
    bpm: number;
    grid: number;
    totalBeats: number;
  };

  interface ActiveGutterPointer {
    stemId: typeof activeStemId;
    midi: number | null;
    lastHoveredMidi: number;
    repeatHandle?: NoteRepeatHandle;
    recorded?: GutterRecordedMeta;
  }

  const activeGutterPointersRef = useRef<Map<number, ActiveGutterPointer>>(new Map());

  const stopGutterPointer = (pointerId: number, keepEntry = false) => {
    const entry = activeGutterPointersRef.current.get(pointerId);
    if (!entry) return;
    if (!keepEntry) {
      activeGutterPointersRef.current.delete(pointerId);
    }
    entry.repeatHandle?.stop();

    if (entry.midi !== null) {
      const releasedMidi = entry.midi;
      entry.midi = null;
      const stillHeldByOther = Array.from(activeGutterPointersRef.current.values()).some(
        (other) => other.stemId === entry.stemId && other.midi === releasedMidi,
      );
      if (!stillHeldByOther) {
        if (!entry.repeatHandle) {
          audioEngine.noteOff(entry.stemId, releasedMidi);
        }
        removeLiveMidi(releasedMidi);
      }
    }

    if (entry.recorded) {
      const { noteId, startBeat, startTimeMs, bpm, grid, totalBeats: maxBeats } = entry.recorded;
      const heldBeats = ((performance.now() - startTimeMs) / 1000) * (bpm / 60);
      const quantizedDur = Math.round(heldBeats / grid) * grid;
      const finalDur = Math.max(grid, Math.min(maxBeats - startBeat, quantizedDur));
      if (finalDur > grid) {
        updateNote(entry.stemId, noteId, { durationBeats: finalDur }, true);
      }
      entry.recorded = undefined;
    }
  };

  const startGutterPointer = (pointerId: number, midi: number) => {
    if (activeGutterPointersRef.current.has(pointerId)) {
      stopGutterPointer(pointerId, true);
    }

    if (isGutterKeyLockedOut(midi)) {
      // Keep pointerId tracked during drag so glissando resumes on the next in-scale key
      activeGutterPointersRef.current.set(pointerId, {
        stemId: activeStem.id,
        midi: null,
        lastHoveredMidi: midi,
      });
      triggerScaleLockFlash();
      return;
    }

    if (useDawStore.getState().noteRepeatEnabled) {
      const repeatHandle = startNoteRepeat(
        activeStem.id,
        activeStem.instrumentId,
        [midi],
        0.85,
        activeStem.isDrum,
      );
      activeGutterPointersRef.current.set(pointerId, {
        stemId: activeStem.id,
        midi,
        lastHoveredMidi: midi,
        repeatHandle,
      });
      addLiveMidi(midi);
      return;
    }

    void audioEngine.noteOn(activeStem.id, activeStem.instrumentId, midi, 0.85);
    addLiveMidi(midi);

    let recorded: GutterRecordedMeta | undefined;
    if (isPlaying && isRecording) {
      const rawBeat = audioEngine.getCurrentBeat();
      const quantized = Math.round(rawBeat / quantizeGrid) * quantizeGrid;
      const startBeat = quantized >= totalBeats ? 0 : quantized;
      const createdIds = addNotes(activeStemId, [
        {
          midi,
          startBeat,
          durationBeats: activeStem.isDrum ? Math.max(quantizeGrid, 0.25) : quantizeGrid,
          velocity: 0.85,
        },
      ]);
      if (!activeStem.isDrum && createdIds[0]) {
        recorded = {
          noteId: createdIds[0],
          startBeat,
          startTimeMs: performance.now(),
          bpm: project.bpm,
          grid: quantizeGrid,
          totalBeats,
        };
      }
    }

    activeGutterPointersRef.current.set(pointerId, {
      stemId: activeStem.id,
      midi,
      lastHoveredMidi: midi,
      recorded,
    });
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    const suppressLongPress = (e: TouchEvent) => {
      e.preventDefault();
    };
    const onWindowPointerEnd = (e: PointerEvent) => {
      if (activeGutterPointersRef.current.has(e.pointerId)) {
        stopGutterPointer(e.pointerId);
        renderCanvas();
      }
    };
    const releaseAllGutter = () => {
      for (const pid of Array.from(activeGutterPointersRef.current.keys())) {
        stopGutterPointer(pid);
      }
    };
    const handleVisibility = () => {
      if (document.hidden) releaseAllGutter();
    };

    canvas?.addEventListener('touchstart', suppressLongPress, { passive: false });
    window.addEventListener('pointerup', onWindowPointerEnd);
    window.addEventListener('pointercancel', onWindowPointerEnd);
    window.addEventListener('blur', releaseAllGutter);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      canvas?.removeEventListener('touchstart', suppressLongPress);
      window.removeEventListener('pointerup', onWindowPointerEnd);
      window.removeEventListener('pointercancel', onWindowPointerEnd);
      window.removeEventListener('blur', releaseAllGutter);
      document.removeEventListener('visibilitychange', handleVisibility);
      releaseAllGutter();
    };
  }, []);

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const pos = clientToGrid(e.clientX, e.clientY);
    if (!pos) return;
    markAudioUnlocked();

    // Left gutter click/drag: multi-touch sustain / drum hit, glissando, and live-record if armed
    if (pos.inGutter) {
      const clickedMidi = resolveGutterMidi(pos);
      startGutterPointer(e.pointerId, clickedMidi);
      renderCanvas();
      return;
    }

    // Grab draggable playhead handle (top 18px near playX) or playhead line in Select mode
    const playX = KEY_GUTTER_WIDTH + audioEngine.getCurrentBeat() * BEAT_WIDTH_PX - scrollLeft;
    const nearPlayhead = Math.abs(pos.x - playX) <= 10;
    if (nearPlayhead && (pos.y <= 20 || tool === 'select')) {
      const targetBeat = e.altKey
        ? pos.beat
        : Math.round(pos.beat / quantizeGrid) * quantizeGrid;
      audioEngine.seekToBeat(targetBeat);
      dragRef.current = { type: 'scrub' };
      renderCanvas();
      return;
    }

    if (pos.beat < 0 || pos.beat >= totalBeats) return;
    const bar = Math.min(section.bars - 1, Math.floor(pos.beat / beatsPerBar));
    hoverBarRef.current = bar;

    // Right-click always erases note under cursor
    if (e.button === 2) {
      const hit = hitTestNote(pos.beat, pos.rawMidi);
      if (hit) removeNote(activeStemId, hit.note.id);
      return;
    }

    const snappedBeat = Math.floor(pos.beat / quantizeGrid) * quantizeGrid;
    const hit = hitTestNote(pos.beat, pos.rawMidi);

    if (tool === 'erase') {
      if (hit) removeNote(activeStemId, hit.note.id);
      dragRef.current = { type: 'erase' };
      return;
    }

    if (tool === 'select') {
      if (hit) {
        if (hit.isRightEdge) {
          pushUndoSnapshot();
          dragRef.current = {
            type: 'resize',
            noteId: hit.note.id,
            startBeat: hit.note.startBeat,
            lastDur: hit.note.durationBeats,
            didMutate: false,
          };
        } else {
          const isAlreadySelected = selectedNoteIds.includes(hit.note.id);
          let moveIds: string[];
          if (e.shiftKey) {
            if (isAlreadySelected) {
              setSelectedNoteIds(selectedNoteIds.filter((id) => id !== hit.note.id));
              return;
            }
            moveIds = [...selectedNoteIds, hit.note.id];
            setSelectedNoteIds(moveIds);
          } else if (isAlreadySelected) {
            moveIds = selectedNoteIds;
          } else {
            moveIds = [hit.note.id];
            setSelectedNoteIds(moveIds);
          }

          const moveSet = new Set(moveIds);
          const initialNotes: MoveNoteSnapshot[] = activeStem.notes
            .filter((n) => moveSet.has(n.id))
            .map((n) => ({
              id: n.id,
              startBeat: n.startBeat,
              midi: n.midi,
              durationBeats: n.durationBeats,
            }));

          void audioEngine.auditionNote(activeStem.id, activeStem.instrumentId, hit.note.midi, 0.22, 0.82);
          dragRef.current = {
            type: 'move',
            anchorId: hit.note.id,
            anchorStartBeat: hit.note.startBeat,
            anchorMidi: hit.note.midi,
            offsetBeat: pos.beat - hit.note.startBeat,
            lastBeat: hit.note.startBeat,
            lastMidi: hit.note.midi,
            initialNotes,
            didMutate: false,
            deleteOnClick: false,
          };
          renderCanvas();
        }
      } else {
        // Click/drag empty space in Select mode: start marquee box-selection
        const baseSelectedIds = e.shiftKey ? [...selectedNoteIds] : [];
        if (!e.shiftKey && selectedNoteIds.length > 0) {
          setSelectedNoteIds([]);
        }
        dragRef.current = {
          type: 'marquee',
          startX: pos.x,
          startY: pos.y,
          curX: pos.x,
          curY: pos.y,
          baseSelectedIds,
        };
        renderCanvas();
      }
      return;
    }

    if (tool === 'arp' && !activeStem.isDrum) {
      const chord = section.chords[bar];
      const baseOctave = Math.max(2, Math.min(5, Math.floor(pos.rawMidi / 12) - 1));
      const pool = buildArpPool(chord, baseOctave, arpSettings.octaves, arpSettings.pattern, pos.rawMidi);
      const stepNotes = generateArpStepNotes(0, snappedBeat, quantizeGrid, pool, arpSettings, totalBeats);
      if (stepNotes.length > 0) {
        addNotes(activeStemId, stepNotes);
        void audioEngine.auditionNote(
          activeStem.id,
          activeStem.instrumentId,
          stepNotes[0].midi,
          0.18,
          stepNotes[0].velocity,
        );
      }
      dragRef.current = { type: 'arp', lastStepBeat: snappedBeat, arpIndex: 1 };
      return;
    }

    // Pen tool: right edge resizes; body drags to move (with pitch audition) or deletes on click without drag
    if (hit) {
      if (hit.isRightEdge) {
        pushUndoSnapshot();
        dragRef.current = {
          type: 'resize',
          noteId: hit.note.id,
          startBeat: hit.note.startBeat,
          lastDur: hit.note.durationBeats,
          didMutate: false,
        };
      } else {
        const isMultiSelected = selectedNoteIds.length > 1 && selectedNoteIds.includes(hit.note.id);
        const moveSet = new Set(isMultiSelected ? selectedNoteIds : [hit.note.id]);
        const initialNotes: MoveNoteSnapshot[] = activeStem.notes
          .filter((n) => moveSet.has(n.id))
          .map((n) => ({
            id: n.id,
            startBeat: n.startBeat,
            midi: n.midi,
            durationBeats: n.durationBeats,
          }));
        void audioEngine.auditionNote(activeStem.id, activeStem.instrumentId, hit.note.midi, 0.22, 0.82);
        dragRef.current = {
          type: 'move',
          anchorId: hit.note.id,
          anchorStartBeat: hit.note.startBeat,
          anchorMidi: hit.note.midi,
          offsetBeat: pos.beat - hit.note.startBeat,
          lastBeat: hit.note.startBeat,
          lastMidi: hit.note.midi,
          initialNotes,
          didMutate: false,
          deleteOnClick: !isMultiSelected,
        };
        renderCanvas();
      }
      return;
    }

    const finalMidi =
      !activeStem.isDrum && scaleLock && !e.altKey
        ? snapMidiToScale(pos.rawMidi, section.root, section.scaleId)
        : pos.rawMidi;

    void audioEngine.auditionNote(activeStem.id, activeStem.instrumentId, finalMidi, 0.22, 0.82);
    dragRef.current = {
      type: 'draw',
      midi: finalMidi,
      startBeat: snappedBeat,
      endBeat: snappedBeat,
    };
    renderCanvas();
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const pos = clientToGrid(e.clientX, e.clientY);
    if (!pos) return;

    let needsRedraw = false;
    const hoveredMidi = pos.inGutter ? resolveGutterMidi(pos) : pos.rawMidi;
    if (hoveredMidi !== hoverMidiRef.current) {
      hoverMidiRef.current = hoveredMidi;
      needsRedraw = true;
    }

    if (!pos.inGutter && pos.beat >= 0 && pos.beat < totalBeats) {
      const nextHoverBar = Math.min(section.bars - 1, Math.floor(pos.beat / beatsPerBar));
      if (nextHoverBar !== hoverBarRef.current) {
        hoverBarRef.current = nextHoverBar;
        needsRedraw = true;
      }
    }

    const activeGutter = activeGutterPointersRef.current.get(e.pointerId);
    if (activeGutter) {
      const nextMidi = resolveGutterMidi(pos);
      if (nextMidi !== activeGutter.lastHoveredMidi) {
        startGutterPointer(e.pointerId, nextMidi);
        renderCanvas();
      }
      return;
    }

    const drag = dragRef.current;
    if (!drag) {
      if (needsRedraw && !isPlaying) renderCanvas();
      return;
    }

    const snappedBeat = Math.max(
      0,
      Math.min(totalBeats - quantizeGrid, Math.floor(pos.beat / quantizeGrid) * quantizeGrid),
    );

    if (drag.type === 'scrub') {
      const clampedBeat = Math.max(0, Math.min(totalBeats - 0.01, pos.beat));
      const targetBeat = e.altKey
        ? clampedBeat
        : Math.round(clampedBeat / quantizeGrid) * quantizeGrid;
      audioEngine.seekToBeat(targetBeat);
      renderCanvas();
      return;
    }

    if (drag.type === 'marquee') {
      drag.curX = pos.x;
      drag.curY = pos.y;
      const rx1 = Math.min(drag.startX, drag.curX);
      const rx2 = Math.max(drag.startX, drag.curX);
      const ry1 = Math.min(drag.startY, drag.curY);
      const ry2 = Math.max(drag.startY, drag.curY);

      const nextSelected = new Set<string>(drag.baseSelectedIds);
      for (const n of activeStem.notes) {
        const rowIdx = midiToRowIdx.get(n.midi) ?? -1;
        if (rowIdx === -1) continue;
        const nx1 = KEY_GUTTER_WIDTH + n.startBeat * BEAT_WIDTH_PX - scrollLeft;
        const nx2 = nx1 + Math.max(8, n.durationBeats * BEAT_WIDTH_PX - 2);
        const ny1 = rowIdx * rowHeight - scrollTop + 2;
        const ny2 = ny1 + (rowHeight - 4);
        if (nx2 >= rx1 && nx1 <= rx2 && ny2 >= ry1 && ny1 <= ry2) {
          nextSelected.add(n.id);
        }
      }
      setSelectedNoteIds(Array.from(nextSelected));
      renderCanvas();
      return;
    }

    if (drag.type === 'draw') {
      const nextMidi =
        !activeStem.isDrum && scaleLock && !e.altKey
          ? snapMidiToScale(pos.rawMidi, section.root, section.scaleId)
          : pos.rawMidi;

      if (nextMidi !== drag.midi) {
        // Commit the note on the previous row before starting a fresh note on the new row
        const prevStart = Math.min(drag.startBeat, drag.endBeat);
        const prevDur = Math.max(
          quantizeGrid,
          Math.abs(drag.endBeat - drag.startBeat) + quantizeGrid,
        );
        addNotes(activeStemId, [
          {
            midi: drag.midi,
            startBeat: prevStart,
            durationBeats: prevDur,
            velocity: 0.85,
          },
        ]);

        drag.midi = nextMidi;
        drag.startBeat = snappedBeat;
        drag.endBeat = snappedBeat;
        void audioEngine.auditionNote(activeStem.id, activeStem.instrumentId, nextMidi, 0.22, 0.82);
        needsRedraw = true;
      } else if (drag.endBeat !== snappedBeat) {
        drag.endBeat = snappedBeat;
        needsRedraw = true;
      }
      if (needsRedraw) renderCanvas();
    } else if (drag.type === 'erase') {
      const hit = hitTestNote(pos.beat, pos.rawMidi);
      if (hit) removeNote(activeStemId, hit.note.id);
    } else if (drag.type === 'resize') {
      const nextDur = Math.max(
        quantizeGrid,
        Math.round((pos.beat - drag.startBeat) / quantizeGrid) * quantizeGrid,
      );
      if (nextDur !== drag.lastDur) {
        drag.lastDur = nextDur;
        drag.didMutate = true;
        updateNote(activeStemId, drag.noteId, { durationBeats: nextDur }, false);
      }
    } else if (drag.type === 'move') {
      const rawAnchorBeat = Math.round((pos.beat - drag.offsetBeat) / quantizeGrid) * quantizeGrid;
      let beatDelta = rawAnchorBeat - drag.anchorStartBeat;
      // Clamp beatDelta so every note in the selection stays within [0, totalBeats - durationBeats]
      let minAllowedDelta = -Infinity;
      let maxAllowedDelta = Infinity;
      for (const n of drag.initialNotes) {
        minAllowedDelta = Math.max(minAllowedDelta, -n.startBeat);
        maxAllowedDelta = Math.min(maxAllowedDelta, totalBeats - n.durationBeats - n.startBeat);
      }
      beatDelta = Math.max(minAllowedDelta, Math.min(maxAllowedDelta, beatDelta));
      const nextBeat = drag.anchorStartBeat + beatDelta;

      const nextMidi =
        !activeStem.isDrum && scaleLock && !e.altKey
          ? snapMidiToScale(pos.rawMidi, section.root, section.scaleId)
          : pos.rawMidi;

      if (nextBeat !== drag.lastBeat || nextMidi !== drag.lastMidi) {
        if (!drag.didMutate) {
          pushUndoSnapshot();
          drag.didMutate = true;
        }
        if (nextMidi !== drag.lastMidi) {
          void audioEngine.auditionNote(activeStem.id, activeStem.instrumentId, nextMidi, 0.22, 0.82);
        }
        drag.lastBeat = nextBeat;
        drag.lastMidi = nextMidi;

        const useScaleSteps = !activeStem.isDrum && scaleLock && !e.altKey;
        const scaleStepDelta = useScaleSteps
          ? getScaleStepDelta(drag.anchorMidi, nextMidi, section.root, section.scaleId, MIN_MIDI, MAX_MIDI)
          : 0;
        const semitoneDelta = nextMidi - drag.anchorMidi;
        const anchorRowIdx = midiToRowIdx.get(drag.anchorMidi) ?? -1;
        const nextRowIdx = midiToRowIdx.get(nextMidi) ?? -1;
        const drumRowDelta = anchorRowIdx !== -1 && nextRowIdx !== -1 ? nextRowIdx - anchorRowIdx : 0;

        const updates = drag.initialNotes.map((n) => {
          let movedMidi = n.midi;
          if (activeStem.isDrum) {
            const origIdx = midiToRowIdx.get(n.midi) ?? -1;
            if (origIdx !== -1) {
              const clampedIdx = Math.max(0, Math.min(displayedMidis.length - 1, origIdx + drumRowDelta));
              movedMidi = displayedMidis[clampedIdx];
            }
          } else if (useScaleSteps) {
            movedMidi = shiftMidiByScaleSteps(
              n.midi,
              section.root,
              section.scaleId,
              scaleStepDelta,
              MIN_MIDI,
              MAX_MIDI,
            );
          } else {
            movedMidi = Math.max(MIN_MIDI, Math.min(MAX_MIDI, n.midi + semitoneDelta));
          }
          return {
            id: n.id,
            startBeat: n.startBeat + beatDelta,
            midi: movedMidi,
          };
        });

        moveNotesBatch(activeStemId, updates, false);
      }
    } else if (drag.type === 'arp' && !activeStem.isDrum) {
      if (snappedBeat !== drag.lastStepBeat) {
        const bar = Math.min(section.bars - 1, Math.floor(snappedBeat / beatsPerBar));
        const chord = section.chords[bar];
        const baseOctave = Math.max(2, Math.min(5, Math.floor(pos.rawMidi / 12) - 1));
        const pool = buildArpPool(chord, baseOctave, arpSettings.octaves, arpSettings.pattern, pos.rawMidi);
        const stepNotes = generateArpStepNotes(
          drag.arpIndex,
          snappedBeat,
          quantizeGrid,
          pool,
          arpSettings,
          totalBeats,
        );
        if (stepNotes.length > 0) {
          addNotes(activeStemId, stepNotes);
          void audioEngine.auditionNote(
            activeStem.id,
            activeStem.instrumentId,
            stepNotes[0].midi,
            0.14,
            stepNotes[0].velocity,
          );
        }
        drag.lastStepBeat = snappedBeat;
        drag.arpIndex += 1;
      }
    }
  };

  const handlePointerUp = (e?: React.PointerEvent<HTMLCanvasElement>) => {
    if (e && activeGutterPointersRef.current.has(e.pointerId)) {
      stopGutterPointer(e.pointerId);
      renderCanvas();
      return;
    }
    const drag = dragRef.current;
    if (drag?.type === 'draw') {
      const startBeat = Math.min(drag.startBeat, drag.endBeat);
      const durationBeats = Math.max(
        quantizeGrid,
        Math.abs(drag.endBeat - drag.startBeat) + quantizeGrid,
      );
      addNotes(activeStemId, [
        {
          midi: drag.midi,
          startBeat,
          durationBeats,
          velocity: 0.85,
        },
      ]);
    } else if (drag?.type === 'move') {
      if (drag.didMutate) {
        commitProjectChanges();
      } else if (drag.deleteOnClick) {
        removeNote(activeStemId, drag.anchorId);
      }
    } else if (drag?.type === 'resize' && drag.didMutate) {
      commitProjectChanges();
    }
    dragRef.current = null;
    renderCanvas();
  };

  const handlePointerLeave = (e: React.PointerEvent<HTMLCanvasElement>) => {
    hoverMidiRef.current = null;
    if (e.pointerType !== 'touch') {
      handlePointerUp(e);
    }
  };

  const rulerDragRef = useRef(false);
  const scrubFromRulerEvent = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left + scrollLeft;
    const rawBeat = Math.max(0, Math.min(totalBeats - 0.01, x / BEAT_WIDTH_PX));
    const targetBeat = e.altKey ? rawBeat : Math.round(rawBeat / quantizeGrid) * quantizeGrid;
    audioEngine.seekToBeat(targetBeat);
    renderCanvas();
  };

  return (
    <div className="flex-1 flex flex-col min-h-0 min-w-0 bg-zinc-950">
      <ChordTrack
        keyGutterWidth={KEY_GUTTER_WIDTH}
        barWidthPx={barWidthPx}
        scrollLeft={scrollLeft}
      />

      {/* Interactive Beat Ruler (Click or drag anywhere to move the yellow play bar) */}
      <div className="h-5 bg-zinc-900/95 border-b border-zinc-800 flex items-stretch select-none">
        <div
          style={{ width: KEY_GUTTER_WIDTH }}
          className="shrink-0 border-r border-zinc-800 px-2 flex items-center text-[9px] font-mono uppercase tracking-wider text-zinc-500 bg-zinc-950"
        >
          Playhead
        </div>
        <div
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            rulerDragRef.current = true;
            scrubFromRulerEvent(e);
          }}
          onPointerMove={(e) => {
            if (!rulerDragRef.current) return;
            scrubFromRulerEvent(e);
          }}
          onPointerUp={() => {
            rulerDragRef.current = false;
          }}
          className="flex-1 relative overflow-hidden cursor-ew-resize"
          title="Click or drag anywhere on the ruler to move the play bar (hold Alt for smooth scrub)"
        >
          <div
            className="flex h-full"
            style={{
              transform: `translateX(${-scrollLeft}px)`,
              width: gridWidthPx,
            }}
          >
            {Array.from({ length: totalBeats }).map((_, beatIdx) => {
              const barNum = Math.floor(beatIdx / beatsPerBar) + 1;
              const beatInBar = (beatIdx % beatsPerBar) + 1;
              const isBarStart = beatInBar === 1;
              return (
                <div
                  key={beatIdx}
                  style={{ width: BEAT_WIDTH_PX }}
                  className={`shrink-0 h-full border-r flex items-center pl-1.5 text-[9px] font-mono ${
                    isBarStart
                      ? 'border-zinc-700/80 text-amber-300 font-bold'
                      : 'border-zinc-800/60 text-zinc-500'
                  }`}
                >
                  {isBarStart ? `${barNum}.1` : `${barNum}.${beatInBar}`}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      <div
        ref={containerRef}
        onScroll={(e) => {
          setScrollLeft(e.currentTarget.scrollLeft);
          setScrollTop(e.currentTarget.scrollTop);
        }}
        className="flex-1 relative overflow-auto min-h-0"
      >
        {/* Scrollable virtual spacer */}
        <div
          style={{
            width: KEY_GUTTER_WIDTH + gridWidthPx + 40,
            height: Math.max(contentHeight, viewport.height),
          }}
          className="relative"
        >
          <canvas
            ref={canvasRef}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            onPointerLeave={handlePointerLeave}
            onContextMenu={(e) => e.preventDefault()}
            style={{
              width: viewport.width,
              height: viewport.height,
            }}
            className="sticky top-0 left-0 block cursor-crosshair touch-pad"
          />
        </div>
      </div>

      {velocityLaneOpen && (
        <VelocityLane
          keyGutterWidth={KEY_GUTTER_WIDTH}
          beatWidthPx={BEAT_WIDTH_PX}
          scrollLeft={scrollLeft}
          totalBeats={totalBeats}
          beatsPerBar={beatsPerBar}
          viewportWidth={viewport.width}
        />
      )}
    </div>
  );
};
