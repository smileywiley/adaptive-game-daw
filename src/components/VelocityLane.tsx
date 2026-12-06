import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useDawStore } from '../store/useDawStore';
import { formatMidiForScale } from '../theory/musicTheory';
import { DRUM_LANES } from '../types/daw';

interface VelocityLaneProps {
  keyGutterWidth: number;
  beatWidthPx: number;
  scrollLeft: number;
  totalBeats: number;
  beatsPerBar: number;
  viewportWidth: number;
}

interface LollipopPoint {
  id: string;
  midi: number;
  startBeat: number;
  velocity: number;
  x: number;
  topY: number;
  baseY: number;
  color: string;
  label: string;
}

const LANE_HEIGHT = 84;
const TOP_PAD = 12;
const BOTTOM_PAD = 8;
const STACK_FAN_PX = 8;

export const VelocityLane: React.FC<VelocityLaneProps> = ({
  keyGutterWidth,
  beatWidthPx,
  scrollLeft,
  totalBeats,
  beatsPerBar,
  viewportWidth,
}) => {
  const section = useDawStore((s) => s.getActiveSection());
  const activeStemId = useDawStore((s) => s.activeStemId);
  const selectedNoteIds = useDawStore((s) => s.selectedNoteIds);
  const setNotesVelocityBatch = useDawStore((s) => s.setNotesVelocityBatch);

  const activeStem = section.stems[activeStemId];
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const dragModeRef = useRef<'none' | 'single' | 'brush'>('none');
  const lockedNoteIdRef = useRef<string | null>(null);
  const lastEditsRef = useRef<Map<string, number>>(new Map());
  const [activeTip, setActiveTip] = useState<{ label: string; velPct: number; color: string } | null>(
    null,
  );

  // Precompute exact fanned-out lollipop coordinates for both rendering and hit-testing
  const lollipops = useMemo<LollipopPoint[]>(() => {
    if (!activeStem) return [];
    const usableH = LANE_HEIGHT - TOP_PAD - BOTTOM_PAD;
    const baseY = LANE_HEIGHT - BOTTOM_PAD;
    const sorted = [...activeStem.notes].sort(
      (a, b) => a.startBeat - b.startBeat || a.midi - b.midi,
    );
    const slotCounts = new Map<string, number>();

    return sorted.map((n) => {
      const key = n.startBeat.toFixed(3);
      const stackIdx = slotCounts.get(key) ?? 0;
      slotCounts.set(key, stackIdx + 1);

      const x = keyGutterWidth + n.startBeat * beatWidthPx - scrollLeft + 7 + stackIdx * STACK_FAN_PX;
      const vel = Math.max(0.1, Math.min(1, n.velocity ?? 0.85));
      const topY = TOP_PAD + usableH * (1 - vel);

      let color = activeStem.color;
      let label = formatMidiForScale(n.midi, section.root, section.scaleId);
      if (activeStem.isDrum) {
        const lane = DRUM_LANES.find((l) => l.midi === n.midi);
        if (lane) {
          color = lane.color;
          label = lane.shortName;
        }
      }

      return {
        id: n.id,
        midi: n.midi,
        startBeat: n.startBeat,
        velocity: vel,
        x,
        topY,
        baseY,
        color,
        label,
      };
    });
  }, [activeStem, keyGutterWidth, beatWidthPx, scrollLeft, section.root, section.scaleId]);

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas || !activeStem) return;
    const dpr = window.devicePixelRatio || 1;
    const w = Math.max(100, viewportWidth);
    const h = LANE_HEIGHT;

    if (canvas.width !== Math.floor(w * dpr) || canvas.height !== Math.floor(h * dpr)) {
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.save();
    ctx.scale(dpr, dpr);

    // Background
    ctx.fillStyle = '#0c0c10';
    ctx.fillRect(0, 0, w, h);

    // Grid area (clipped to right of key gutter)
    ctx.save();
    ctx.beginPath();
    ctx.rect(keyGutterWidth, 0, w - keyGutterWidth, h);
    ctx.clip();

    const usableH = h - TOP_PAD - BOTTOM_PAD;

    // Horizontal reference lines (75%, 50%, 25%)
    for (const frac of [0.25, 0.5, 0.75]) {
      const y = TOP_PAD + usableH * (1 - frac);
      ctx.strokeStyle = frac === 0.5 ? '#27272a' : '#18181b';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(keyGutterWidth, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    // Vertical beat & bar lines aligned with PianoRollCanvas
    for (let b = 0; b <= totalBeats; b++) {
      const x = keyGutterWidth + b * beatWidthPx - scrollLeft;
      if (x < keyGutterWidth - 2 || x > w + 2) continue;
      const isBar = b % beatsPerBar === 0;
      ctx.strokeStyle = isBar ? '#3f3f46' : '#1c1c22';
      ctx.lineWidth = isBar ? 1.2 : 1;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }

    const selectedSet = new Set(selectedNoteIds);
    const lockedId = lockedNoteIdRef.current;

    for (const p of lollipops) {
      if (p.x < keyGutterWidth - 10 || p.x > w + 10) continue;

      const isLocked = lockedId === p.id;
      const isSelected = selectedSet.has(p.id);
      const dimmed =
        (lockedId !== null && !isLocked) ||
        (lockedId === null && selectedSet.size > 0 && !isSelected);

      ctx.save();
      ctx.globalAlpha = dimmed ? 0.22 : 0.45 + p.velocity * 0.55;
      ctx.strokeStyle = p.color;
      ctx.lineWidth = isLocked || isSelected ? 4 : 3;
      ctx.beginPath();
      ctx.moveTo(p.x, p.baseY);
      ctx.lineTo(p.x, p.topY);
      ctx.stroke();

      // Top lollipop cap
      ctx.fillStyle = isLocked || isSelected ? '#ffffff' : p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.topY, isLocked ? 5 : isSelected ? 4.5 : 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    ctx.restore();

    // Left Gutter (VEL scale + live hovered/locked note readout)
    ctx.fillStyle = '#09090b';
    ctx.fillRect(0, 0, keyGutterWidth, h);
    ctx.strokeStyle = '#3f3f46';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(keyGutterWidth, 0);
    ctx.lineTo(keyGutterWidth, h);
    ctx.stroke();

    ctx.fillStyle = '#34d399';
    ctx.font = 'bold 10px ui-monospace, SFMono-Regular, monospace';
    ctx.fillText('VEL', 10, 18);

    if (activeTip) {
      ctx.fillStyle = activeTip.color;
      ctx.font = 'bold 11px ui-monospace, SFMono-Regular, monospace';
      ctx.fillText(activeTip.label, 10, 35);
      ctx.fillStyle = '#e4e4e7';
      ctx.font = '10px ui-monospace, SFMono-Regular, monospace';
      ctx.fillText(`${activeTip.velPct}%`, 10, 49);
    } else {
      ctx.fillStyle = '#71717a';
      ctx.font = '9px ui-sans-serif, system-ui, sans-serif';
      ctx.fillText('Drag dot or', 10, 32);
      ctx.fillText('sweep lane', 10, 44);
    }

    ctx.fillStyle = '#52525b';
    ctx.font = '9px ui-monospace, SFMono-Regular, monospace';
    ctx.textAlign = 'right';
    ctx.fillText('100%', keyGutterWidth - 6, TOP_PAD + 5);
    ctx.fillText('50%', keyGutterWidth - 6, TOP_PAD + usableH * 0.5 + 3);
    ctx.fillText('10%', keyGutterWidth - 6, h - BOTTOM_PAD);

    ctx.restore();
  }, [
    activeStem,
    lollipops,
    keyGutterWidth,
    beatWidthPx,
    scrollLeft,
    totalBeats,
    beatsPerBar,
    viewportWidth,
    selectedNoteIds,
    activeTip,
  ]);

  useEffect(() => {
    draw();
  }, [draw]);

  const yToVelocity = (y: number): number => {
    const usableH = LANE_HEIGHT - TOP_PAD - BOTTOM_PAD;
    const rawVel = 1 - (y - TOP_PAD) / usableH;
    return Math.round(Math.max(0.1, Math.min(1, rawVel)) * 100) / 100;
  };

  /** Finds the single closest lollipop cap/stem to the pointer (great for stacked chords/drums). */
  const findNearestLollipop = (x: number, y: number, maxDistPx = 11): LollipopPoint | null => {
    const selectedSet = new Set(selectedNoteIds);
    let best: LollipopPoint | null = null;
    let bestScore = Infinity;

    for (const p of lollipops) {
      if (selectedSet.size > 0 && !selectedSet.has(p.id)) continue;
      const dx = Math.abs(x - p.x);
      if (dx > maxDistPx) continue;
      const dyCap = Math.abs(y - p.topY);
      const onStem = y >= p.topY - 6 && y <= p.baseY + 4;
      // Strongly prefer exact cap proximity, then stem proximity
      const dist = onStem ? dx + dyCap * 0.25 : Math.hypot(dx, dyCap);
      if (dist < bestScore) {
        bestScore = dist;
        best = p;
      }
    }
    return bestScore <= maxDistPx + 4 ? best : null;
  };

  const applyBrushAtPointer = (x: number, y: number) => {
    if (x < keyGutterWidth) return;
    const velocity = yToVelocity(y);
    const selectedSet = new Set(selectedNoteIds);
    const matches = lollipops.filter((p) => {
      if (selectedSet.size > 0 && !selectedSet.has(p.id)) return false;
      return Math.abs(p.x - x) <= 10;
    });
    if (matches.length === 0) return;
    const updates = matches.map((p) => {
      lastEditsRef.current.set(p.id, velocity);
      return { id: p.id, velocity };
    });
    setActiveTip({
      label: matches.length > 1 ? `${matches.length} notes` : matches[0].label,
      velPct: Math.round(velocity * 100),
      color: matches[0].color,
    });
    setNotesVelocityBatch(activeStemId, updates, false);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas || !activeStem) return;
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    if (x < keyGutterWidth) return;

    e.currentTarget.setPointerCapture(e.pointerId);
    lastEditsRef.current.clear();

    // If clicking directly on a specific lollipop, lock onto JUST that one note!
    const hit = findNearestLollipop(x, y);
    if (hit) {
      dragModeRef.current = 'single';
      lockedNoteIdRef.current = hit.id;
      const velocity = yToVelocity(y);
      lastEditsRef.current.set(hit.id, velocity);
      setActiveTip({
        label: hit.label,
        velPct: Math.round(velocity * 100),
        color: hit.color,
      });
      setNotesVelocityBatch(activeStemId, [{ id: hit.id, velocity }], false);
    } else {
      // Clicking open space starts a smooth multi-note brush sweep
      dragModeRef.current = 'brush';
      lockedNoteIdRef.current = null;
      applyBrushAtPointer(x, y);
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    if (dragModeRef.current === 'single' && lockedNoteIdRef.current) {
      const id = lockedNoteIdRef.current;
      const velocity = yToVelocity(y);
      lastEditsRef.current.set(id, velocity);
      const found = lollipops.find((p) => p.id === id);
      if (found) {
        setActiveTip({
          label: found.label,
          velPct: Math.round(velocity * 100),
          color: found.color,
        });
      }
      setNotesVelocityBatch(activeStemId, [{ id, velocity }], false);
      return;
    }

    if (dragModeRef.current === 'brush') {
      applyBrushAtPointer(x, y);
      return;
    }

    // Idle hover: highlight which exact note is under the cursor
    if (x >= keyGutterWidth) {
      const hovered = findNearestLollipop(x, y);
      if (hovered) {
        setActiveTip({
          label: hovered.label,
          velPct: Math.round(hovered.velocity * 100),
          color: hovered.color,
        });
      } else {
        setActiveTip(null);
      }
    } else {
      setActiveTip(null);
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (dragModeRef.current === 'none') return;
    dragModeRef.current = 'none';
    lockedNoteIdRef.current = null;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore
    }
    if (lastEditsRef.current.size > 0) {
      const updates = Array.from(lastEditsRef.current.entries()).map(([id, velocity]) => ({
        id,
        velocity,
      }));
      setNotesVelocityBatch(activeStemId, updates, true);
      lastEditsRef.current.clear();
    }
  };

  return (
    <div className="border-t border-zinc-800 shrink-0 select-none bg-zinc-950">
      <canvas
        ref={canvasRef}
        style={{ width: `${viewportWidth}px`, height: `${LANE_HEIGHT}px` }}
        className="block touch-none cursor-ns-resize"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onPointerLeave={() => {
          if (dragModeRef.current === 'none') setActiveTip(null);
        }}
      />
    </div>
  );
};
