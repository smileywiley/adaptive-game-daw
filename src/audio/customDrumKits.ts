import * as Tone from 'tone';
import { DRUM_LANES, InstrumentPresetId, StemToneSettings } from '../types/daw';
import { midiToNoteName } from '../theory/musicTheory';
import { getCustomInstrumentById } from './customInstruments';
import type { SynthVoiceWrapper } from './synthBank';

export type BuiltinDrumPieceId =
  | 'industrial_kick'
  | 'arcade_kick'
  | 'deep_house_kick'
  | 'sub_808_kick'
  | 'industrial_snare'
  | 'arcade_snare'
  | 'tight_909_snare'
  | 'industrial_clap'
  | 'arcade_clap'
  | 'lofi_rim'
  | 'industrial_closed_hat'
  | 'arcade_closed_hat'
  | 'industrial_open_hat'
  | 'arcade_open_hat'
  | 'shaker_hat'
  | 'industrial_perc'
  | 'arcade_perc'
  | 'tom_low'
  | 'cowbell_808'
  | 'industrial_crash'
  | 'arcade_crash'
  | 'sub_drop_fx';

export type DrumPieceCategory = 'kick' | 'snare' | 'hat' | 'perc' | 'fx';

export interface BuiltinDrumPieceMeta {
  id: BuiltinDrumPieceId;
  label: string;
  category: DrumPieceCategory;
}

export const BUILTIN_DRUM_PIECES: BuiltinDrumPieceMeta[] = [
  // Kicks
  { id: 'deep_house_kick', label: 'French House 909 Kick (Deep Punch)', category: 'kick' },
  { id: 'sub_808_kick', label: '808 Sub Boom Kick', category: 'kick' },
  { id: 'industrial_kick', label: 'Industrial Analog Kick', category: 'kick' },
  { id: 'arcade_kick', label: 'Retro Arcade Kick', category: 'kick' },
  // Snares & Claps
  { id: 'tight_909_snare', label: 'Tight 909 Snare', category: 'snare' },
  { id: 'industrial_snare', label: 'Industrial Gated Snare', category: 'snare' },
  { id: 'arcade_snare', label: '8-Bit Arcade Snare', category: 'snare' },
  { id: 'industrial_clap', label: 'Sharp House Clap', category: 'snare' },
  { id: 'arcade_clap', label: 'Retro Crisp Clap', category: 'snare' },
  { id: 'lofi_rim', label: 'Woody Rimshot / Click', category: 'snare' },
  // Hi-Hats
  { id: 'industrial_closed_hat', label: 'Analog Closed Hat', category: 'hat' },
  { id: 'arcade_closed_hat', label: 'Crisp 8-Bit Closed Hat', category: 'hat' },
  { id: 'shaker_hat', label: 'Soft Groove Shaker', category: 'hat' },
  { id: 'industrial_open_hat', label: 'Analog Open Hat', category: 'hat' },
  { id: 'arcade_open_hat', label: 'Retro Open Hat', category: 'hat' },
  // Perc & Toms
  { id: 'industrial_perc', label: 'Industrial Metallic Perc', category: 'perc' },
  { id: 'arcade_perc', label: 'Chiptune Zapper Perc', category: 'perc' },
  { id: 'tom_low', label: 'Synth Low Tom', category: 'perc' },
  { id: 'cowbell_808', label: 'Classic 808 Cowbell', category: 'perc' },
  // Crash & FX
  { id: 'industrial_crash', label: 'Wide Crash Cymbal', category: 'fx' },
  { id: 'arcade_crash', label: '8-Bit Noise Crash', category: 'fx' },
  { id: 'sub_drop_fx', label: 'Cinematic Sub Drop FX', category: 'fx' },
];

