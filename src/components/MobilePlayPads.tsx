import React, { useEffect, useRef } from 'react';
import { Minus, Plus, Repeat, VolumeX } from 'lucide-react';
import { useDawStore } from '../store/useDawStore';
import { audioEngine } from '../audio/audioEngine';
import { NoteRepeatHandle, startNoteRepeat } from '../audio/noteRepeat';
import {
  formatChordName,
  formatMidiForScale,
  getBeatsPerBar,
  getChordMidiVoicing,
  getNoteRole,
  getScaleChordOptions,
  scaleDegreeToMidi,
} from '../theory/musicTheory';
import { DRUM_LANES, getSectionStemIds, NoteRepeatRate, StemId } from '../types/daw';

const REPEAT_RATES: { value: NoteRepeatRate; label: string }[] = [
  { value: 1, label: '1/4' },
  { value: 0.5, label: '1/8' },
  { value: 0.25, label: '1/16' },
  { value: 0.125, label: '1/32' },
];

interface ActiveTouchPad {
  stemId: StemId;
  midis: number[];
  repeatHandle?: NoteRepeatHandle;
  recorded?: {
    noteIds: string[];
    startBeat: number;
    startTimeMs: number;
    bpm: number;
    grid: number;
    totalBeats: number;
  };
}

export const MobilePlayPads: React.FC = () => {
  const project = useDawStore((s) => s.project);
  const section = useDawStore((s) => s.getActiveSection());
  const activeStemId = useDawStore((s) => s.activeStemId);
  const setActiveStem = useDawStore((s) => s.setActiveStem);
  const qwertyOctave = useDawStore((s) => s.qwertyOctave);
  const setQwertyOctave = useDawStore((s) => s.setQwertyOctave);
  const activeLiveMidis = useDawStore((s) => s.activeLiveMidis);
  const noteRepeatEnabled = useDawStore((s) => s.noteRepeatEnabled);
  const noteRepeatRate = useDawStore((s) => s.noteRepeatRate);
  const setNoteRepeatEnabled = useDawStore((s) => s.setNoteRepeatEnabled);
  const setNoteRepeatRate = useDawStore((s) => s.setNoteRepeatRate);
  const markAudioUnlocked = useDawStore((s) => s.markAudioUnlocked);

  const stemIds = getSectionStemIds(section);
  const activeStem = section.stems[activeStemId];
  const anySolo = stemIds.some((id) => section.stems[id]?.solo);
  const isStemSilenced = anySolo ? !activeStem.solo : activeStem.muted;
  const chords = getScaleChordOptions(section.root, section.scaleId).slice(0, 6);
  const activeBarChord = section.chords[0];

  const activePadsRef = useRef<Map<number, ActiveTouchPad>>(new Map());
  const containerRef = useRef<HTMLDivElement>(null);

  const handlePadUp = (pointerId: number) => {
    const pad = activePadsRef.current.get(pointerId);
    if (!pad) return;
    activePadsRef.current.delete(pointerId);
    pad.repeatHandle?.stop();

    const state = useDawStore.getState();
    for (const m of pad.midis) {
      const stillHeldByOther = Array.from(activePadsRef.current.values()).some(
        (other) => other.stemId === pad.stemId && other.midis.includes(m),
      );
      if (!stillHeldByOther) {
        if (!pad.repeatHandle) {
          audioEngine.noteOff(pad.stemId, m);
        }
        state.removeLiveMidi(m);
      }
    }

    if (pad.recorded) {
      const { noteIds, startBeat, startTimeMs, bpm, grid, totalBeats } = pad.recorded;
      const heldBeats = ((performance.now() - startTimeMs) / 1000) * (bpm / 60);
      const quantizedDur = Math.round(heldBeats / grid) * grid;
      const finalDur = Math.max(grid, Math.min(totalBeats - startBeat, quantizedDur));
      if (finalDur > grid) {
        for (let i = 0; i < noteIds.length; i++) {
          state.updateNote(pad.stemId, noteIds[i], { durationBeats: finalDur }, i === noteIds.length - 1);
        }
      }
    }
  };

  useEffect(() => {
    const el = containerRef.current;
    const suppressLongPress = (e: TouchEvent) => {
      if (e.target instanceof Element && e.target.closest('.touch-pad')) {
        e.preventDefault();
      }
    };
    el?.addEventListener('touchstart', suppressLongPress, { passive: false });

    const onWindowPointerEnd = (e: PointerEvent) => {
      if (activePadsRef.current.has(e.pointerId)) {
        handlePadUp(e.pointerId);
      }
    };

    const releaseAllPads = () => {
      for (const pointerId of Array.from(activePadsRef.current.keys())) {
        handlePadUp(pointerId);
      }
    };
    const handleVisibility = () => {
      if (document.hidden) releaseAllPads();
    };
    window.addEventListener('pointerup', onWindowPointerEnd);
    window.addEventListener('pointercancel', onWindowPointerEnd);
    window.addEventListener('blur', releaseAllPads);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      el?.removeEventListener('touchstart', suppressLongPress);
      window.removeEventListener('pointerup', onWindowPointerEnd);
      window.removeEventListener('pointercancel', onWindowPointerEnd);
      window.removeEventListener('blur', releaseAllPads);
      document.removeEventListener('visibilitychange', handleVisibility);
      releaseAllPads();
    };
  }, []);

  const handlePadDown = (pointerId: number, midis: number[], velocity = 0.85) => {
    markAudioUnlocked();
    if (activePadsRef.current.has(pointerId)) {
      handlePadUp(pointerId);
    }

    const state = useDawStore.getState();
    const stem = state.getActiveSection().stems[state.activeStemId];

    if (state.noteRepeatEnabled) {
      const repeatHandle = startNoteRepeat(
        stem.id,
        stem.instrumentId,
        midis,
        velocity,
        stem.isDrum,
      );
      activePadsRef.current.set(pointerId, { stemId: stem.id, midis, repeatHandle });
      for (const m of midis) state.addLiveMidi(m);
      return;
    }

    let recorded: ActiveTouchPad['recorded'];
    if (state.isPlaying && state.isRecording) {
      const sec = state.getActiveSection();
      const totalBeats = sec.bars * getBeatsPerBar(state.project.timeSignature);
      const rawBeat = audioEngine.getCurrentBeat();
      const grid = state.quantizeGrid;
      const quantized = Math.round(rawBeat / grid) * grid;
      const startBeat = quantized >= totalBeats ? 0 : quantized;
      const createdIds = state.addNotes(
        stem.id,
        midis.map((midi) => ({
          midi,
          startBeat,
          durationBeats: stem.isDrum ? Math.max(grid, 0.25) : grid,
          velocity,
        })),
      );
      if (!stem.isDrum && createdIds.length > 0) {
        recorded = {
          noteIds: createdIds,
          startBeat,
          startTimeMs: performance.now(),
          bpm: project.bpm,
          grid,
          totalBeats,
        };
      }
    }

    activePadsRef.current.set(pointerId, { stemId: stem.id, midis, recorded });
    for (const m of midis) {
      void audioEngine.noteOn(stem.id, stem.instrumentId, m, velocity);
      state.addLiveMidi(m);
    }
  };

  return (
    <div
      ref={containerRef}
      className="flex-1 flex flex-col min-h-0 overflow-y-auto p-3 space-y-3 bg-zinc-950 select-none"
      onContextMenu={(e) => e.preventDefault()}
    >
      {/* Stem Quick-Switcher Strip */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
        {stemIds.map((stemId) => {
          const st = section.stems[stemId];
          const isSelected = stemId === activeStemId;
          return (
            <button
              key={stemId}
              onClick={() => setActiveStem(stemId)}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs font-semibold shrink-0 transition cursor-pointer ${
                isSelected
                  ? 'bg-zinc-800 border-amber-400 text-zinc-100 shadow-sm'
                  : 'bg-zinc-900 border-zinc-800 text-zinc-400'
              }`}
            >
              <span className="w-2 h-2 rounded-full" style={{ backgroundColor: st.color }} />
              {st.shortLabel}
            </button>
          );
        })}
      </div>

      {/* Controls Row: Note Repeat + Octave */}
      <div className="flex flex-wrap items-center justify-between gap-2 bg-zinc-900/90 border border-zinc-800 rounded-lg p-2">
        <div className="flex items-center gap-1.5 flex-wrap">
          <button
            onClick={() => setNoteRepeatEnabled(!noteRepeatEnabled)}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md border text-xs font-semibold transition cursor-pointer ${
              noteRepeatEnabled
                ? 'bg-rose-500/25 border-rose-500/60 text-rose-200'
                : 'bg-zinc-950 border-zinc-700 text-zinc-300'
            }`}
          >
            <Repeat className="w-3.5 h-3.5" />
            Repeat {noteRepeatEnabled ? 'ON' : 'OFF'}
          </button>

          {noteRepeatEnabled && (
            <div className="flex items-center gap-1 bg-zinc-950 border border-rose-500/40 rounded-md p-0.5">
              {REPEAT_RATES.map((r) => (
                <button
                  key={r.value}
                  onClick={() => setNoteRepeatRate(r.value)}
                  className={`px-2 py-1 rounded font-mono text-xs cursor-pointer ${
                    noteRepeatRate === r.value
                      ? 'bg-rose-500/30 text-rose-100 font-bold'
                      : 'text-zinc-400'
                  }`}
                >
                  {r.label}
                </button>
              ))}
            </div>
          )}
        </div>

        {!activeStem.isDrum && (
          <div className="flex items-center gap-1 bg-zinc-950 border border-zinc-800 rounded-md px-1.5 py-1">
            <button
              onClick={() => setQwertyOctave(qwertyOctave - 1)}
              className="p-1 text-zinc-300 active:bg-zinc-800 rounded cursor-pointer"
              aria-label="Octave Down"
            >
              <Minus className="w-4 h-4" />
            </button>
            <span className="font-mono text-xs text-zinc-200 px-1.5">Oct {qwertyOctave}</span>
            <button
              onClick={() => setQwertyOctave(qwertyOctave + 1)}
              className="p-1 text-zinc-300 active:bg-zinc-800 rounded cursor-pointer"
              aria-label="Octave Up"
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>

      {isStemSilenced && (
        <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-rose-500/15 border border-rose-500/40 text-rose-200 text-xs">
          <VolumeX className="w-4 h-4 shrink-0" />
          This stem is muted (or another stem is Soloed). Unmute it in the Stems tab to hear pads.
        </div>
      )}

      {/* Drum Pads OR Melodic Scale-Lock + Chord Pads */}
      {activeStem.isDrum ? (
        <div className="grid grid-cols-2 gap-2.5 flex-1">
          {DRUM_LANES.slice()
            .reverse()
            .map((lane) => {
              const isLit = activeLiveMidis.includes(lane.midi);
              return (
                <button
                  key={lane.midi}
                  type="button"
                  onContextMenu={(e) => e.preventDefault()}
                  onPointerDown={(e) => {
                    e.preventDefault();
                    try {
                      e.currentTarget.setPointerCapture(e.pointerId);
                    } catch {
                      // ignore
                    }
                    handlePadDown(e.pointerId, [lane.midi], 0.9);
                  }}
                  onPointerUp={(e) => handlePadUp(e.pointerId)}
                  onPointerCancel={(e) => handlePadUp(e.pointerId)}
                  onLostPointerCapture={(e) => handlePadUp(e.pointerId)}
                  className={`touch-pad rounded-xl border-2 p-4 flex flex-col items-start justify-between min-h-[82px] transition active:scale-[0.97] cursor-pointer ${
                    isLit
                      ? 'bg-amber-500 text-zinc-950 border-amber-300 shadow-lg shadow-amber-500/30'
                      : 'bg-zinc-900 border-zinc-700/90 text-zinc-100'
                  }`}
                >
                  <div className="flex items-center gap-2 w-full justify-between pointer-events-none">
                    <span className="text-sm font-bold">{lane.name}</span>
                    <span
                      className="w-3 h-3 rounded-full shrink-0"
                      style={{ backgroundColor: isLit ? '#18181b' : lane.color }}
                    />
                  </div>
                  <span className={`text-[11px] pointer-events-none ${isLit ? 'text-zinc-900' : 'text-zinc-400'}`}>
                    {lane.hint}
                  </span>
                </button>
              );
            })}
        </div>
      ) : (
        <>
          {/* Diatonic Chord Pads */}
          <div className="space-y-1.5">
            <div className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
              In-Key Chord Pads
            </div>
            <div className="grid grid-cols-3 gap-2">
              {chords.map((chord) => {
                const midis = getChordMidiVoicing(chord, Math.max(3, qwertyOctave - 1));
                return (
                  <button
                    key={chord.romanNumeral}
                    type="button"
                    onContextMenu={(e) => e.preventDefault()}
                    onPointerDown={(e) => {
                      e.preventDefault();
                      try {
                        e.currentTarget.setPointerCapture(e.pointerId);
                      } catch {
                        // ignore
                      }
                      handlePadDown(e.pointerId, midis, 0.75);
                    }}
                    onPointerUp={(e) => handlePadUp(e.pointerId)}
                    onPointerCancel={(e) => handlePadUp(e.pointerId)}
                    onLostPointerCapture={(e) => handlePadUp(e.pointerId)}
                    className="touch-pad rounded-xl bg-zinc-900 active:bg-cyan-500/30 border border-zinc-700 active:border-cyan-400 py-2.5 px-2 text-center transition cursor-pointer"
                  >
                    <div className="text-xs font-bold text-cyan-300 pointer-events-none">{chord.romanNumeral}</div>
                    <div className="text-[11px] font-mono text-zinc-200 pointer-events-none">
                      {formatChordName(chord, section.root, section.scaleId)}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Large Scale-Lock Note Pads */}
          <div className="space-y-1.5 flex-1 flex flex-col">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                Scale-Lock Keys (Gold = Bar 1 Chord Anchor)
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2.5 flex-1">
              {Array.from({ length: 10 }, (_, idx) => {
                const midi = scaleDegreeToMidi(idx, section.root, section.scaleId, qwertyOctave);
                const isLit = activeLiveMidis.includes(midi);
                const role = getNoteRole(midi, section.root, section.scaleId, activeBarChord);
                const isChordTone =
                  role === 'root' || role === 'third' || role === 'fifth' || role === 'seventh';
                const badge =
                  role === 'root'
                    ? 'R'
                    : role === 'third'
                      ? '3'
                      : role === 'fifth'
                        ? '5'
                        : role === 'seventh'
                          ? '7'
                          : null;
                return (
                  <button
                    key={idx}
                    type="button"
                    onContextMenu={(e) => e.preventDefault()}
                    onPointerDown={(e) => {
                      e.preventDefault();
                      try {
                        e.currentTarget.setPointerCapture(e.pointerId);
                      } catch {
                        // ignore
                      }
                      handlePadDown(e.pointerId, [midi], 0.85);
                    }}
                    onPointerUp={(e) => handlePadUp(e.pointerId)}
                    onPointerCancel={(e) => handlePadUp(e.pointerId)}
                    onLostPointerCapture={(e) => handlePadUp(e.pointerId)}
                    className={`touch-pad rounded-xl border-2 px-3 py-3.5 flex items-center justify-between transition active:scale-[0.97] cursor-pointer ${
                      isLit
                        ? 'bg-amber-400 text-zinc-950 border-amber-200 shadow-lg shadow-amber-500/30'
                        : isChordTone
                          ? 'bg-amber-500/15 border-amber-500/55 text-amber-100'
                          : 'bg-zinc-900 border-cyan-500/35 text-zinc-100'
                    }`}
                  >
                    <span className="text-base font-bold font-mono pointer-events-none">
                      {formatMidiForScale(midi, section.root, section.scaleId)}
                    </span>
                    {badge ? (
                      <span
                        className={`px-1.5 py-0.5 rounded text-[10px] font-mono font-bold pointer-events-none ${
                          isLit ? 'bg-zinc-950 text-amber-300' : 'bg-amber-400 text-zinc-950'
                        }`}
                      >
                        {badge}
                      </span>
                    ) : (
                      <span
                        className={`text-[10px] pointer-events-none ${
                          isLit ? 'text-zinc-900' : 'text-cyan-300/80'
                        }`}
                      >
                        Scale
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </>
      )}
    </div>
  );
};
