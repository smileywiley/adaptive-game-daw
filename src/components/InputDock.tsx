import React, { useEffect, useRef } from 'react';
import { Keyboard, Minus, Plus, Usb, VolumeX } from 'lucide-react';
import { useDawStore } from '../store/useDawStore';
import { SCALE_LOCK_KEYS } from '../hooks/useQwertyInput';
import {
  formatChordName,
  formatMidiForScale,
  getBeatsPerBar,
  getChordMidiVoicing,
  getScaleChordOptions,
  scaleDegreeToMidi,
} from '../theory/musicTheory';
import { audioEngine } from '../audio/audioEngine';
import { NoteRepeatHandle, startNoteRepeat } from '../audio/noteRepeat';
import { DRUM_LANES, getSectionStemIds, StemId } from '../types/daw';

interface ActiveDockPress {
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

export const InputDock: React.FC = () => {
  const section = useDawStore((s) => s.getActiveSection());
  const activeStemId = useDawStore((s) => s.activeStemId);
  const scaleLock = useDawStore((s) => s.scaleLock);
  const qwertyOctave = useDawStore((s) => s.qwertyOctave);
  const activeLiveMidis = useDawStore((s) => s.activeLiveMidis);
  const midiDevices = useDawStore((s) => s.midiDevices);
  const setQwertyOctave = useDawStore((s) => s.setQwertyOctave);
  const markAudioUnlocked = useDawStore((s) => s.markAudioUnlocked);

  const activeStem = section.stems[activeStemId];
  const anySolo = getSectionStemIds(section).some((id) => section.stems[id]?.solo);
  const isStemSilenced = anySolo ? !activeStem.solo : activeStem.muted;
  const chords = getScaleChordOptions(section.root, section.scaleId).slice(0, 8);

  const activePressesRef = useRef<Map<number, ActiveDockPress>>(new Map());

  const releasePress = (pointerId: number) => {
    const press = activePressesRef.current.get(pointerId);
    if (!press) return;
    activePressesRef.current.delete(pointerId);
    press.repeatHandle?.stop();

    const state = useDawStore.getState();
    for (const m of press.midis) {
      const stillHeldByOther = Array.from(activePressesRef.current.values()).some(
        (other) => other.stemId === press.stemId && other.midis.includes(m),
      );
      if (!stillHeldByOther) {
        if (!press.repeatHandle) {
          audioEngine.noteOff(press.stemId, m);
        }
        state.removeLiveMidi(m);
      }
    }

    if (press.recorded) {
      const { noteIds, startBeat, startTimeMs, bpm, grid, totalBeats } = press.recorded;
      const heldBeats = ((performance.now() - startTimeMs) / 1000) * (bpm / 60);
      const quantizedDur = Math.round(heldBeats / grid) * grid;
      const finalDur = Math.max(grid, Math.min(totalBeats - startBeat, quantizedDur));
      if (finalDur > grid) {
        for (let i = 0; i < noteIds.length; i++) {
          state.updateNote(press.stemId, noteIds[i], { durationBeats: finalDur }, i === noteIds.length - 1);
        }
      }
    }
  };

  useEffect(() => {
    const onWindowPointerEnd = (e: PointerEvent) => {
      if (activePressesRef.current.has(e.pointerId)) {
        releasePress(e.pointerId);
      }
    };
    const releaseAll = () => {
      for (const pointerId of Array.from(activePressesRef.current.keys())) {
        releasePress(pointerId);
      }
    };
    const onVisibility = () => {
      if (document.hidden) releaseAll();
    };

    window.addEventListener('pointerup', onWindowPointerEnd);
    window.addEventListener('pointercancel', onWindowPointerEnd);
    window.addEventListener('blur', releaseAll);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('pointerup', onWindowPointerEnd);
      window.removeEventListener('pointercancel', onWindowPointerEnd);
      window.removeEventListener('blur', releaseAll);
      document.removeEventListener('visibilitychange', onVisibility);
      releaseAll();
    };
  }, []);