export const GM_DRUM_NOTE_NAMES: Record<number, string> = {
  35: 'Acoustic Bass Drum',
  36: 'Bass Drum / Kick',
  37: 'Side Stick / Rim',
  38: 'Acoustic Snare',
  39: 'Hand Clap',
  40: 'Electric Snare',
  41: 'Low Floor Tom',
  42: 'Closed Hi-Hat',
  43: 'High Floor Tom',
  44: 'Pedal Hi-Hat',
  45: 'Low Tom',
  46: 'Open Hi-Hat',
  47: 'Low-Mid Tom',
  48: 'Hi-Mid Tom',
  49: 'Crash Cymbal 1',
  50: 'High Tom',
  51: 'Ride Cymbal 1',
  52: 'Chinese Cymbal',
  53: 'Ride Bell',
  54: 'Tambourine',
  55: 'Splash Cymbal',
  56: 'Cowbell',
  57: 'Crash Cymbal 2',
  59: 'Ride Cymbal 2',
  60: 'Hi Bongo',
  61: 'Low Bongo',
  62: 'Mute Hi Conga',
  63: 'Open Hi Conga',
  64: 'Low Conga',
  70: 'Maracas / Shaker',
  75: 'Claves',
};

export interface DrumPadSlotConfig {
  sourceType: 'builtin' | 'custom_sample';
  builtinPieceId: BuiltinDrumPieceId;
  customInstrumentId?: string;
  sourceMidi?: number;
  pitchSemitones: number;
  gain: number;
}

export interface CustomDrumKitDefinition {
  id: `custom:kit_${string}`;
  name: string;
  pads: Record<number, DrumPadSlotConfig>;
}

export function createDefaultDrumKitPads(): Record<number, DrumPadSlotConfig> {
  return {
    36: { sourceType: 'builtin', builtinPieceId: 'deep_house_kick', pitchSemitones: 0, gain: 1.0 },
    38: { sourceType: 'builtin', builtinPieceId: 'tight_909_snare', pitchSemitones: 0, gain: 1.0 },
    39: { sourceType: 'builtin', builtinPieceId: 'industrial_clap', pitchSemitones: 0, gain: 0.95 },
    42: { sourceType: 'builtin', builtinPieceId: 'industrial_closed_hat', pitchSemitones: 0, gain: 0.9 },
    45: { sourceType: 'builtin', builtinPieceId: 'tom_low', pitchSemitones: 0, gain: 0.95 },
    46: { sourceType: 'builtin', builtinPieceId: 'industrial_open_hat', pitchSemitones: 0, gain: 0.9 },
    49: { sourceType: 'builtin', builtinPieceId: 'industrial_crash', pitchSemitones: 0, gain: 0.85 },
  };
}

export interface DrumKitRecipe {
  id: string;
  label: string;
  name: string;
  pads: Record<number, DrumPadSlotConfig>;
}

