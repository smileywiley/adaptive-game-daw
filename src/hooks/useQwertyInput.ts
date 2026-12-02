import { useEffect, useRef } from 'react';
import { useDawStore } from '../store/useDawStore';
import { audioEngine } from '../audio/audioEngine';
import { NoteRepeatHandle, startNoteRepeat } from '../audio/noteRepeat';
import {
  getBeatsPerBar,
  getChordMidiVoicing,
  getScaleChordOptions,
  scaleDegreeToMidi,
} from '../theory/musicTheory';
import { DRUM_LANES, StemId } from '../types/daw';

// Scale-Lock row: A S D F G H J K L ; maps directly to degrees 1..10 of the active scale
export const SCALE_LOCK_KEYS = ['a', 's', 'd', 'f', 'g', 'h', 'j', 'k', 'l', ';'] as const;

// Two-row chromatic layout when Scale-Lock is OFF
const LOWER_ROW_KEYS = ['z', 'x', 'c', 'v', 'b', 'n', 'm'] as const;
const UPPER_ROW_KEYS = ['q', 'w', 'e', 'r', 't', 'y', 'u', 'i'] as const;

interface RecordedKeyMeta {
  noteIds: string[];
  startBeat: number;
  startTimeMs: number;
  bpm: number;
  grid: number;
  totalBeats: number;
}

interface HeldKeyEntry {
  stemId: StemId;
  midis: number[];
  recorded?: RecordedKeyMeta;
  repeatHandle?: NoteRepeatHandle;
}