  const triggerNotesDown = (pointerId: number, midis: number[], velocity = 0.85) => {
    markAudioUnlocked();
    if (activePressesRef.current.has(pointerId)) {
      releasePress(pointerId);
    }

    const state = useDawStore.getState();
    const sec = state.getActiveSection();
    const stem = sec.stems[state.activeStemId];
    if (!stem) return;

    if (state.noteRepeatEnabled) {
      const repeatHandle = startNoteRepeat(stem.id, stem.instrumentId, midis, velocity, stem.isDrum);
      activePressesRef.current.set(pointerId, { stemId: stem.id, midis, repeatHandle });
      for (const m of midis) state.addLiveMidi(m);
      return;
    }

    let recorded: ActiveDockPress['recorded'];
    if (state.isPlaying && state.isRecording) {
      const totalBeats = sec.bars * getBeatsPerBar(state.project.timeSignature);
      const rawBeat = audioEngine.getCurrentBeat();
      const grid = state.quantizeGrid;
      const quantized = Math.round(rawBeat / grid) * grid;
      const startBeat = quantized >= totalBeats ? 0 : quantized;
      const durationBeats = stem.isDrum ? Math.max(grid, 0.25) : grid;

      const noteIds = state.addNotes(
        stem.id,
        midis.map((midi) => ({
          midi,
          startBeat,
          durationBeats,
          velocity,
        })),
      );
      if (!stem.isDrum && noteIds.length > 0) {
        recorded = {
          noteIds,
          startBeat,
          startTimeMs: performance.now(),
          bpm: state.project.bpm,
          grid,
          totalBeats,
        };
      }
    }

    activePressesRef.current.set(pointerId, { stemId: stem.id, midis, recorded });
    for (const m of midis) {
      void audioEngine.noteOn(stem.id, stem.instrumentId, m, velocity);
      state.addLiveMidi(m);
    }
  };

  const handleChordDown = (e: React.PointerEvent<HTMLButtonElement>, idx: number) => {
    e.preventDefault();
    const chord = chords[idx];
    if (!chord) return;
    const midis = getChordMidiVoicing(chord, Math.max(3, qwertyOctave - 1));
    triggerNotesDown(e.pointerId, midis, 0.72);
  };

  const handleKeyDown = (e: React.PointerEvent<HTMLButtonElement>, midi: number, velocity = 0.85) => {
    e.preventDefault();
    triggerNotesDown(e.pointerId, [midi], velocity);
  };