export const DRUM_KIT_RECIPES: DrumKitRecipe[] = [
  {
    id: 'french_house_909',
    label: 'French House 909',
    name: 'French House 909 Kit',
    pads: {
      36: { sourceType: 'builtin', builtinPieceId: 'deep_house_kick', pitchSemitones: 0, gain: 1.15 },
      38: { sourceType: 'builtin', builtinPieceId: 'tight_909_snare', pitchSemitones: 0, gain: 1.0 },
      39: { sourceType: 'builtin', builtinPieceId: 'industrial_clap', pitchSemitones: 0, gain: 1.0 },
      42: { sourceType: 'builtin', builtinPieceId: 'arcade_closed_hat', pitchSemitones: 0, gain: 0.85 },
      45: { sourceType: 'builtin', builtinPieceId: 'cowbell_808', pitchSemitones: 0, gain: 0.8 },
      46: { sourceType: 'builtin', builtinPieceId: 'industrial_open_hat', pitchSemitones: 0, gain: 0.9 },
      49: { sourceType: 'builtin', builtinPieceId: 'industrial_crash', pitchSemitones: 0, gain: 0.85 },
    },
  },
  {
    id: 'sub_808_trap',
    label: '808 Sub & Shaker',
    name: '808 Sub & Shaker Kit',
    pads: {
      36: { sourceType: 'builtin', builtinPieceId: 'sub_808_kick', pitchSemitones: 0, gain: 1.15 },
      38: { sourceType: 'builtin', builtinPieceId: 'tight_909_snare', pitchSemitones: 1, gain: 1.0 },
      39: { sourceType: 'builtin', builtinPieceId: 'lofi_rim', pitchSemitones: 0, gain: 0.95 },
      42: { sourceType: 'builtin', builtinPieceId: 'shaker_hat', pitchSemitones: 0, gain: 0.95 },
      45: { sourceType: 'builtin', builtinPieceId: 'tom_low', pitchSemitones: -2, gain: 0.95 },
      46: { sourceType: 'builtin', builtinPieceId: 'industrial_open_hat', pitchSemitones: 0, gain: 0.85 },
      49: { sourceType: 'builtin', builtinPieceId: 'sub_drop_fx', pitchSemitones: 0, gain: 1.0 },
    },
  },
  {
    id: 'arcade_punch',
    label: 'Arcade + Deep Kick',
    name: 'Arcade Punch Hybrid',
    pads: {
      36: { sourceType: 'builtin', builtinPieceId: 'deep_house_kick', pitchSemitones: 0, gain: 1.05 },
      38: { sourceType: 'builtin', builtinPieceId: 'arcade_snare', pitchSemitones: 0, gain: 1.0 },
      39: { sourceType: 'builtin', builtinPieceId: 'arcade_clap', pitchSemitones: 0, gain: 0.95 },
      42: { sourceType: 'builtin', builtinPieceId: 'arcade_closed_hat', pitchSemitones: 0, gain: 0.9 },
      45: { sourceType: 'builtin', builtinPieceId: 'arcade_perc', pitchSemitones: 0, gain: 0.95 },
      46: { sourceType: 'builtin', builtinPieceId: 'arcade_open_hat', pitchSemitones: 0, gain: 0.9 },
      49: { sourceType: 'builtin', builtinPieceId: 'arcade_crash', pitchSemitones: 0, gain: 0.85 },
    },
  },
  {
    id: 'industrial_hybrid',
    label: 'Industrial Hybrid',
    name: 'Industrial Hybrid Kit',
    pads: {
      36: { sourceType: 'builtin', builtinPieceId: 'industrial_kick', pitchSemitones: -1, gain: 1.1 },
      38: { sourceType: 'builtin', builtinPieceId: 'industrial_snare', pitchSemitones: 0, gain: 1.0 },
      39: { sourceType: 'builtin', builtinPieceId: 'industrial_clap', pitchSemitones: 0, gain: 0.95 },
      42: { sourceType: 'builtin', builtinPieceId: 'industrial_closed_hat', pitchSemitones: 0, gain: 0.9 },
      45: { sourceType: 'builtin', builtinPieceId: 'industrial_perc', pitchSemitones: 0, gain: 0.95 },
      46: { sourceType: 'builtin', builtinPieceId: 'industrial_open_hat', pitchSemitones: 0, gain: 0.9 },
      49: { sourceType: 'builtin', builtinPieceId: 'sub_drop_fx', pitchSemitones: 0, gain: 0.95 },
    },
  },
];

const STORAGE_KEY = 'theorydaw_custom_drum_kits_v1';
const customDrumKits = new Map<string, CustomDrumKitDefinition>();
const kitListeners = new Set<() => void>();

function loadKitsFromStorage(): void {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return;
    for (const item of parsed) {
      if (item && typeof item.id === 'string' && typeof item.name === 'string' && item.pads) {
        customDrumKits.set(item.id, item as CustomDrumKitDefinition);
      }
    }
  } catch {
    // Ignore storage errors
  }
}

function persistKitsToStorage(): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(Array.from(customDrumKits.values())));
  } catch {
    // Ignore storage quota errors
  }
}

loadKitsFromStorage();

function notifyKitListeners(): void {
  kitListeners.forEach((fn) => fn());
}

export function subscribeCustomDrumKits(fn: () => void): () => void {
  kitListeners.add(fn);
  return () => {
    kitListeners.delete(fn);
  };
}

export function getCustomDrumKits(): CustomDrumKitDefinition[] {
  return Array.from(customDrumKits.values());
}

export function getCustomDrumKitById(id: string): CustomDrumKitDefinition | undefined {
  return customDrumKits.get(id);
}

export function saveCustomDrumKit(
  name: string,
  pads: Record<number, DrumPadSlotConfig>,
  existingId?: `custom:kit_${string}`,
): CustomDrumKitDefinition {
  const id: `custom:kit_${string}` =
    existingId && existingId.startsWith('custom:kit_')
      ? existingId
      : `custom:kit_${Date.now().toString(36)}`;
  const normalizedPads: Record<number, DrumPadSlotConfig> = {};
  const defaults = createDefaultDrumKitPads();
  for (const lane of DRUM_LANES) {
    normalizedPads[lane.midi] = { ...(pads[lane.midi] ?? defaults[lane.midi]) };
  }
  const kit: CustomDrumKitDefinition = {
    id,
    name: name.trim() || 'Custom Drum Kit',
    pads: normalizedPads,
  };
  customDrumKits.set(id, kit);
  persistKitsToStorage();
  notifyKitListeners();
  return kit;
}