export function useQwertyInput(): void {
  const heldKeyToNotes = useRef<Map<string, HeldKeyEntry>>(new Map());

  useEffect(() => {
    const isTypingInInput = (target: EventTarget | null): boolean => {
      if (!(target instanceof HTMLElement)) return false;
      const tag = target.tagName;
      return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
    };

    const recordNotesIfArmed = (
      midis: number[],
      velocity = 0.82,
      isDrum = false,
    ): RecordedKeyMeta | undefined => {
      const state = useDawStore.getState();
      if (!state.isPlaying || !state.isRecording) return undefined;
      const section = state.getActiveSection();
      const totalBeats = section.bars * getBeatsPerBar(state.project.timeSignature);
      const rawBeat = audioEngine.getCurrentBeat();
      const grid = state.quantizeGrid;
      const quantized = Math.round(rawBeat / grid) * grid;
      const startBeat = quantized >= totalBeats ? 0 : quantized;
      const durationBeats = isDrum ? Math.max(grid, 0.25) : grid;

      const noteIds = state.addNotes(
        state.activeStemId,
        midis.map((midi) => ({
          midi,
          startBeat,
          durationBeats,
          velocity,
        })),
      );
      if (isDrum || noteIds.length === 0) return undefined;
      return {
        noteIds,
        startBeat,
        startTimeMs: performance.now(),
        bpm: state.project.bpm,
        grid,
        totalBeats,
      };
    };

    const finalizeRecordedSustain = (entry: HeldKeyEntry) => {
      if (!entry.recorded) return;
      const { noteIds, startBeat, startTimeMs, bpm, grid, totalBeats } = entry.recorded;
      const heldBeats = ((performance.now() - startTimeMs) / 1000) * (bpm / 60);
      const quantizedDur = Math.round(heldBeats / grid) * grid;
      const finalDur = Math.max(grid, Math.min(totalBeats - startBeat, quantizedDur));
      if (finalDur <= grid) return;
      const state = useDawStore.getState();
      for (let i = 0; i < noteIds.length; i++) {
        state.updateNote(entry.stemId, noteIds[i], { durationBeats: finalDur }, i === noteIds.length - 1);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
      if (isTypingInInput(e.target)) return;

      const key = e.key.toLowerCase();
      const state = useDawStore.getState();

      // Transport & utility shortcuts
      if (e.code === 'Space') {
        e.preventDefault();
        void state.togglePlay();
        return;
      }
      if (key === '-') {
        state.setQwertyOctave(state.qwertyOctave - 1);
        return;
      }
      if (key === '=' || key === '+') {
        state.setQwertyOctave(state.qwertyOctave + 1);
        return;
      }

      const section = state.getActiveSection();
      const stem = section.stems[state.activeStemId];

      // 1-8 Instant Diatonic Chord Triggers
      if (/^[1-8]$/.test(key) && !stem.isDrum) {
        const idx = parseInt(key, 10) - 1;
        const chords = getScaleChordOptions(section.root, section.scaleId);
        const chord = chords[idx % chords.length];
        if (!chord) return;
        const midis = getChordMidiVoicing(chord, Math.max(3, state.qwertyOctave - 1));
        if (state.noteRepeatEnabled) {
          const repeatHandle = startNoteRepeat(stem.id, stem.instrumentId, midis, 0.72, false);
          heldKeyToNotes.current.set(key, { stemId: stem.id, midis, repeatHandle });
          for (const m of midis) state.addLiveMidi(m);
        } else {
          const recorded = recordNotesIfArmed(midis, 0.72, false);
          heldKeyToNotes.current.set(key, { stemId: stem.id, midis, recorded });
          for (const m of midis) {
            void audioEngine.noteOn(stem.id, stem.instrumentId, m, 0.72);
            state.addLiveMidi(m);
          }
        }
        state.markAudioUnlocked();
        return;
      }

      // Drum kit mapping when Percussion stem is active
      if (stem.isDrum) {
        const drumIdx = SCALE_LOCK_KEYS.indexOf(key as (typeof SCALE_LOCK_KEYS)[number]);
        if (drumIdx !== -1 && drumIdx < DRUM_LANES.length) {
          // Reverse so A = Kick, S = Snare, D = Clap, etc.
          const lane = DRUM_LANES[DRUM_LANES.length - 1 - drumIdx];
          if (state.noteRepeatEnabled) {
            const repeatHandle = startNoteRepeat(stem.id, stem.instrumentId, [lane.midi], 0.9, true);
            heldKeyToNotes.current.set(key, { stemId: stem.id, midis: [lane.midi], repeatHandle });
          } else {
            heldKeyToNotes.current.set(key, { stemId: stem.id, midis: [lane.midi] });
            void audioEngine.noteOn(stem.id, stem.instrumentId, lane.midi, 0.9);
            recordNotesIfArmed([lane.midi], 0.9, true);
          }
          state.addLiveMidi(lane.midi);
          state.markAudioUnlocked();
        }
        return;
      }

      let resolvedMidi: number | null = null;

      if (state.scaleLock) {
        // Primary Scale-Lock home row (A-;)
        const scaleIdx = SCALE_LOCK_KEYS.indexOf(key as (typeof SCALE_LOCK_KEYS)[number]);
        if (scaleIdx !== -1) {
          resolvedMidi = scaleDegreeToMidi(scaleIdx, section.root, section.scaleId, state.qwertyOctave);
        } else {
          // Z-M = lower octave scale degrees, Q-I = upper octave scale degrees
          const lowerIdx = LOWER_ROW_KEYS.indexOf(key as (typeof LOWER_ROW_KEYS)[number]);
          const upperIdx = UPPER_ROW_KEYS.indexOf(key as (typeof UPPER_ROW_KEYS)[number]);
          if (lowerIdx !== -1) {
            resolvedMidi = scaleDegreeToMidi(lowerIdx, section.root, section.scaleId, state.qwertyOctave - 1);
          } else if (upperIdx !== -1) {
            resolvedMidi = scaleDegreeToMidi(upperIdx, section.root, section.scaleId, state.qwertyOctave + 1);
          }
        }
      } else {
        // Chromatic white-key style mapping on Z-M (lower) & Q-I (upper)
        const whiteOffsets = [0, 2, 4, 5, 7, 9, 11, 12];
        const lowerIdx = LOWER_ROW_KEYS.indexOf(key as (typeof LOWER_ROW_KEYS)[number]);
        const upperIdx = UPPER_ROW_KEYS.indexOf(key as (typeof UPPER_ROW_KEYS)[number]);
        const homeIdx = SCALE_LOCK_KEYS.indexOf(key as (typeof SCALE_LOCK_KEYS)[number]);
        if (lowerIdx !== -1) {
          resolvedMidi = (state.qwertyOctave) * 12 + whiteOffsets[lowerIdx];
        } else if (upperIdx !== -1) {
          resolvedMidi = (state.qwertyOctave + 2) * 12 + whiteOffsets[upperIdx];
        } else if (homeIdx !== -1) {
          resolvedMidi = (state.qwertyOctave + 1) * 12 + (whiteOffsets[homeIdx] ?? homeIdx);
        }
      }

      if (resolvedMidi !== null) {
        if (state.noteRepeatEnabled) {
          const repeatHandle = startNoteRepeat(stem.id, stem.instrumentId, [resolvedMidi], 0.85, false);
          heldKeyToNotes.current.set(key, { stemId: stem.id, midis: [resolvedMidi], repeatHandle });
        } else {
          const recorded = recordNotesIfArmed([resolvedMidi], 0.85, false);
          heldKeyToNotes.current.set(key, { stemId: stem.id, midis: [resolvedMidi], recorded });
          void audioEngine.noteOn(stem.id, stem.instrumentId, resolvedMidi, 0.85);
        }
        state.addLiveMidi(resolvedMidi);
        state.markAudioUnlocked();
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      const entry = heldKeyToNotes.current.get(key);
      if (!entry) return;
      heldKeyToNotes.current.delete(key);
      entry.repeatHandle?.stop();
      const state = useDawStore.getState();
      for (const m of entry.midis) {
        if (!entry.repeatHandle) {
          audioEngine.noteOff(entry.stemId, m);
        }
        state.removeLiveMidi(m);
      }
      finalizeRecordedSustain(entry);
    };

    const handleBlur = () => {
      const state = useDawStore.getState();
      for (const entry of heldKeyToNotes.current.values()) {
        entry.repeatHandle?.stop();
        for (const m of entry.midis) {
          if (!entry.repeatHandle) {
            audioEngine.noteOff(entry.stemId, m);
          }
          state.removeLiveMidi(m);
        }
        finalizeRecordedSustain(entry);
      }
      heldKeyToNotes.current.clear();
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('blur', handleBlur);
    return () => {
      for (const entry of heldKeyToNotes.current.values()) {
        entry.repeatHandle?.stop();
      }
      heldKeyToNotes.current.clear();
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('blur', handleBlur);
    };
  }, []);
}