  return (
    <footer className="hidden md:flex studio-panel border-t px-3 py-2 flex-wrap items-center justify-between gap-3 select-none">
      {/* Left: Input Status & Octave Control */}
      <div className="flex items-center gap-3">
        <div className="flex items-center gap-1.5 text-xs text-zinc-300">
          <Keyboard className="w-4 h-4 text-amber-400" />
          <div>
            <div className="font-semibold leading-tight flex items-center gap-1.5">
              <span>
                {activeStem.isDrum
                  ? 'Drum Pads (A–J)'
                  : scaleLock
                    ? 'Scale-Lock Keys (A–;)'
                    : 'QWERTY Keys (Z–M / Q–I)'}
              </span>
              {isStemSilenced && (
                <span
                  className="inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded bg-rose-500/20 border border-rose-500/40 text-rose-300 text-[9px] font-semibold"
                  title="Unmute this stem (or clear Solo on other stems) to hear live keys"
                >
                  <VolumeX className="w-2.5 h-2.5" />
                  Stem Muted
                </span>
              )}
            </div>
            <div className="text-[10px] text-zinc-500">
              {midiDevices.length > 0 ? (
                <span className="text-emerald-400 flex items-center gap-1">
                  <Usb className="w-3 h-3" /> {midiDevices[0].name} active
                </span>
              ) : (
                'Space = Play · Plug in Mini MIDI anytime'
              )}
            </div>
          </div>
        </div>

        {!activeStem.isDrum && (
          <div className="flex items-center gap-1 bg-zinc-900 border border-zinc-800 rounded px-1.5 py-0.5 text-[11px]">
            <button
              onClick={() => setQwertyOctave(qwertyOctave - 1)}
              className="p-0.5 text-zinc-400 hover:text-zinc-100 cursor-pointer"
              title="Octave Down (-)"
            >
              <Minus className="w-3 h-3" />
            </button>
            <span className="font-mono text-zinc-200 px-1">Oct {qwertyOctave}</span>
            <button
              onClick={() => setQwertyOctave(qwertyOctave + 1)}
              className="p-0.5 text-zinc-400 hover:text-zinc-100 cursor-pointer"
              title="Octave Up (=)"
            >
              <Plus className="w-3 h-3" />
            </button>
          </div>
        )}
      </div>

      {/* Center: Interactive Scale-Lock / Drum Key Strip */}
      <div className="flex items-center gap-1 overflow-x-auto">
        {activeStem.isDrum
          ? DRUM_LANES.slice()
              .reverse()
              .map((lane, idx) => {
                const keyChar = SCALE_LOCK_KEYS[idx]?.toUpperCase() ?? '';
                const isLit = activeLiveMidis.includes(lane.midi);
                return (
                  <button
                    key={lane.midi}
                    onPointerDown={(e) => handleKeyDown(e, lane.midi, 0.9)}
                    onPointerUp={(e) => releasePress(e.pointerId)}
                    onPointerCancel={(e) => releasePress(e.pointerId)}
                    className={`px-2 py-1 rounded border text-center min-w-[54px] transition cursor-pointer ${
                      isLit
                        ? 'bg-amber-500 text-zinc-950 border-amber-300 scale-95'
                        : 'bg-zinc-950 border-zinc-800 hover:border-zinc-600 text-zinc-200'
                    }`}
                  >
                    <div className="text-[10px] font-mono text-zinc-500">{keyChar}</div>
                    <div className="text-[10px] font-bold">{lane.shortName}</div>
                  </button>
                );
              })
          : SCALE_LOCK_KEYS.slice(0, 8).map((k, idx) => {
              const midi = scaleDegreeToMidi(idx, section.root, section.scaleId, qwertyOctave);
              const isLit = activeLiveMidis.includes(midi);
              const isRoot = idx === 0 || idx === 7;
              return (
                <button
                  key={k}
                  onPointerDown={(e) => handleKeyDown(e, midi, 0.85)}
                  onPointerUp={(e) => releasePress(e.pointerId)}
                  onPointerCancel={(e) => releasePress(e.pointerId)}
                  className={`px-2 py-1 rounded border text-center min-w-[42px] transition cursor-pointer ${
                    isLit
                      ? 'bg-amber-400 text-zinc-950 border-amber-300 scale-95'
                      : isRoot
                        ? 'bg-amber-500/15 border-amber-500/40 text-amber-200 hover:bg-amber-500/25'
                        : 'bg-zinc-950 border-zinc-800 hover:border-zinc-600 text-zinc-200'
                  }`}
                >
                  <div className="text-[9px] font-mono opacity-60">{k.toUpperCase()}</div>
                  <div className="text-[11px] font-bold font-mono">
                    {formatMidiForScale(midi, section.root, section.scaleId)}
                  </div>
                </button>
              );
            })}
      </div>

      {/* Right: 1-8 Instant One-Finger Chord Triggers */}
      {!activeStem.isDrum && (
        <div className="flex items-center gap-1">
          <span className="text-[10px] uppercase tracking-wider text-zinc-500 mr-1">
            Chords (1–8)
          </span>
          {chords.map((c, idx) => {
            const chordMidis = getChordMidiVoicing(c, Math.max(3, qwertyOctave - 1));
            const isChordLit =
              chordMidis.length > 0 && chordMidis.every((m) => activeLiveMidis.includes(m));
            return (
              <button
                key={`${c.romanNumeral}_${idx}`}
                onPointerDown={(e) => handleChordDown(e, idx)}
                onPointerUp={(e) => releasePress(e.pointerId)}
                onPointerCancel={(e) => releasePress(e.pointerId)}
                title={`${formatChordName(c, section.root, section.scaleId)} (${c.romanNumeral}) — ${c.vibeLabel}`}
                className={`px-2 py-1 rounded border text-center transition cursor-pointer ${
                  isChordLit
                    ? 'bg-cyan-400 text-zinc-950 border-cyan-200 scale-95'
                    : 'bg-zinc-900 hover:bg-zinc-800 border-zinc-800 hover:border-cyan-500/50'
                }`}
              >
                <div
                  className={`text-[9px] font-mono ${isChordLit ? 'text-zinc-900/75' : 'text-zinc-500'}`}
                >
                  {idx + 1}
                </div>
                <div
                  className={`text-[10px] font-bold ${isChordLit ? 'text-zinc-950' : 'text-cyan-300'}`}
                >
                  {c.romanNumeral}
                </div>
              </button>
            );
          })}
        </div>
      )}
    </footer>
  );
};