export function deleteCustomDrumKit(id: string): void {
  if (!customDrumKits.has(id)) return;
  customDrumKits.delete(id);
  persistKitsToStorage();
  notifyKitListeners();
}

/** Maps any incoming MIDI note to one of the 7 standard DRUM_LANES keys. */
function mapMidiToDrumLane(midi: number): number {
  if (midi <= 37) return 36;
  if (midi === 38) return 38;
  if (midi === 39) return 39;
  if (midi === 42 || midi === 44) return 42;
  if (midi === 46) return 46;
  if (midi >= 48) return 49;
  return 45;
}

function semitoneRatio(semitones: number): number {
  return Math.pow(2, semitones / 12);
}

interface BuiltinPieceEngine {
  trigger: (time: number, velocity: number, pitchSemitones: number) => void;
  dispose: () => void;
}

function createBuiltinPieceEngine(
  pieceId: BuiltinDrumPieceId,
  destination: Tone.ToneAudioNode,
): BuiltinPieceEngine {
  const disposables: Tone.ToneAudioNode[] = [];

  switch (pieceId) {
    case 'deep_house_kick': {
      // Punchy 909/French House sub kick + crisp click transient
      const body = new Tone.MembraneSynth({
        pitchDecay: 0.055,
        octaves: 8,
        oscillator: { type: 'sine' },
        envelope: { attack: 0.001, decay: 0.34, sustain: 0.01, release: 0.18 },
      }).connect(destination);
      const clickFilter = new Tone.Filter(3600, 'bandpass').connect(destination);
      const click = new Tone.NoiseSynth({
        noise: { type: 'white' },
        envelope: { attack: 0.001, decay: 0.014, sustain: 0, release: 0.008 },
      }).connect(clickFilter);
      click.volume.value = -10;
      disposables.push(body, clickFilter, click);
      return {
        trigger: (time, vel, st) => {
          const freq = Tone.Frequency('C1').toFrequency() * semitoneRatio(st);
          body.triggerAttackRelease(freq, '8n', time, vel);
          click.triggerAttackRelease('64n', time, vel * 0.65);
        },
        dispose: () => disposables.forEach((n) => n.dispose()),
      };
    }

    case 'sub_808_kick': {
      const sub = new Tone.MembraneSynth({
        pitchDecay: 0.07,
        octaves: 5,
        oscillator: { type: 'sine' },
        envelope: { attack: 0.002, decay: 0.62, sustain: 0.04, release: 0.35 },
      }).connect(destination);
      disposables.push(sub);
      return {
        trigger: (time, vel, st) => {
          const freq = Tone.Frequency('B0').toFrequency() * semitoneRatio(st);
          sub.triggerAttackRelease(freq, '4n', time, vel);
        },
        dispose: () => disposables.forEach((n) => n.dispose()),
      };
    }

    case 'industrial_kick': {
      const kick = new Tone.MembraneSynth({
        pitchDecay: 0.045,
        octaves: 7,
        oscillator: { type: 'sine' },
        envelope: { attack: 0.002, decay: 0.28, sustain: 0.01, release: 0.2 },
      }).connect(destination);
      disposables.push(kick);
      return {
        trigger: (time, vel, st) => {
          const freq = Tone.Frequency('C1').toFrequency() * semitoneRatio(st);
          kick.triggerAttackRelease(freq, '8n', time, vel);
        },
        dispose: () => disposables.forEach((n) => n.dispose()),
      };
    }

    case 'arcade_kick': {
      const kick = new Tone.MembraneSynth({
        pitchDecay: 0.03,
        octaves: 5,
        oscillator: { type: 'triangle' },
        envelope: { attack: 0.002, decay: 0.16, sustain: 0.01, release: 0.14 },
      }).connect(destination);
      disposables.push(kick);
      return {
        trigger: (time, vel, st) => {
          const freq = Tone.Frequency('E1').toFrequency() * semitoneRatio(st);
          kick.triggerAttackRelease(freq, '8n', time, vel);
        },
        dispose: () => disposables.forEach((n) => n.dispose()),
      };
    }

    case 'tight_909_snare': {
      const body = new Tone.MembraneSynth({
        pitchDecay: 0.02,
        octaves: 2.5,
        oscillator: { type: 'triangle' },
        envelope: { attack: 0.001, decay: 0.11, sustain: 0, release: 0.06 },
      }).connect(destination);
      body.volume.value = -4;
      const snapFilter = new Tone.Filter(2600, 'highpass').connect(destination);
      const snap = new Tone.NoiseSynth({
        noise: { type: 'white' },
        envelope: { attack: 0.001, decay: 0.14, sustain: 0, release: 0.06 },
      }).connect(snapFilter);
      disposables.push(body, snapFilter, snap);
      return {
        trigger: (time, vel, st) => {
          const freq = 185 * semitoneRatio(st);
          body.triggerAttackRelease(freq, '16n', time, vel * 0.85);
          snap.triggerAttackRelease('16n', time, vel * 0.8);
        },
        dispose: () => disposables.forEach((n) => n.dispose()),
      };
    }

    case 'industrial_snare': {
      const filter = new Tone.Filter(1800, 'bandpass').connect(destination);
      const snare = new Tone.NoiseSynth({
        noise: { type: 'pink' },
        envelope: { attack: 0.002, decay: 0.2, sustain: 0, release: 0.08 },
      }).connect(filter);
      disposables.push(filter, snare);
      return {
        trigger: (time, vel, st) => {
          filter.frequency.setValueAtTime(Math.max(400, 1800 * semitoneRatio(st)), time);
          snare.triggerAttackRelease('16n', time, vel);
        },
        dispose: () => disposables.forEach((n) => n.dispose()),
      };
    }

    case 'arcade_snare': {
      const filter = new Tone.Filter(2800, 'bandpass').connect(destination);
      const snare = new Tone.NoiseSynth({
        noise: { type: 'white' },
        envelope: { attack: 0.002, decay: 0.11, sustain: 0, release: 0.06 },
      }).connect(filter);
      disposables.push(filter, snare);
      return {
        trigger: (time, vel, st) => {
          filter.frequency.setValueAtTime(Math.max(500, 2800 * semitoneRatio(st)), time);
          snare.triggerAttackRelease('16n', time, vel);
        },
        dispose: () => disposables.forEach((n) => n.dispose()),
      };
    }

    case 'industrial_clap':
    case 'arcade_clap': {
      const isArcade = pieceId === 'arcade_clap';
      const filter = new Tone.Filter(isArcade ? 3200 : 2200, 'bandpass').connect(destination);
      const clap = new Tone.NoiseSynth({
        noise: { type: 'white' },
        envelope: { attack: 0.004, decay: isArcade ? 0.075 : 0.11, sustain: 0, release: 0.05 },
      }).connect(filter);
      disposables.push(filter, clap);
      return {
        trigger: (time, vel, st) => {
          filter.frequency.setValueAtTime(Math.max(600, (isArcade ? 3200 : 2200) * semitoneRatio(st)), time);
          clap.triggerAttackRelease('32n', time, vel * 0.9);
        },
        dispose: () => disposables.forEach((n) => n.dispose()),
      };
    }

    case 'lofi_rim': {
      const rim = new Tone.MembraneSynth({
        pitchDecay: 0.008,
        octaves: 1.5,
        oscillator: { type: 'square' },
        envelope: { attack: 0.001, decay: 0.035, sustain: 0, release: 0.02 },
      }).connect(destination);
      rim.volume.value = -4;
      disposables.push(rim);
      return {
        trigger: (time, vel, st) => {
          const freq = 480 * semitoneRatio(st);
          rim.triggerAttackRelease(freq, '64n', time, vel * 0.85);
        },
        dispose: () => disposables.forEach((n) => n.dispose()),
      };
    }

    case 'industrial_closed_hat':
    case 'arcade_closed_hat':
    case 'shaker_hat': {
      const baseFreq = pieceId === 'shaker_hat' ? 5400 : pieceId === 'arcade_closed_hat' ? 8800 : 7500;
      const filter = new Tone.Filter(baseFreq, pieceId === 'shaker_hat' ? 'bandpass' : 'highpass').connect(destination);
      const hat = new Tone.NoiseSynth({
        noise: { type: pieceId === 'shaker_hat' ? 'pink' : 'white' },
        envelope: {
          attack: pieceId === 'shaker_hat' ? 0.012 : 0.001,
          decay: pieceId === 'shaker_hat' ? 0.065 : pieceId === 'arcade_closed_hat' ? 0.032 : 0.045,
          sustain: 0,
          release: 0.02,
        },
      }).connect(filter);
      disposables.push(filter, hat);
      return {
        trigger: (time, vel, st) => {
          filter.frequency.setValueAtTime(Math.max(1500, baseFreq * semitoneRatio(st)), time);
          hat.triggerAttackRelease('32n', time, vel * 0.65);
        },
        dispose: () => disposables.forEach((n) => n.dispose()),
      };
    }

    case 'industrial_open_hat':
    case 'arcade_open_hat': {
      const baseFreq = pieceId === 'arcade_open_hat' ? 8500 : 7200;
      const filter = new Tone.Filter(baseFreq, 'highpass').connect(destination);
      const hat = new Tone.NoiseSynth({
        noise: { type: 'white' },
        envelope: {
          attack: 0.002,
          decay: pieceId === 'arcade_open_hat' ? 0.16 : 0.24,
          sustain: 0,
          release: 0.1,
        },
      }).connect(filter);
      disposables.push(filter, hat);
      return {
        trigger: (time, vel, st) => {
          filter.frequency.setValueAtTime(Math.max(1500, baseFreq * semitoneRatio(st)), time);
          hat.triggerAttackRelease('8n', time, vel * 0.6);
        },
        dispose: () => disposables.forEach((n) => n.dispose()),
      };
    }

    case 'industrial_perc':
    case 'arcade_perc': {
      const perc = new Tone.MetalSynth({
        envelope: { attack: 0.001, decay: pieceId === 'arcade_perc' ? 0.09 : 0.14, release: 0.06 },
        harmonicity: pieceId === 'arcade_perc' ? 3.2 : 5.1,
        modulationIndex: pieceId === 'arcade_perc' ? 18 : 28,
        resonance: pieceId === 'arcade_perc' ? 2400 : 3200,
        octaves: 1.2,
      }).connect(destination);
      perc.volume.value = -10;
      disposables.push(perc);
      return {
        trigger: (time, vel, st) => {
          const freq = Tone.Frequency('C5').toFrequency() * semitoneRatio(st);
          perc.triggerAttackRelease(freq, '16n', time, vel * 0.72);
        },
        dispose: () => disposables.forEach((n) => n.dispose()),
      };
    }

    case 'tom_low': {
      const tom = new Tone.MembraneSynth({
        pitchDecay: 0.04,
        octaves: 3,
        oscillator: { type: 'sine' },
        envelope: { attack: 0.002, decay: 0.22, sustain: 0.01, release: 0.12 },
      }).connect(destination);
      disposables.push(tom);
      return {
        trigger: (time, vel, st) => {
          const freq = Tone.Frequency('G2').toFrequency() * semitoneRatio(st);
          tom.triggerAttackRelease(freq, '8n', time, vel * 0.9);
        },
        dispose: () => disposables.forEach((n) => n.dispose()),
      };
    }

    case 'cowbell_808': {
      const filter = new Tone.Filter(1050, 'bandpass').connect(destination);
      const bell = new Tone.Synth({
        oscillator: { type: 'square' },
        envelope: { attack: 0.001, decay: 0.16, sustain: 0, release: 0.06 },
      }).connect(filter);
      bell.volume.value = -6;
      disposables.push(filter, bell);
      return {
        trigger: (time, vel, st) => {
          const freq = 560 * semitoneRatio(st);
          bell.triggerAttackRelease(freq, '16n', time, vel * 0.8);
        },
        dispose: () => disposables.forEach((n) => n.dispose()),
      };
    }

    case 'sub_drop_fx': {
      const drop = new Tone.MembraneSynth({
        pitchDecay: 0.45,
        octaves: 6,
        oscillator: { type: 'sine' },
        envelope: { attack: 0.004, decay: 0.9, sustain: 0.02, release: 0.45 },
      }).connect(destination);
      drop.volume.value = -2;
      disposables.push(drop);
      return {
        trigger: (time, vel, st) => {
          const freq = Tone.Frequency('C1').toFrequency() * semitoneRatio(st);
          drop.triggerAttackRelease(freq, '2n', time, vel * 0.9);
        },
        dispose: () => disposables.forEach((n) => n.dispose()),
      };
    }

    case 'industrial_crash':
    case 'arcade_crash':
    default: {
      const baseFreq = pieceId === 'arcade_crash' ? 6200 : 5200;
      const filter = new Tone.Filter(baseFreq, 'highpass').connect(destination);
      const crash = new Tone.NoiseSynth({
        noise: { type: 'white' },
        envelope: {
          attack: 0.005,
          decay: pieceId === 'arcade_crash' ? 0.38 : 0.65,
          sustain: 0,
          release: 0.3,
        },
      }).connect(filter);
      crash.volume.value = -8;
      disposables.push(filter, crash);
      return {
        trigger: (time, vel, st) => {
          filter.frequency.setValueAtTime(Math.max(1500, baseFreq * semitoneRatio(st)), time);
          crash.triggerAttackRelease('4n', time, vel * 0.58);
        },
        dispose: () => disposables.forEach((n) => n.dispose()),
      };
    }
  }
}

