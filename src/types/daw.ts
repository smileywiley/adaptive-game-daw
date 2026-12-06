export type PitchClass = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11;

export type ScaleId =
  | 'major'
  | 'natural_minor'
  | 'dorian'
  | 'phrygian'
  | 'phrygian_dominant'
  | 'mixolydian'
  | 'locrian'
  | 'harmonic_minor';

export type TimeSignature = '4/4' | '3/4' | '5/4';

export type ChordQuality = 'maj' | 'min' | 'dim' | 'aug' | 'dom7' | 'min7' | 'maj7' | 'sus2' | 'sus4' | 'power';

export type TensionLevel = 'low' | 'medium' | 'high';
export type GrooveStyle = 'balanced' | 'calm' | 'bouncy' | 'boss';

export type NoteRole = 'root' | 'third' | 'fifth' | 'seventh' | 'scale' | 'outside';

export type CoreStemId =
  | '01_Ambient_Pad'
  | '02_Rhythm_Pulse'
  | '03_Bass'
  | '04_Percussion'
  | '05_Lead_Melody';

/** Built-in 5-stem ID or user-added custom stem ID (`custom_stem:...`). */
export type StemId = CoreStemId | `custom_stem:${string}`;

export type StemRole = 'pad' | 'pulse' | 'bass' | 'drums' | 'lead' | 'voices';

export type BuiltInInstrumentPresetId =
  // Dark Analog & Cyberpunk Synth Bank
  | 'carpenter_pulse_bass'
  | 'dystopian_brass_lead'
  | 'cyberpunk_reese_bass'
  | 'neon_arp_pluck'
  | 'dark_analog_pad'
  | 'industrial_drum_kit'
  // Retro / 16-Bit Chiptune & FM Bank
  | 'retro_chiptune_lead'
  | 'retro_fm_bass'
  | 'retro_rpg_strings'
  | 'retro_harp_pluck'
  | 'retro_arcade_drums'
  // Acoustic / Plucked Bank (great for location swaps like Guitar / Banjo / Ukulele)
  | 'acoustic_guitar'
  | 'banjo_pluck'
  | 'ukulele_pluck';

/** Built-in preset ID or dynamically imported custom instrument ID (`custom:...`). */
export type InstrumentPresetId = BuiltInInstrumentPresetId | `custom:${string}`;

export type DrawingTool = 'pen' | 'arp' | 'select' | 'erase';

export type ArpPattern = 'up' | 'down' | 'up_down' | 'converge' | 'random';
export type ArpFeel = 'steady' | 'bouncy' | 'legato' | 'ratchet';

export interface ArpSettings {
  pattern: ArpPattern;
  octaves: 1 | 2 | 3;
  feel: ArpFeel;
}

export type QuantizeGrid = 1 | 0.5 | 0.25; // Quarter, Eighth, Sixteenth (in beats)
export type NoteRepeatRate = 1 | 0.5 | 0.25 | 0.125; // Quarter, 8th, 16th, 32nd (in beats)

export interface ChordEvent {
  bar: number; // 0-indexed bar number
  root: PitchClass;
  quality: ChordQuality;
  romanNumeral: string;
  tensionLevel: TensionLevel;
  vibeLabel: string; // Beginner-friendly plain-English meaning, e.g. "Home / Stable"
}

export interface MidiNote {
  id: string;
  midi: number; // 0..127 (for percussion, maps to DRUM_LANES midi key)
  startBeat: number; // In quarter-note beats from start of section
  durationBeats: number; // In quarter-note beats
  velocity: number; // 0..1
}

export interface StemToneSettings {
  /** Optional fade-in (attack) override in seconds (undefined = instrument default). */
  attackSec?: number;
  /** Optional fade-out tail (release) override in seconds (undefined = instrument default). */
  releaseSec?: number;
  /** Optional concert-hall reverb wet mix (0..0.85, default 0). */
  reverbWet?: number;
}

export interface StemTrack {
  id: StemId;
  name: string;
  shortLabel: string;
  color: string; // Tailwind/hex accent
  instrumentId: InstrumentPresetId;
  volumeDb: number; // -48..+6
  muted: boolean;
  solo: boolean;
  /** Vertical intensity range (0..1) used in Phase 2 adaptive layering */
  intensityMin: number;
  intensityMax: number;
  isDrum: boolean;
  /** Musical role used for Auto-Fill, Theory Coach & SoundFont matching on custom stems */
  role?: StemRole;
  /** Optional per-stem smoothness / tone shaping (Attack, Release, Reverb). */
  tone?: StemToneSettings;
  notes: MidiNote[];
}

