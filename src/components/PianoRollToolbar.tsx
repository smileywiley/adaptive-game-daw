import React, { useEffect, useState } from 'react';
import {
  Activity,
  Copy,
  Eraser,
  FoldVertical,
  Lock,
  Mic,
  MousePointer2,
  Pencil,
  Repeat,
  Scissors,
  Sparkles,
  Unlock,
  X,
} from 'lucide-react';
import { useDawStore } from '../store/useDawStore';
import { ArpFeel, ArpPattern, DrawingTool, NoteRepeatRate, QuantizeGrid } from '../types/daw';

const REPEAT_RATES: { value: NoteRepeatRate; label: string }[] = [
  { value: 1, label: '1/4' },
  { value: 0.5, label: '1/8' },
  { value: 0.25, label: '1/16' },
  { value: 0.125, label: '1/32' },
];

const ARP_PATTERNS: { id: ArpPattern; label: string; hint: string }[] = [
  { id: 'up', label: 'Up', hint: 'Classic ascending chord arpeggio (R → 3 → 5)' },
  { id: 'down', label: 'Down', hint: 'Cascading descending arpeggio (5 → 3 → R)' },
  { id: 'up_down', label: 'Up-Down', hint: 'Hypnotic pendulum bounce (Stranger Things / Zelda vibe)' },
  { id: 'converge', label: 'Converge', hint: 'Alternates low & high notes inward (dramatic electro/cyberpunk)' },
  { id: 'random', label: 'Random', hint: 'Sparkly unpredictable chord tones' },
];

const ARP_FEELS: { id: ArpFeel; label: string; hint: string }[] = [
  { id: 'steady', label: 'Steady', hint: 'Clean rhythmic stream with beat-1 accents' },
  { id: 'bouncy', label: 'Bouncy', hint: 'Syncopated French House / funk groove with tasteful rests' },
  { id: 'legato', label: 'Harp Legato', hint: 'Lush overlapping sustain for harps, strings & dreamy pads' },
  { id: 'ratchet', label: 'Ratchet', hint: 'Rapid double-hit bursts on every 4th step (synthwave / electro)' },
];