/** Creates a hybrid SynthVoiceWrapper for a user-built Custom Drum Kit. */
export function createCustomDrumKitVoice(
  presetId: InstrumentPresetId,
  kit: CustomDrumKitDefinition,
  destination: Tone.ToneAudioNode,
): SynthVoiceWrapper {
  const output = new Tone.Volume(0).connect(destination);
  const preReverb = new Tone.Gain(1).connect(output);
  let hallReverb: Tone.Freeverb | null = null;
  let reverbConnected = false;

  const builtinEngines = new Map<BuiltinDrumPieceId, BuiltinPieceEngine>();
  const customSamplers = new Map<string, Tone.Sampler>();

  // Pre-initialize only the engines & samplers actually referenced by the kit's 7 pads
  for (const lane of DRUM_LANES) {
    const pad = kit.pads[lane.midi];
    if (!pad) continue;

    if (pad.sourceType === 'custom_sample' && pad.customInstrumentId) {
      const entry = getCustomInstrumentById(pad.customInstrumentId);
      if (entry && !customSamplers.has(entry.id)) {
        const sampler = new Tone.Sampler({
          urls: entry.sampleUrls,
          attack: 0.002,
          release: entry.releaseSec,
        }).connect(preReverb);
        customSamplers.set(entry.id, sampler);
      } else if (!entry && !builtinEngines.has(pad.builtinPieceId)) {
        // Graceful fallback if a session-only SoundFont isn't loaded after refresh
        builtinEngines.set(pad.builtinPieceId, createBuiltinPieceEngine(pad.builtinPieceId, preReverb));
      }
    } else if (!builtinEngines.has(pad.builtinPieceId)) {
      builtinEngines.set(pad.builtinPieceId, createBuiltinPieceEngine(pad.builtinPieceId, preReverb));
    }
  }

  const triggerHit = (midi: number, time?: number, velocity = 0.85) => {
    const t = time ?? Tone.now();
    const laneMidi = mapMidiToDrumLane(midi);
    const pad = kit.pads[laneMidi];
    if (!pad) return;

    const scaledVel = Math.max(0.05, Math.min(1, velocity * (pad.gain ?? 1)));
    const pitchSt = pad.pitchSemitones ?? 0;

    if (pad.sourceType === 'custom_sample' && pad.customInstrumentId) {
      const sampler = customSamplers.get(pad.customInstrumentId);
      if (sampler) {
        if (!sampler.loaded) return;
        const baseMidi = pad.sourceMidi ?? laneMidi;
        const targetMidi = Math.max(12, Math.min(115, baseMidi + pitchSt));
        sampler.triggerAttackRelease(midiToNoteName(targetMidi), '4n', t, scaledVel);
        return;
      }
    }

    const engine = builtinEngines.get(pad.builtinPieceId);
    engine?.trigger(t, scaledVel, pitchSt);
  };

  return {
    presetId,
    isDrum: true,
    output,
    triggerAttackRelease: (midi, _dur, time, velocity) => triggerHit(midi, time, velocity),
    triggerAttack: (midi, time, velocity) => triggerHit(midi, time, velocity),
    triggerRelease: () => {},
    setTone: (tone?: StemToneSettings) => {
      const wet = Math.max(0, Math.min(0.85, tone?.reverbWet ?? 0));
      if (wet > 0.005) {
        if (!hallReverb) {
          hallReverb = new Tone.Freeverb({ roomSize: 0.84, dampening: 2400, wet });
        } else {
          hallReverb.wet.value = wet;
        }
        if (!reverbConnected) {
          preReverb.disconnect();
          preReverb.connect(hallReverb);
          hallReverb.connect(output);
          reverbConnected = true;
        }
      } else if (reverbConnected) {
        preReverb.disconnect();
        hallReverb?.disconnect();
        preReverb.connect(output);
        reverbConnected = false;
      }
    },
    releaseAll: () => {
      customSamplers.forEach((s) => {
        try {
          s.releaseAll();
        } catch {
          // Ignore
        }
      });
    },
    dispose: () => {
      builtinEngines.forEach((e) => e.dispose());
      customSamplers.forEach((s) => s.dispose());
      hallReverb?.dispose();
      preReverb.dispose();
      output.dispose();
    },
  };
}

