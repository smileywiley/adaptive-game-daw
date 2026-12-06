import React, { useCallback, useEffect, useRef } from 'react';
import { useDawStore } from '../store/useDawStore';
import { DRUM_LANES } from '../types/daw';

interface VelocityLaneProps {
  keyGutterWidth: number;
  beatWidthPx: number;
  scrollLeft: number;
  totalBeats: number;
  beatsPerBar: number;
  viewportWidth: number;
}

const LANE_HEIGHT = 82;
const TOP_PAD = 10;
const BOTTOM_PAD = 8;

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
  const draggingRef = useRef(false);
  const lastEditsRef = useRef<Map<string, number>>(new Map());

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

    // Horizontal reference lines (100%, 50%, 25%)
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

    // Group notes by quantized startBeat to fan out simultaneous hits slightly
    const selectedSet = new Set(selectedNoteIds);
    const sorted = [...activeStem.notes].sort((a, b) => a.startBeat - b.startBeat || a.midi - b.midi);
    const slotCounts = new Map<string, number>();

    for (const n of sorted) {
      const key = n.startBeat.toFixed(3);
      const stackIdx = slotCounts.get(key) ?? 0;
      slotCounts.set(key, stackIdx + 1);

      const x = keyGutterWidth + n.startBeat * beatWidthPx - scrollLeft + 6 + stackIdx * 4;
      if (x < keyGutterWidth - 10 || x > w + 10) continue;

      const vel = Math.max(0.1, Math.min(1, n.velocity ?? 0.85));
      const baseY = h - BOTTOM_PAD;
      const topY = TOP_PAD + usableH * (1 - vel);

      let color = activeStem.color;
      if (activeStem.isDrum) {
        const lane = DRUM_LANES.find((l) => l.midi === n.midi);
        if (lane) color = lane.color;
      }

      const isSelected = selectedSet.has(n.id);
      const dimmed = selectedSet.size > 0 && !isSelected;

      ctx.save();
      ctx.globalAlpha = dimmed ? 0.25 : 0.45 + vel * 0.55;
      ctx.strokeStyle = color;
      ctx.lineWidth = isSelected ? 4 : 3;
      ctx.beginPath();
      ctx.moveTo(x, baseY);
      ctx.lineTo(x, topY);
      ctx.stroke();

      // Top lollipop cap
      ctx.fillStyle = isSelected ? '#ffffff' : color;
      ctx.beginPath();
      ctx.arc(x, topY, isSelected ? 4 : 3.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    ctx.restore();

    // Left Gutter (VEL scale)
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

    ctx.fillStyle = '#71717a';
    ctx.font = '9px ui-sans-serif, system-ui, sans-serif';
    ctx.fillText('Drag to shape', 10, 32);

    ctx.fillStyle = '#52525b';
    ctx.font = '9px ui-monospace, SFMono-Regular, monospace';
    ctx.textAlign = 'right';
    ctx.fillText('100%', keyGutterWidth - 6, TOP_PAD + 5);
    ctx.fillText('50%', keyGutterWidth - 6, TOP_PAD + usableH * 0.5 + 3);
    ctx.fillText('10%', keyGutterWidth - 6, h - BOTTOM_PAD);

    ctx.restore();
  }, [activeStem, keyGutterWidth, beatWidthPx, scrollLeft, totalBeats, beatsPerBar, viewportWidth, selectedNoteIds]);

  useEffect(() => {
    draw();
  }, [draw]);

  const applyVelocityAtPointer = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas || !activeStem) return;
    const rect = canvas.getBoundingClientRect();
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    if (x < keyGutterWidth) return;

    const usableH = LANE_HEIGHT - TOP_PAD - BOTTOM_PAD;
    const rawVel = 1 - (y - TOP_PAD) / usableH;
    const velocity = Math.round(Math.max(0.1, Math.min(1, rawVel)) * 100) / 100;
    const beat = (x - keyGutterWidth + scrollLeft) / beatWidthPx;

    const selectedSet = new Set(selectedNoteIds);
    // Hit radius in beats (~14px)
    const beatRadius = Math.max(0.16, 14 / beatWidthPx);
    const matches = activeStem.notes.filter((n) => {
      if (selectedSet.size > 0 && !selectedSet.has(n.id)) return false;
      return Math.abs(n.startBeat - beat) <= beatRadius;
    });

    if (matches.length === 0) return;
    const updates = matches.map((n) => {
      lastEditsRef.current.set(n.id, velocity);
      return { id: n.id, velocity };
    });
    setNotesVelocityBatch(activeStemId, updates, false);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    draggingRef.current = true;
    lastEditsRef.current.clear();
    applyVelocityAtPointer(e.clientX, e.clientY);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!draggingRef.current) return;
    applyVelocityAtPointer(e.clientX, e.clientY);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!draggingRef.current) return;
    draggingRef.current = false;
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
      />
    </div>
  );
};