export type TransitionQuantization = 'next_beat' | 'next_bar' | 'phrase_4' | 'end_of_loop';

export type SectionRole = 'intro' | 'loop' | 'outro' | 'stinger';

export interface SongSection {
  id: string;
  name: string;
  role?: SectionRole; // defaults to 'loop'
  bars: number; // 2 (intro/outro/stinger), 4, 8, or 16
  root: PitchClass;
  scaleId: ScaleId;
  transitionQuantization?: TransitionQuantization; // defaults to 'next_bar'
  useTransitionFill?: boolean; // optional 1-bar fill bridge before switching
  keepBeatPosition?: boolean; // Banjo-Kazooie style phase-locked location swap
  /** Auto-flow target after this section finishes: another section ID, '__stop__', or null/undefined to loop self */
  nextSectionId?: string | null;
  /** Groove swing amount (0 = straight, up to 0.6 = heavy MPC/jazz swing on off-beats) */
  swing?: number;
  chords: ChordEvent[];
  stems: Record<string, StemTrack>;
}

export interface SimulationEvent {
  timeSec: number;
  type: 'state' | 'intensity' | 'stinger';
  value: string | number;
}

export interface SimulationScenario {
  id: string;
  name: string;
  description: string;
  durationSec: number;
  events: SimulationEvent[];
}

export interface DawProject {
  id: string;
  name: string;
  presetId: string | null;
  bpm: number;
  timeSignature: TimeSignature;
  activeSectionId: string;
  sections: SongSection[];
  /** Ordered arrangement of section IDs (supports repeating any state multiple times). */
  songSequence?: string[];
  /** Whether Song Sequence playback loops back to Step 1 after the last step. */
  loopSequence?: boolean;
}

export interface DrumLane {
  midi: number;
  name: string;
  shortName: string;
  color: string;
  hint: string;
}

export const DRUM_LANES: DrumLane[] = [
  { midi: 49, name: 'Crash / FX', shortName: 'FX', color: '#a855f7', hint: 'Bar 1 impact or transition swell' },
  { midi: 46, name: 'Open Hat', shortName: 'OH', color: '#06b6d4', hint: 'Off-beat lift before snare' },
  { midi: 42, name: 'Closed Hat', shortName: 'CH', color: '#22d3ee', hint: 'Steady 8th or 16th groove' },
  { midi: 45, name: 'Industrial Perc', shortName: 'PRC', color: '#f97316', hint: 'Syncopated metallic accent' },
  { midi: 39, name: 'Clap / Rim', shortName: 'CLP', color: '#ec4899', hint: 'Layer with snare or off-beats' },
  { midi: 38, name: 'Gated Snare', shortName: 'SNR', color: '#f59e0b', hint: 'Backbeat (beats 2 & 4)' },
  { midi: 36, name: 'Analog Kick', shortName: 'KCK', color: '#ef4444', hint: 'Anchor beat 1 & driving pulse' },
];

export const STEM_ORDER: CoreStemId[] = [
  '01_Ambient_Pad',
  '02_Rhythm_Pulse',
  '03_Bass',
  '04_Percussion',
  '05_Lead_Melody',
];

export function isCustomStemId(stemId: StemId): boolean {
  return stemId.startsWith('custom_stem:');
}

export function getStemRole(stem: Pick<StemTrack, 'id' | 'isDrum' | 'role'>): StemRole {
  if (stem.role) return stem.role;
  if (stem.isDrum || stem.id === '04_Percussion') return 'drums';
  if (stem.id === '01_Ambient_Pad') return 'pad';
  if (stem.id === '02_Rhythm_Pulse') return 'pulse';
  if (stem.id === '03_Bass') return 'bass';
  return 'lead';
}

/** Returns all stem IDs present in a section: core 5 in canonical order + any custom stems. */
export function getSectionStemIds(section: SongSection): StemId[] {
  const core = STEM_ORDER.filter((id) => Boolean(section.stems[id]));
  const extras = (Object.keys(section.stems) as StemId[]).filter(
    (id) => !STEM_ORDER.includes(id as CoreStemId),
  );
  return [...core, ...extras];
}