/** Auditions a single drum pad configuration immediately (used inside the Kit Builder modal). */
export async function previewDrumPadConfig(
  laneMidi: number,
  pad: DrumPadSlotConfig,
): Promise<void> {
  await Tone.start();
  const tempKit: CustomDrumKitDefinition = {
    id: 'custom:kit_preview',
    name: 'Preview',
    pads: { [laneMidi]: pad },
  };
  const voice = createCustomDrumKitVoice('custom:kit_preview', tempKit, Tone.getDestination());
  if (pad.sourceType === 'custom_sample' && pad.customInstrumentId) {
    await Tone.loaded();
  }
  voice.triggerAttackRelease(laneMidi, 0.35, Tone.now() + 0.01, 0.9);
  window.setTimeout(() => {
    try {
      voice.dispose();
    } catch {
      // Ignore
    }
  }, 1400);
}

/** Auditions a quick 1-bar groove using the current Kit Builder pads. */
export async function previewDrumKitGroove(
  pads: Record<number, DrumPadSlotConfig>,
  bpm = 120,
): Promise<void> {
  await Tone.start();
  const tempKit: CustomDrumKitDefinition = {
    id: 'custom:kit_preview_beat',
    name: 'Preview Beat',
    pads,
  };
  const voice = createCustomDrumKitVoice('custom:kit_preview_beat', tempKit, Tone.getDestination());
  const hasSamples = Object.values(pads).some(
    (p) => p.sourceType === 'custom_sample' && Boolean(p.customInstrumentId),
  );
  if (hasSamples) {
    await Tone.loaded();
  }

  const beatSec = 60 / Math.max(60, Math.min(200, bpm));
  const now = Tone.now() + 0.03;
  const pattern: Array<{ beat: number; midi: number; vel: number }> = [
    { beat: 0, midi: 36, vel: 0.95 },
    { beat: 0, midi: 42, vel: 0.7 },
    { beat: 0.5, midi: 42, vel: 0.55 },
    { beat: 1, midi: 38, vel: 0.92 },
    { beat: 1, midi: 39, vel: 0.75 },
    { beat: 1, midi: 42, vel: 0.65 },
    { beat: 1.5, midi: 46, vel: 0.7 },
    { beat: 2, midi: 36, vel: 0.95 },
    { beat: 2, midi: 42, vel: 0.7 },
    { beat: 2.5, midi: 45, vel: 0.75 },
    { beat: 3, midi: 38, vel: 0.92 },
    { beat: 3, midi: 42, vel: 0.65 },
    { beat: 3.5, midi: 46, vel: 0.75 },
    { beat: 3.75, midi: 36, vel: 0.8 },
  ];

  for (const hit of pattern) {
    voice.triggerAttackRelease(hit.midi, 0.25, now + hit.beat * beatSec, hit.vel);
  }

  window.setTimeout(() => {
    try {
      voice.dispose();
    } catch {
      // Ignore
    }
  }, Math.ceil(beatSec * 4.5 * 1000) + 800);
}
