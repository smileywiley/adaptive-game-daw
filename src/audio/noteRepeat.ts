import { useDawStore } from '../store/useDawStore';
import { audioEngine } from './audioEngine';
import { getBeatsPerBar } from '../theory/musicTheory';
import { InstrumentPresetId, StemId } from '../types/daw';

export interface NoteRepeatHandle {
  stop: () => void;
}

/**
 * Starts a BPM-synced Note Repeat loop for one or more held MIDI notes.
 * Immediately triggers the first hit, then re-triggers every `noteRepeatRate` beats
 * while held (both live audition and quantized recording if Record is armed).
 */
export function startNoteRepeat(
  stemId: StemId,
  instrumentId: InstrumentPresetId,
  midis: number[],
  velocity: number,
  isDrum: boolean,
): NoteRepeatHandle {
  let stopped = false;

  const fireOnce = () => {
    if (stopped) return;
    const state = useDawStore.getState();
    const rate = state.noteRepeatRate;
    const secPerBeat = 60 / state.project.bpm;
    const hitDurSec = Math.max(0.04, rate * secPerBeat * (isDrum ? 0.85 : 0.8));

    if (state.isPlaying && state.isRecording) {
      const section = state.getActiveSection();
      const totalBeats = section.bars * getBeatsPerBar(state.project.timeSignature);
      const rawBeat = audioEngine.getCurrentBeat();
      const quantized = Math.round(rawBeat / rate) * rate;
      const startBeat = quantized >= totalBeats ? 0 : Number(quantized.toFixed(4));
      const durationBeats = isDrum ? Math.max(rate, 0.125) : rate;

      const createdIds = state.addNotes(
        stemId,
        midis.map((midi) => ({
          midi,
          startBeat,
          durationBeats,
          velocity,
        })),
      );
      if (createdIds.length > 0) {
        audioEngine.suppressNotesForCurrentPass(createdIds, Math.max(0.25, rate * secPerBeat * 1.5));
      }
    }

    for (const midi of midis) {
      void audioEngine.auditionNote(stemId, instrumentId, midi, hitDurSec, velocity);
    }
  };

  fireOnce();

  const initialState = useDawStore.getState();
  const intervalMs = Math.max(
    45,
    Math.round((60 / initialState.project.bpm) * initialState.noteRepeatRate * 1000),
  );
  const timerId = window.setInterval(fireOnce, intervalMs);

  return {
    stop: () => {
      if (stopped) return;
      stopped = true;
      window.clearInterval(timerId);
    },
  };
}