export const PianoRollToolbar: React.FC = () => {
  const tool = useDawStore((s) => s.tool);
  const quantizeGrid = useDawStore((s) => s.quantizeGrid);
  const scaleLock = useDawStore((s) => s.scaleLock);
  const scaleLockFlashCount = useDawStore((s) => s.scaleLockFlashCount);
  const foldToScale = useDawStore((s) => s.foldToScale);
  const arpSettings = useDawStore((s) => s.arpSettings);
  const noteRepeatEnabled = useDawStore((s) => s.noteRepeatEnabled);
  const noteRepeatRate = useDawStore((s) => s.noteRepeatRate);
  const activeStemId = useDawStore((s) => s.activeStemId);
  const micBarOpen = useDawStore((s) => s.micBarOpen);
  const setMicBarOpen = useDawStore((s) => s.setMicBarOpen);
  const velocityLaneOpen = useDawStore((s) => s.velocityLaneOpen);
  const setVelocityLaneOpen = useDawStore((s) => s.setVelocityLaneOpen);
  const section = useDawStore((s) => s.getActiveSection());
  const activeStem = section.stems[activeStemId];
  const selectedNoteIds = useDawStore((s) => s.selectedNoteIds);

  const [scaleLockFlashing, setScaleLockFlashing] = useState(false);
  const [feelMenuOpen, setFeelMenuOpen] = useState(false);

  useEffect(() => {
    if (scaleLockFlashCount === 0) return;
    setScaleLockFlashing(true);
    const id = window.setTimeout(() => setScaleLockFlashing(false), 750);
    return () => window.clearTimeout(id);
  }, [scaleLockFlashCount]);

  const setTool = useDawStore((s) => s.setTool);
  const setQuantizeGrid = useDawStore((s) => s.setQuantizeGrid);
  const setScaleLock = useDawStore((s) => s.setScaleLock);
  const setFoldToScale = useDawStore((s) => s.setFoldToScale);
  const setArpSettings = useDawStore((s) => s.setArpSettings);
  const setNoteRepeatEnabled = useDawStore((s) => s.setNoteRepeatEnabled);
  const setNoteRepeatRate = useDawStore((s) => s.setNoteRepeatRate);
  const setSelectedNoteIds = useDawStore((s) => s.setSelectedNoteIds);
  const shiftNotesPitch = useDawStore((s) => s.shiftNotesPitch);
  const duplicateNotes = useDawStore((s) => s.duplicateNotes);
  const chopNotes = useDawStore((s) => s.chopNotes);
  const applyDynamicsPreset = useDawStore((s) => s.applyDynamicsPreset);
  const setSectionSwing = useDawStore((s) => s.setSectionSwing);
  const copyBarToAllBars = useDawStore((s) => s.copyBarToAllBars);
  const fillSectionWithArp = useDawStore((s) => s.fillSectionWithArp);

  const tools: { id: DrawingTool; label: string; icon: React.ReactNode; hint: string }[] = [
    {
      id: 'pen',
      label: 'Scale Pen',
      icon: <Pencil className="w-3.5 h-3.5" />,
      hint: 'Click/drag to draw notes; drag existing notes to move (snaps to scale when Scale-Lock is ON; hold Alt to bypass)',
    },
    {
      id: 'arp',
      label: 'Chord / Arp Brush',
      icon: <Sparkles className="w-3.5 h-3.5" />,
      hint: 'Click/drag to paint chord-tone arpeggios automatically following each bar’s chord',
    },
    {
      id: 'select',
      label: 'Select / Move',
      icon: <MousePointer2 className="w-3.5 h-3.5" />,
      hint: 'Drag empty space to box-select notes, drag any selected note to move as a group, Ctrl+D to duplicate, Arrow Up/Down to shift, Delete to remove',
    },
    {
      id: 'erase',
      label: 'Eraser',
      icon: <Eraser className="w-3.5 h-3.5" />,
      hint: 'Click or drag across notes to erase',
    },
  ];

  const grids: { value: QuantizeGrid; label: string }[] = [
    { value: 1, label: '1/4' },
    { value: 0.5, label: '1/8' },
    { value: 0.25, label: '1/16' },
  ];

  const targetIds = selectedNoteIds.length > 0 ? selectedNoteIds : null;
  const shiftTargetLabel =
    selectedNoteIds.length > 0 ? `${selectedNoteIds.length} selected note(s)` : 'all notes in stem';
  const stepMode = !activeStem.isDrum && scaleLock ? 'scale' : 'semitone';

  return (
    <div className="px-2 md:px-3 py-1.5 bg-zinc-900/90 border-b border-zinc-800 flex flex-nowrap md:flex-wrap items-center justify-between gap-2 overflow-x-auto select-none">
      {/* Drawing Tools */}
      <div className="flex items-center gap-1 flex-nowrap md:flex-wrap shrink-0">
        {tools.map((t) => {
          const disabled = t.id === 'arp' && activeStem.isDrum;
          return (
            <button
              key={t.id}
              disabled={disabled}
              onClick={() => setTool(t.id)}
              title={t.hint}
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-medium transition cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed ${
                tool === t.id
                  ? 'bg-amber-500 text-zinc-950 font-semibold shadow-sm'
                  : 'bg-zinc-950 border border-zinc-800 text-zinc-300 hover:bg-zinc-800'
              }`}
            >
              {t.icon}
              <span>{t.label}</span>
            </button>
          );
        })}

        {/* Pitch Shift Controls (shifts selected notes, or whole stem if none selected) */}
        <div
          className="flex items-center gap-0.5 bg-zinc-950 border border-zinc-800 rounded px-1.5 py-0.5 text-[11px] ml-1"
          title={`Shift ${shiftTargetLabel} up or down (Arrow Up/Down, Shift+Arrow for octave)`}
        >
          <span className="text-[10px] uppercase text-zinc-500 pr-1">Shift</span>
          {!activeStem.isDrum && (
            <button
              disabled={activeStem.notes.length === 0}
              onClick={() => shiftNotesPitch(activeStemId, targetIds, -12, 'semitone')}
              className="px-1.5 py-0.5 rounded font-mono text-zinc-300 hover:bg-zinc-800 hover:text-amber-300 disabled:opacity-30 cursor-pointer transition"
              title={`Shift ${shiftTargetLabel} down 1 octave`}
            >
              -Oct
            </button>
          )}
          <button
            disabled={activeStem.notes.length === 0}
            onClick={() => shiftNotesPitch(activeStemId, targetIds, -1, stepMode)}
            className="px-1.5 py-0.5 rounded font-mono text-zinc-300 hover:bg-zinc-800 hover:text-amber-300 disabled:opacity-30 cursor-pointer transition"
            title={`Shift ${shiftTargetLabel} down 1 ${stepMode === 'scale' ? 'scale step' : 'row'}`}
          >
            -1
          </button>
          <button
            disabled={activeStem.notes.length === 0}
            onClick={() => shiftNotesPitch(activeStemId, targetIds, 1, stepMode)}
            className="px-1.5 py-0.5 rounded font-mono text-zinc-300 hover:bg-zinc-800 hover:text-amber-300 disabled:opacity-30 cursor-pointer transition"
            title={`Shift ${shiftTargetLabel} up 1 ${stepMode === 'scale' ? 'scale step' : 'row'}`}
          >
            +1
          </button>
          {!activeStem.isDrum && (
            <button
              disabled={activeStem.notes.length === 0}
              onClick={() => shiftNotesPitch(activeStemId, targetIds, 12, 'semitone')}
              className="px-1.5 py-0.5 rounded font-mono text-zinc-300 hover:bg-zinc-800 hover:text-amber-300 disabled:opacity-30 cursor-pointer transition"
              title={`Shift ${shiftTargetLabel} up 1 octave`}
            >
              +Oct
            </button>
          )}
        </div>

        {/* Duplicate Selection (Ctrl+D) or Copy Bar 1 -> All Bars */}
        {selectedNoteIds.length > 0 ? (
          <button
            onClick={() => duplicateNotes(activeStemId, selectedNoteIds)}
            className="flex items-center gap-1 px-2 py-1 rounded bg-zinc-950 hover:bg-zinc-800 border border-zinc-800 text-[11px] font-medium text-cyan-300 cursor-pointer transition"
            title="Duplicate selected notes onto the next bar, preserving rests (Ctrl/Cmd + D)"
          >
            <Copy className="w-3 h-3" />
            Dup
          </button>
        ) : (
          section.bars > 1 && (
            <button
              disabled={activeStem.notes.length === 0}
              onClick={() => copyBarToAllBars(activeStemId, 0)}
              className="flex items-center gap-1 px-2 py-1 rounded bg-zinc-950 hover:bg-zinc-800 border border-zinc-800 text-[11px] font-medium text-zinc-300 hover:text-amber-300 disabled:opacity-30 cursor-pointer transition"
              title="Repeat Bar 1 across all bars (great for building an A-A-A-B pattern!)"
            >
              <Copy className="w-3 h-3" />
              Bar 1 → All
            </button>
          )
        )}

        {/* 1-Click Dynamics, Swing & Velocity Lane Toggle */}
        <button
          onClick={() => {
            const next = !feelMenuOpen;
            setFeelMenuOpen(next);
            if (next && !velocityLaneOpen) setVelocityLaneOpen(true);
          }}
          className={`flex items-center gap-1 px-2 py-1 rounded border text-[11px] font-medium cursor-pointer transition ${
            feelMenuOpen || velocityLaneOpen || (section.swing ?? 0) > 0
              ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-200'
              : 'bg-zinc-950 hover:bg-zinc-800 border-zinc-800 text-zinc-300 hover:text-emerald-300'
          }`}
          title={`Shape velocity, swing groove, and dynamics on ${shiftTargetLabel}`}
        >
          <Activity className="w-3 h-3" />
          Feel{(section.swing ?? 0) > 0 ? ` ${Math.round((section.swing ?? 0) * 100)}%` : ''}
        </button>

        {selectedNoteIds.length > 0 && (
          <button
            onClick={() => setSelectedNoteIds([])}
            className="flex items-center gap-1 px-2 py-0.5 rounded-full bg-cyan-500/20 border border-cyan-500/50 text-cyan-200 text-[10px] font-semibold hover:bg-cyan-500/30 cursor-pointer transition"
            title="Clear note selection (Esc)"
          >
            {selectedNoteIds.length} sel
            <X className="w-2.5 h-2.5" />
          </button>
        )}
      </div>

      {/* Right: Note Repeat + Grid/Snap & Chop + Beginner Guardrails */}
      <div className="flex items-center gap-2 flex-nowrap md:flex-wrap shrink-0">
        {/* Live Hold Note Repeat (MPC / Arturia style) */}
        <div className="flex items-center gap-1">
          <button
            onClick={() => setNoteRepeatEnabled(!noteRepeatEnabled)}
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded border text-xs font-medium transition cursor-pointer ${
              noteRepeatEnabled
                ? 'bg-rose-500/20 border-rose-500/60 text-rose-200 shadow-sm'
                : 'bg-zinc-950 border-zinc-800 text-zinc-400 hover:text-zinc-200'
            }`}
            title="Note Repeat: Hold any MIDI key, QWERTY key, or left piano key to automatically repeat notes in sync with your BPM (great for hi-hat rolls & pulsing bass!)"
          >
            <Repeat className="w-3.5 h-3.5" />
            Repeat {noteRepeatEnabled ? 'ON' : ''}
          </button>
          {noteRepeatEnabled && (
            <div
              className="flex items-center gap-0.5 bg-zinc-950 border border-rose-500/40 rounded px-1 py-0.5"
              title="Note Repeat speed"
            >
              {REPEAT_RATES.map((r) => (
                <button
                  key={r.value}
                  onClick={() => setNoteRepeatRate(r.value)}
                  className={`px-1.5 py-0.5 rounded font-mono text-[10px] cursor-pointer transition ${
                    noteRepeatRate === r.value
                      ? 'bg-rose-500/30 text-rose-100 font-semibold'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {r.label}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Mic-to-Notes & Mic-to-Drums Toggle */}
        <button
          onClick={() => setMicBarOpen(!micBarOpen)}
          className={`flex items-center gap-1.5 px-2.5 py-1 rounded border text-xs font-medium transition cursor-pointer ${
            micBarOpen
              ? 'bg-fuchsia-500/20 border-fuchsia-500/50 text-fuchsia-200'
              : 'bg-zinc-950 border-zinc-800 text-zinc-300 hover:border-fuchsia-500/50 hover:text-fuchsia-200'
          }`}
          title="Mic Input: hum/whistle to find pitches & record melodies, or tap/beatbox drum rhythms"
        >
          <Mic className="w-3.5 h-3.5" />
          <span>Mic</span>
        </button>

        {/* Grid / Note Snap Size + Chop to Grid */}
        <div
          className="flex items-center gap-1 bg-zinc-950 border border-zinc-800 rounded px-1.5 py-0.5 text-xs"
          title="Grid / Snap Size: controls note length when drawing, live recording snap, and Chop slice size"
        >
          <span className="text-[10px] uppercase text-zinc-500 pr-0.5">Snap</span>
          {grids.map((g) => (
            <button
              key={g.value}
              onClick={() => setQuantizeGrid(g.value)}
              className={`px-1.5 py-0.5 rounded font-mono text-[11px] cursor-pointer transition ${
                quantizeGrid === g.value
                  ? 'bg-zinc-700 text-zinc-100 font-semibold'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
              title={`Snap & Chop size: ${g.label} note`}
            >
              {g.label}
            </button>
          ))}
          <span className="text-zinc-800 px-0.5">|</span>
          <button
            disabled={activeStem.notes.length === 0}
            onClick={() => chopNotes(activeStemId, targetIds, quantizeGrid)}
            className="flex items-center gap-1 px-1.5 py-0.5 rounded text-[11px] font-medium text-zinc-300 hover:bg-zinc-800 hover:text-amber-300 disabled:opacity-30 cursor-pointer transition"
            title={`Break up ${shiftTargetLabel} into ${quantizeGrid === 1 ? '1/4' : quantizeGrid === 0.5 ? '1/8' : '1/16'} slices (or halve short notes)`}
          >
            <Scissors className="w-3 h-3" />
            Chop
          </button>
        </div>

        {!activeStem.isDrum && (
          <>
            <button
              onClick={() => setScaleLock(!scaleLock)}
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded border text-xs font-medium transition cursor-pointer ${
                scaleLockFlashing
                  ? 'bg-amber-500/35 border-amber-400 text-amber-100 ring-2 ring-amber-400/80 shadow-lg shadow-amber-500/30 scale-105'
                  : scaleLock
                    ? 'bg-cyan-500/15 border-cyan-500/50 text-cyan-300'
                    : 'bg-zinc-950 border-zinc-800 text-zinc-400 hover:text-zinc-200'
              }`}
              title="Locks piano keys, Pen drawing, QWERTY keys (A-K), and Mini USB MIDI white keys to the active scale so every note sounds in-key"
            >
              {scaleLock ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
              Scale-Lock {scaleLock ? 'ON' : 'OFF'}
            </button>

            <button
              onClick={() => setFoldToScale(!foldToScale)}
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded border text-xs font-medium transition cursor-pointer ${
                foldToScale
                  ? 'bg-emerald-500/15 border-emerald-500/50 text-emerald-300'
                  : 'bg-zinc-950 border-zinc-800 text-zinc-400 hover:text-zinc-200'
              }`}
              title="Hide all out-of-scale piano rows so you only see valid notes in your key"
            >
              <FoldVertical className="w-3.5 h-3.5" />
              Fold to Scale
            </button>
          </>
        )}
      </div>

      {/* Contextual Fancy Arpeggiator Controls (shown only when Arp Brush is active) */}
      {tool === 'arp' && !activeStem.isDrum && (
        <div className="w-full pt-1.5 mt-1 border-t border-zinc-800/80 flex flex-wrap items-center justify-between gap-2 text-[11px]">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-amber-300">
              <Sparkles className="w-3 h-3" />
              Arp Pattern
            </span>

            {/* Direction Pattern */}
            <div className="flex items-center gap-0.5 bg-zinc-950 border border-zinc-800 rounded p-0.5">
              {ARP_PATTERNS.map((p) => (
                <button
                  key={p.id}
                  onClick={() => setArpSettings({ pattern: p.id })}
                  title={p.hint}
                  className={`px-2 py-0.5 rounded text-[11px] font-medium cursor-pointer transition ${
                    arpSettings.pattern === p.id
                      ? 'bg-amber-500/25 text-amber-200 border border-amber-500/50'
                      : 'text-zinc-400 hover:text-zinc-200 border border-transparent'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>

            {/* Octave Sweep */}
            <div
              className="flex items-center gap-0.5 bg-zinc-950 border border-zinc-800 rounded p-0.5"
              title="How many octaves the arpeggio sweeps across"
            >
              {([1, 2, 3] as const).map((oct) => (
                <button
                  key={oct}
                  onClick={() => setArpSettings({ octaves: oct })}
                  className={`px-1.5 py-0.5 rounded font-mono text-[10px] cursor-pointer transition ${
                    arpSettings.octaves === oct
                      ? 'bg-cyan-500/25 text-cyan-200 border border-cyan-500/50'
                      : 'text-zinc-400 hover:text-zinc-200 border border-transparent'
                  }`}
                >
                  {oct} Oct
                </button>
              ))}
            </div>

            {/* Rhythmic Feel */}
            <div className="flex items-center gap-0.5 bg-zinc-950 border border-zinc-800 rounded p-0.5">
              {ARP_FEELS.map((f) => (
                <button
                  key={f.id}
                  onClick={() => setArpSettings({ feel: f.id })}
                  title={f.hint}
                  className={`px-2 py-0.5 rounded text-[11px] font-medium cursor-pointer transition ${
                    arpSettings.feel === f.id
                      ? 'bg-purple-500/25 text-purple-200 border border-purple-500/50'
                      : 'text-zinc-400 hover:text-zinc-200 border border-transparent'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          <button
            onClick={() => fillSectionWithArp(activeStemId)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/50 text-amber-200 font-semibold text-[11px] cursor-pointer transition"
            title="Auto-paint all bars of this stem using the current Arp Pattern, Octaves, Feel & Grid Snap"
          >
            <Sparkles className="w-3 h-3" />
            Fill All Bars
          </button>
        </div>
      )}
      {/* 1-Click Dynamics, Swing & Velocity Variation Bar */}
      {feelMenuOpen && (
        <div className="w-full pt-1.5 mt-0.5 border-t border-zinc-800/80 flex items-center justify-between gap-2 flex-wrap text-xs">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-300 flex items-center gap-1">
              <Activity className="w-3 h-3" />
              Feel ({shiftTargetLabel}):
            </span>
            {[
              {
                id: 'humanize' as const,
                label: 'Humanize',
                hint: 'Add noticeable organic ±28% hit variation so loops feel played by a human',
              },
              {
                id: 'accent_groove' as const,
                label: 'Beat Accents',
                hint: 'Punchy Beat 1 & quarter beats, softer 8ths & quiet 16th ghost notes (-14 dB)',
              },
              {
                id: 'ramp_up' as const,
                label: 'Ramp Up',
                hint: 'Dramatic crescendo from soft (15%) to loud (98%) — great for snare rolls & build-ups',
              },
              {
                id: 'fade_out' as const,
                label: 'Fade Out',
                hint: 'Smooth decrescendo from loud (98%) to quiet (14%) — great for tails & outros',
              },
              {
                id: 'reset' as const,
                label: 'Reset Flat',
                hint: 'Reset all targeted notes back to uniform 85% velocity',
              },
            ].map((p) => (
              <button
                key={p.id}
                disabled={activeStem.notes.length === 0}
                onClick={() => applyDynamicsPreset(activeStemId, targetIds, p.id)}
                title={p.hint}
                className="px-2 py-0.5 rounded bg-zinc-950 hover:bg-emerald-500/20 border border-zinc-800 hover:border-emerald-500/50 text-[11px] font-medium text-zinc-200 hover:text-emerald-200 disabled:opacity-30 cursor-pointer transition"
              >
                {p.label}
              </button>
            ))}

            <span className="text-zinc-800 px-0.5">|</span>

            {/* Swing / Groove Timing Slider */}
            <label
              className="flex items-center gap-1.5 px-2 py-0.5 rounded bg-zinc-950 border border-zinc-800 text-[11px] text-zinc-300"
              title="Swing groove: delays off-beat 8ths & 16ths for a bouncy funk / house / hip-hop feel"
            >
              <span className="text-[10px] uppercase text-amber-300 font-bold">Swing</span>
              <input
                type="range"
                min={0}
                max={60}
                step={5}
                value={Math.round((section.swing ?? 0) * 100)}
                onChange={(e) => setSectionSwing(Number(e.target.value) / 100)}
                className="w-20 h-1 accent-amber-400 cursor-pointer"
              />
              <span className="font-mono text-[10px] text-amber-200 min-w-[28px] text-right">
                {Math.round((section.swing ?? 0) * 100)}%
              </span>
            </label>

            {/* Velocity Lane Toggle */}
            <button
              onClick={() => setVelocityLaneOpen(!velocityLaneOpen)}
              className={`px-2 py-0.5 rounded border text-[11px] font-semibold cursor-pointer transition ${
                velocityLaneOpen
                  ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-200'
                  : 'bg-zinc-950 border-zinc-800 text-zinc-400 hover:text-zinc-200'
              }`}
              title="Show/hide the draggable Velocity Lane below the piano roll"
            >
              {velocityLaneOpen ? 'Hide Vel Lane' : 'Show Vel Lane'}
            </button>
          </div>
          <button
            onClick={() => setFeelMenuOpen(false)}
            className="p-1 rounded hover:bg-zinc-800 text-zinc-400 hover:text-white cursor-pointer"
            title="Close Feel bar"
          >
            <X className="w-3 h-3" />
          </button>
        </div>
      )}
    </div>
  );
};
