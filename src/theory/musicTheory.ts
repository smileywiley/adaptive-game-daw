import {
  ArpPattern,
  ArpSettings,
  ChordEvent,
  ChordQuality,
  CoreStemId,
  getSectionStemIds,
  getStemRole,
  GrooveStyle,
  MidiNote,
  NoteRole,
  PitchClass,
  QuantizeGrid,
  ScaleId,
  SongSection,
  StemId,
  StemRole,
  StemTrack,
  TensionLevel,
  TimeSignature,
} from '../types/daw';

export const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'] as const;

export interface ScaleDefinition {
  id: ScaleId;
  name: string;
  vibe: string;
  description: string;
  intervals: number[]; // Semitones from root (length 7)
}

export const SCALES: Record<ScaleId, ScaleDefinition> = {
  major: {
    id: 'major',
    name: 'Major (Ionian)',
    vibe: 'Bright & Heroic',
    description: 'Classic uplifting RPG town, overworld, and victory feel.',
    intervals: [0, 2, 4, 5, 7, 9, 11],
  },
  natural_minor: {
    id: 'natural_minor',
    name: 'Natural Minor',
    vibe: 'Serious & Dramatic',
    description: 'Emotional, tense, and cinematic — the backbone of action and sci-fi scores.',
    intervals: [0, 2, 3, 5, 7, 8, 10],
  },
  dorian: {
    id: 'dorian',
    name: 'Dorian',
    vibe: 'Moody & Cool',
    description: 'Minor with a stylish raised 6th — signature sound of synthwave & neon exploration.',
    intervals: [0, 2, 3, 5, 7, 9, 10],
  },
  phrygian: {
    id: 'phrygian',
    name: 'Phrygian',
    vibe: 'Dark & Menacing',
    description: 'Half-step drop right above root (b2) creates instant Carpenter dystopian tension.',
    intervals: [0, 1, 3, 5, 7, 8, 10],
  },
  phrygian_dominant: {
    id: 'phrygian_dominant',
    name: 'Phrygian Dominant',
    vibe: 'Aggressive & Exotic',
    description: 'Gritty half-step tension with a sharp major 3rd — built for cyberpunk combat.',
    intervals: [0, 1, 4, 5, 7, 8, 10],
  },
  mixolydian: {
    id: 'mixolydian',
    name: 'Mixolydian',
    vibe: 'Adventurous & Bold',
    description: 'Major with a gritty flat-7th — great for retro adventure and open-world travel.',
    intervals: [0, 2, 4, 5, 7, 9, 10],
  },
  locrian: {
    id: 'locrian',
    name: 'Locrian',
    vibe: 'Unsettled & Stealthy',
    description: 'Flat-2nd and flat-5th remove any sense of safety — ideal for stealth & horror.',
    intervals: [0, 1, 3, 5, 6, 8, 10],
  },
  harmonic_minor: {
    id: 'harmonic_minor',
    name: 'Harmonic Minor',
    vibe: 'Dramatic Boss',
    description: 'Minor scale with a razor-sharp raised 7th that pulls intensely back to the root.',
    intervals: [0, 2, 3, 5, 7, 8, 11],
  },
};

export const CHORD_INTERVALS: Record<ChordQuality, number[]> = {
  maj: [0, 4, 7],
  min: [0, 3, 7],
  dim: [0, 3, 6],
  aug: [0, 4, 8],
  dom7: [0, 4, 7, 10],
  min7: [0, 3, 7, 10],
  maj7: [0, 4, 7, 11],
  sus2: [0, 2, 7],
  sus4: [0, 5, 7],
  power: [0, 7],
};

export const CHORD_SUFFIX: Record<ChordQuality, string> = {
  maj: '',
  min: 'm',
  dim: 'dim',
  aug: 'aug',
  dom7: '7',
  min7: 'm7',
  maj7: 'maj7',
  sus2: 'sus2',
  sus4: 'sus4',
  power: '5',
};

export function mod12(n: number): PitchClass {
  return (((n % 12) + 12) % 12) as PitchClass;
}

export function pitchClassName(pc: PitchClass): string {
  return NOTE_NAMES[mod12(pc)];
}

export function midiToNoteName(midi: number): string {
  const pc = mod12(midi);
  const octave = Math.floor(midi / 12) - 1;
  return `${NOTE_NAMES[pc]}${octave}`;
}

export function noteNameToMidi(name: string): number {
  const match = /^([A-G]#?)(-?\d)$/.exec(name.trim());
  if (!match) return 60;
  const pc = NOTE_NAMES.indexOf(match[1] as (typeof NOTE_NAMES)[number]);
  const octave = parseInt(match[2], 10);
  return (octave + 1) * 12 + (pc >= 0 ? pc : 0);
}

const DIATONIC_LETTERS = ['C', 'D', 'E', 'F', 'G', 'A', 'B'] as const;
const DIATONIC_NATURAL_PCS = [0, 2, 4, 5, 7, 9, 11] as const;
const FLAT_NOTE_NAMES = ['C', 'D♭', 'D', 'E♭', 'E', 'F', 'G♭', 'G', 'A♭', 'A', 'B♭', 'B'] as const;
const SHARP_NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'] as const;

// Candidate root letter indices for each pitch class (natural notes have 1; black keys have [flatLetter, sharpLetter])
const ROOT_LETTER_CANDIDATES: Record<PitchClass, number[]> = {
  0: [0], // C
  1: [1, 0], // D♭, C#
  2: [1], // D
  3: [2, 1], // E♭, D#
  4: [2], // E
  5: [3], // F
  6: [4, 3], // G♭, F#
  7: [4], // G
  8: [5, 4], // A♭, G#
  9: [5], // A
  10: [6, 5], // B♭, A#
  11: [6], // B
};

function signedSemitoneDiff(targetPc: number, naturalPc: number): number {
  let diff = (((targetPc - naturalPc) % 12) + 12) % 12;
  if (diff > 6) diff -= 12;
  return diff;
}

function spellLetterWithDiff(letter: string, diff: number): string {
  if (diff === 0) return letter;
  if (diff === 1) return `${letter}#`;
  if (diff === -1) return `${letter}♭`;
  if (diff === 2) return `${letter}𝄪`;
  if (diff === -2) return `${letter}𝄫`;
  return letter;
}

const scaleSpellingCache = new Map<string, string[]>();

/**
 * Computes proper diatonic note names (using ♭ or # so each of the 7 letters A–G
 * appears once in the scale without adjacent repeated letters like A and A#).
 * Returns a 12-element array indexed by pitch class (0..11).
 */
export function getScalePitchClassNames(keyRoot: PitchClass, scaleId: ScaleId): string[] {
  const root = mod12(keyRoot);
  const cacheKey = `${root}:${scaleId}`;
  const cached = scaleSpellingCache.get(cacheKey);
  if (cached) return cached;

  const intervals = SCALES[scaleId].intervals;
  const candidates = ROOT_LETTER_CANDIDATES[root];

  let bestSpellings: Array<{ pc: number; label: string; diff: number }> | null = null;
  let bestScore = Infinity;

  for (const rootLetterIdx of candidates) {
    const spellings: Array<{ pc: number; label: string; diff: number }> = [];
    let doubleCount = 0;
    let whiteKeyAccidentalCount = 0;
    let totalAccidentals = 0;

    for (let deg = 0; deg < intervals.length; deg++) {
      const pc = mod12(root + intervals[deg]);
      const letterIdx = (rootLetterIdx + deg) % 7;
      const naturalPc = DIATONIC_NATURAL_PCS[letterIdx];
      const diff = signedSemitoneDiff(pc, naturalPc);
      if (Math.abs(diff) >= 2) doubleCount++;
      if (diff !== 0) {
        totalAccidentals++;
        // Penalize E#, F♭, B#, C♭ when an equivalent spelling avoids them
        if ((letterIdx === 2 && diff === 1) || (letterIdx === 3 && diff === -1) ||
            (letterIdx === 6 && diff === 1) || (letterIdx === 0 && diff === -1)) {
          whiteKeyAccidentalCount++;
        }
      }
      spellings.push({
        pc,
        label: spellLetterWithDiff(DIATONIC_LETTERS[letterIdx], diff),
        diff,
      });
    }

    const score = doubleCount * 100 + whiteKeyAccidentalCount * 12 + totalAccidentals;
    if (score < bestScore) {
      bestScore = score;
      bestSpellings = spellings;
    }
  }

  // Decide whether non-scale chromatic notes should default to flats or sharps
  let flatCount = 0;
  let sharpCount = 0;
  if (bestSpellings) {
    for (const s of bestSpellings) {
      if (s.diff < 0) flatCount++;
      else if (s.diff > 0) sharpCount++;
    }
  }
  const preferFlats = flatCount > sharpCount;
  const result: string[] = Array.from(preferFlats ? FLAT_NOTE_NAMES : SHARP_NOTE_NAMES);

  if (bestSpellings) {
    for (const s of bestSpellings) {
      result[s.pc] = s.label;
    }
  }

  scaleSpellingCache.set(cacheKey, result);
  return result;
}

/** Returns the properly spelled pitch class name (e.g. "B♭" in F Major, "F#" in E Minor). */
export function formatPitchClassForScale(
  pc: PitchClass,
  keyRoot: PitchClass,
  scaleId: ScaleId,
): string {
  return getScalePitchClassNames(keyRoot, scaleId)[mod12(pc)];
}

/** Formats a MIDI note with proper diatonic flats/sharps for UI display (never use for Tone.js). */
export function formatMidiForScale(
  midi: number,
  keyRoot: PitchClass,
  scaleId: ScaleId,
): string {
  const pc = mod12(midi);
  const name = getScalePitchClassNames(keyRoot, scaleId)[pc];
  let octave = Math.floor(midi / 12) - 1;
  // Adjust octave if spelled enharmonically across the C/B boundary (C♭ or B#)
  if (pc === 11 && name.startsWith('C')) octave += 1;
  else if (pc === 0 && name.startsWith('B')) octave -= 1;
  return `${name}${octave}`;
}

export function getBeatsPerBar(timeSignature: TimeSignature): number {
  switch (timeSignature) {
    case '3/4':
      return 3;
    case '5/4':
      return 5;
    case '4/4':
    default:
      return 4;
  }
}

/**
 * Delays off-beat 8ths and 16ths slightly for a groovy swing feel (0 = straight, 0.6 = heavy swing).
 */
export function applySwingToBeat(beat: number, swing = 0): number {
  const s = Math.max(0, Math.min(0.6, swing));
  if (s <= 0.001) return beat;
  const frac = ((beat % 1) + 1) % 1;
  // Off-beat 8th (near 0.5)
  if (Math.abs(frac - 0.5) < 0.04) {
    return beat + s * 0.34;
  }
  // Off-beat 16ths (near 0.25 or 0.75)
  if (Math.abs(frac - 0.25) < 0.04 || Math.abs(frac - 0.75) < 0.04) {
    return beat + s * 0.17;
  }
  return beat;
}

export function getScalePitchClasses(root: PitchClass, scaleId: ScaleId): PitchClass[] {
  return SCALES[scaleId].intervals.map((interval) => mod12(root + interval));
}

export function isPitchInScale(midi: number, root: PitchClass, scaleId: ScaleId): boolean {
  const pc = mod12(midi);
  return getScalePitchClasses(root, scaleId).includes(pc);
}

/** Snaps any MIDI pitch to the nearest note belonging to the active scale. */
export function snapMidiToScale(midi: number, root: PitchClass, scaleId: ScaleId): number {
  if (isPitchInScale(midi, root, scaleId)) return midi;
  for (let offset = 1; offset <= 6; offset++) {
    const down = midi - offset;
    const up = midi + offset;
    if (down >= 0 && isPitchInScale(down, root, scaleId)) return down;
    if (up <= 127 && isPitchInScale(up, root, scaleId)) return up;
  }
  return midi;
}

/** Returns all MIDI notes in [minMidi, maxMidi] that belong to the active scale (ascending). */
export function getScaleMidiNotes(
  root: PitchClass,
  scaleId: ScaleId,
  minMidi = 36,
  maxMidi = 84,
): number[] {
  const result: number[] = [];
  for (let m = minMidi; m <= maxMidi; m++) {
    if (isPitchInScale(m, root, scaleId)) {
      result.push(m);
    }
  }
  return result;
}

function findClosestScaleIndex(scaleMidis: number[], midi: number): number {
  let bestIdx = 0;
  let bestDist = Infinity;
  for (let i = 0; i < scaleMidis.length; i++) {
    const dist = Math.abs(scaleMidis[i] - midi);
    if (dist < bestDist) {
      bestDist = dist;
      bestIdx = i;
    }
  }
  return bestIdx;
}

/** Shifts a MIDI note by `deltaSteps` scale steps within [minMidi, maxMidi]. */
export function shiftMidiByScaleSteps(
  midi: number,
  root: PitchClass,
  scaleId: ScaleId,
  deltaSteps: number,
  minMidi = 36,
  maxMidi = 84,
): number {
  if (deltaSteps === 0) return Math.max(minMidi, Math.min(maxMidi, midi));
  const scaleMidis = getScaleMidiNotes(root, scaleId, minMidi, maxMidi);
  if (scaleMidis.length === 0) return Math.max(minMidi, Math.min(maxMidi, midi + deltaSteps));
  const idx = findClosestScaleIndex(scaleMidis, snapMidiToScale(midi, root, scaleId));
  const nextIdx = Math.max(0, Math.min(scaleMidis.length - 1, idx + deltaSteps));
  return scaleMidis[nextIdx];
}

/** Computes the signed scale-step distance between two MIDI notes. */
export function getScaleStepDelta(
  fromMidi: number,
  toMidi: number,
  root: PitchClass,
  scaleId: ScaleId,
  minMidi = 36,
  maxMidi = 84,
): number {
  const scaleMidis = getScaleMidiNotes(root, scaleId, minMidi, maxMidi);
  if (scaleMidis.length === 0) return toMidi - fromMidi;
  const fromIdx = findClosestScaleIndex(scaleMidis, snapMidiToScale(fromMidi, root, scaleId));
  const toIdx = findClosestScaleIndex(scaleMidis, snapMidiToScale(toMidi, root, scaleId));
  return toIdx - fromIdx;
}

/**
 * Maps a scale degree index (0..N, can be negative) starting at a base octave
 * to an exact MIDI pitch in the active scale.
 */
export function scaleDegreeToMidi(
  degreeIndex: number,
  root: PitchClass,
  scaleId: ScaleId,
  baseOctave = 4,
): number {
  const intervals = SCALES[scaleId].intervals;
  const len = intervals.length;
  const octaveOffset = Math.floor(degreeIndex / len);
  const degreeInOctave = ((degreeIndex % len) + len) % len;
  const baseMidi = (baseOctave + 1) * 12 + root;
  const midi = baseMidi + octaveOffset * 12 + intervals[degreeInOctave];
  return Math.max(0, Math.min(127, midi));
}

const WHITE_KEY_PITCH_CLASSES = [0, 2, 4, 5, 7, 9, 11];

/**
 * Scale-Lock mapping for Mini USB MIDI keyboards:
 * White keys (C, D, E, F, G, A, B) map sequentially to degrees 1..7 of the active scale
 * starting from C3 (MIDI 48) as the anchor octave. Black keys snap cleanly to the nearest scale degree.
 */
export function mapMidiKeyWithScaleLock(
  incomingMidi: number,
  root: PitchClass,
  scaleId: ScaleId,
  anchorOctave = 3,
): number {
  const octave = Math.floor(incomingMidi / 12) - 1;
  const pc = mod12(incomingMidi);
  const whiteIdx = WHITE_KEY_PITCH_CLASSES.indexOf(pc);

  if (whiteIdx !== -1) {
    const degreeOffset = (octave - anchorOctave) * 7 + whiteIdx;
    return scaleDegreeToMidi(degreeOffset, root, scaleId, anchorOctave);
  }
  // If user presses a black key in Scale-Lock mode, snap to the nearest in-scale note
  return snapMidiToScale(incomingMidi, root, scaleId);
}

/** Returns the pitch classes belonging to a chord. */
export function getChordPitchClasses(chord: Pick<ChordEvent, 'root' | 'quality'>): PitchClass[] {
  return CHORD_INTERVALS[chord.quality].map((interval) => mod12(chord.root + interval));
}

/** Returns MIDI notes for voicing a chord around a given base octave (e.g. 3 or 4). */
export function getChordMidiVoicing(
  chord: Pick<ChordEvent, 'root' | 'quality'>,
  baseOctave = 3,
): number[] {
  const base = (baseOctave + 1) * 12 + chord.root;
  return CHORD_INTERVALS[chord.quality].map((interval) => Math.max(24, Math.min(108, base + interval)));
}

/** Human-readable chord symbol like "Am", "B♭", "F#dim", "G7". */
export function formatChordName(
  chord: Pick<ChordEvent, 'root' | 'quality'>,
  keyRoot?: PitchClass,
  scaleId?: ScaleId,
): string {
  const rootLabel =
    keyRoot !== undefined && scaleId !== undefined
      ? formatPitchClassForScale(chord.root, keyRoot, scaleId)
      : pitchClassName(chord.root);
  return `${rootLabel}${CHORD_SUFFIX[chord.quality]}`;
}

/** Classifies a MIDI pitch relative to the active bar's chord & scale for piano roll highlighting. */
export function getNoteRole(
  midi: number,
  root: PitchClass,
  scaleId: ScaleId,
  chord?: ChordEvent,
): NoteRole {
  const pc = mod12(midi);
  if (chord) {
    const chordPcs = getChordPitchClasses(chord);
    if (pc === chordPcs[0]) return 'root';
    if (chordPcs.length > 1 && pc === chordPcs[1]) return 'third';
    if (chordPcs.length > 2 && pc === chordPcs[2]) return 'fifth';
    if (chordPcs.length > 3 && pc === chordPcs[3]) return 'seventh';
  }
  if (isPitchInScale(midi, root, scaleId)) return 'scale';
  return 'outside';
}

export interface ChordOption {
  root: PitchClass;
  quality: ChordQuality;
  romanNumeral: string;
  tensionLevel: TensionLevel;
  vibeLabel: string;
  isBorrowed?: boolean;
}

const DEGREE_ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'];

function getDegreePrefix(semitoneFromRoot: number, degreeIdx: number): string {
  const majorReference = [0, 2, 4, 5, 7, 9, 11];
  const diff = semitoneFromRoot - majorReference[degreeIdx];
  if (diff === -1) return 'b';
  if (diff === 1) return '#';
  return '';
}

function inferBeginnerVibe(
  degreeIdx: number,
  quality: ChordQuality,
  semitone: number,
): { tension: TensionLevel; vibe: string } {
  if (degreeIdx === 0) {
    if (quality === 'dim') return { tension: 'high', vibe: 'Unstable Home' };
    return { tension: 'low', vibe: 'Home / Grounded' };
  }
  if (semitone === 1) return { tension: 'high', vibe: 'Dark Tension' };
  if (degreeIdx === 4) return { tension: 'high', vibe: 'Pulls Back Home' };
  if (degreeIdx === 3) return { tension: 'medium', vibe: 'Heavy / Moving' };
  if (degreeIdx === 5) return { tension: 'low', vibe: 'Emotional Lift' };
  if (degreeIdx === 6) return { tension: 'medium', vibe: 'Driving / Anthemic' };
  if (degreeIdx === 2) return { tension: 'low', vibe: 'Open / Storytelling' };
  return { tension: 'medium', vibe: 'Bridge / Color' };
}

/**
 * Generates the 7 diatonic chords for any scale plus 2 useful borrowed/color chords
 * (like bII Dark Tension or V7 Turnaround) with beginner-friendly plain-English labels.
 */
export function getScaleChordOptions(root: PitchClass, scaleId: ScaleId): ChordOption[] {
  const intervals = SCALES[scaleId].intervals;
  const options: ChordOption[] = intervals.map((semitone, deg) => {
    const thirdInterval = (intervals[(deg + 2) % 7] - semitone + 12) % 12;
    const fifthInterval = (intervals[(deg + 4) % 7] - semitone + 12) % 12;

    let quality: ChordQuality = 'maj';
    if (thirdInterval === 3 && fifthInterval === 7) quality = 'min';
    else if (thirdInterval === 3 && fifthInterval === 6) quality = 'dim';
    else if (thirdInterval === 4 && fifthInterval === 8) quality = 'aug';
    else if (thirdInterval === 4 && fifthInterval === 7) quality = 'maj';
    else quality = 'power';

    const prefix = getDegreePrefix(semitone, deg);
    const baseRoman = DEGREE_ROMAN[deg];
    const roman =
      quality === 'min'
        ? `${prefix}${baseRoman.toLowerCase()}`
        : quality === 'dim'
          ? `${prefix}${baseRoman.toLowerCase()}°`
          : quality === 'aug'
            ? `${prefix}${baseRoman}+`
            : `${prefix}${baseRoman}`;

    const { tension, vibe } = inferBeginnerVibe(deg, quality, semitone);

    return {
      root: mod12(root + semitone),
      quality,
      romanNumeral: roman,
      tensionLevel: tension,
      vibeLabel: vibe,
    };
  });

  // Add useful borrowed turnaround / tension chords if not already present
  const hasV7 = options.some((c) => c.root === mod12(root + 7) && c.quality === 'dom7');
  if (!hasV7) {
    options.push({
      root: mod12(root + 7),
      quality: 'dom7',
      romanNumeral: 'V7',
      tensionLevel: 'high',
      vibeLabel: 'Strong Turnaround',
      isBorrowed: true,
    });
  }

  const hasFlatII = options.some((c) => c.root === mod12(root + 1));
  if (!hasFlatII) {
    options.push({
      root: mod12(root + 1),
      quality: 'maj',
      romanNumeral: 'bII',
      tensionLevel: 'high',
      vibeLabel: 'Sci-Fi Tension',
      isBorrowed: true,
    });
  }

  return options;
}

/**
 * Final-Bar Cadence / Turnaround Helper:
 * Returns 3 curated final-bar chord choices that smoothly wrap a loop back to bar 1.
 */
export function getCadenceSuggestions(root: PitchClass, scaleId: ScaleId): ChordOption[] {
  const diatonic = getScaleChordOptions(root, scaleId);
  const v7: ChordOption = {
    root: mod12(root + 7),
    quality: 'dom7',
    romanNumeral: 'V7',
    tensionLevel: 'high',
    vibeLabel: 'Dramatic Pull to Bar 1',
  };
  const bVII: ChordOption = {
    root: mod12(root + 10),
    quality: 'maj',
    romanNumeral: 'bVII',
    tensionLevel: 'medium',
    vibeLabel: 'Smooth Loop Lift',
  };
  const bII: ChordOption = {
    root: mod12(root + 1),
    quality: 'maj',
    romanNumeral: 'bII',
    tensionLevel: 'high',
    vibeLabel: 'Dark Half-Step Drop',
  };
  const ivOrIV = diatonic[3] ?? bVII;

  if (scaleId === 'major' || scaleId === 'mixolydian') {
    return [v7, ivOrIV, bVII];
  }
  if (scaleId === 'phrygian' || scaleId === 'phrygian_dominant' || scaleId === 'locrian') {
    return [bII, bVII, v7];
  }
  return [v7, bVII, ivOrIV];
}

export interface DetectedChordMatch extends ChordOption {
  matchPct: number; // 0..100 confidence score
  inScale: boolean;
  label: string;
}

export interface BarChordAnalysis {
  bar: number;
  pitchClasses: PitchClass[];
  noteNames: string[];
  matches: DetectedChordMatch[];
}

const MATCHABLE_QUALITIES: ChordQuality[] = [
  'maj',
  'min',
  'maj7',
  'min7',
  'dom7',
  'dim',
  'sus2',
  'sus4',
  'aug',
  'power',
];

function computeRomanForChord(
  chordRoot: PitchClass,
  quality: ChordQuality,
  keyRoot: PitchClass,
  scaleId: ScaleId,
): string {
  const diatonic = getScaleChordOptions(keyRoot, scaleId);
  const exactDiatonic = diatonic.find((d) => d.root === chordRoot);
  if (exactDiatonic) {
    // Preserve degree prefix (e.g. bVI) while adjusting case/suffix for detected quality
    const match = /^(b|#)?([IViv]+)/.exec(exactDiatonic.romanNumeral);
    const prefix = match?.[1] ?? '';
    const letters = (match?.[2] ?? 'I').toUpperCase();
    const isMinorLike = quality === 'min' || quality === 'min7' || quality === 'dim';
    const base = isMinorLike ? letters.toLowerCase() : letters;
    if (quality === 'dim') return `${prefix}${base}°`;
    if (quality === 'aug') return `${prefix}${base}+`;
    if (quality === 'dom7') return `${prefix}${base}7`;
    if (quality === 'min7') return `${prefix}${base}7`;
    if (quality === 'maj7') return `${prefix}${base}maj7`;
    if (quality === 'sus2') return `${prefix}${base}sus2`;
    if (quality === 'sus4') return `${prefix}${base}sus4`;
    if (quality === 'power') return `${prefix}${base}5`;
    return `${prefix}${base}`;
  }

  // Chromatic / borrowed root fallback
  const semitone = mod12(chordRoot - keyRoot);
  const CHROMATIC_DEGREE = ['I', 'bII', 'II', 'bIII', 'III', 'IV', 'bV', 'V', 'bVI', 'VI', 'bVII', 'VII'];
  const raw = CHROMATIC_DEGREE[semitone];
  const isMinorLike = quality === 'min' || quality === 'min7' || quality === 'dim';
  const styled = isMinorLike ? raw.replace(/[IV]+$/, (m) => m.toLowerCase()) : raw;
  return `${styled}${CHORD_SUFFIX[quality] === 'm' ? '' : CHORD_SUFFIX[quality]}`;
}

/**
 * Analyzes all unmuted melodic notes playing inside a given bar across all stems
 * and returns the top matching chords ranked by coverage, completeness, bass anchor, and key fit.
 */
export function detectChordsForBar(
  section: SongSection,
  bar: number,
  beatsPerBar: number,
  maxResults = 4,
): BarChordAnalysis {
  const barStart = bar * beatsPerBar;
  const barEnd = barStart + beatsPerBar;
  const pcWeights = new Map<PitchClass, number>();
  let lowestMidi = Infinity;
  let bassRootPc: PitchClass | null = null;
  let totalWeight = 0;

  for (const stemId of getSectionStemIds(section)) {
    const stem = section.stems[stemId];
    if (!stem || stem.isDrum || stem.muted) continue;
    const role = getStemRole(stem);
    const stemWeight = role === 'bass' ? 1.45 : role === 'pad' || role === 'voices' ? 1.15 : 1.0;

    for (const n of stem.notes) {
      const noteStart = n.startBeat;
      const noteEnd = n.startBeat + n.durationBeats;
      const overlap = Math.min(barEnd, noteEnd) - Math.max(barStart, noteStart);
      if (overlap <= 0.01) continue;

      const pc = mod12(n.midi);
      const w = overlap * stemWeight * Math.max(0.35, n.velocity ?? 0.85);
      pcWeights.set(pc, (pcWeights.get(pc) ?? 0) + w);
      totalWeight += w;

      if (n.midi < lowestMidi) {
        lowestMidi = n.midi;
        bassRootPc = pc;
      }
    }
  }

  if (pcWeights.size === 0 || totalWeight <= 0) {
    return { bar, pitchClasses: [], noteNames: [], matches: [] };
  }

  // Sort active pitch classes by weight descending
  const sortedPcs = Array.from(pcWeights.entries())
    .sort((a, b) => b[1] - a[1])
    .map(([pc]) => pc);

  const scalePcs = new Set(getScalePitchClasses(section.root, section.scaleId));
  const candidates: Array<{ match: DetectedChordMatch; rawScore: number }> = [];

  for (let r = 0; r < 12; r++) {
    const root = r as PitchClass;
    for (const quality of MATCHABLE_QUALITIES) {
      const chordPcs = CHORD_INTERVALS[quality].map((iv) => mod12(root + iv));
      const chordSet = new Set(chordPcs);

      // Must contain the chord's root in the played notes (unless it's a rootless triad — still require >= 2 tones)
      let coveredWeight = 0;
      let matchedToneCount = 0;
      for (const pc of chordPcs) {
        const w = pcWeights.get(pc);
        if (w !== undefined) {
          coveredWeight += w;
          matchedToneCount++;
        }
      }
      if (matchedToneCount === 0) continue;
      // Avoid noisy power/sus matches when 3+ distinct pitch classes are played and a full triad fits
      const coverage = coveredWeight / totalWeight; // 0..1
      const completeness = matchedToneCount / chordPcs.length; // 0..1

      // Slight preference for triads over 7ths/sus/power when coverage is equal
      const complexityPenalty =
        quality === 'maj' || quality === 'min'
          ? 0
          : quality === 'power'
            ? pcWeights.size >= 3
              ? 0.16
              : 0.04
            : quality === 'sus2' || quality === 'sus4'
              ? 0.05
              : quality === 'dim' || quality === 'aug'
                ? 0.04
                : 0.025; // 7th chords need their 7th actually present to beat a triad

      const rootPresentBonus = pcWeights.has(root) ? 0.12 : -0.18;
      const bassRootBonus = bassRootPc === root ? 0.14 : 0;
      const inScale = chordPcs.every((pc) => scalePcs.has(pc));
      const inScaleBonus = inScale ? 0.07 : 0;

      // Extra penalty if non-chord tones exist outside the chord
      let outsideNotes = 0;
      for (const [pc] of pcWeights) {
        if (!chordSet.has(pc)) outsideNotes++;
      }

      const rawScore =
        coverage * 0.62 +
        completeness * 0.34 +
        rootPresentBonus +
        bassRootBonus +
        inScaleBonus -
        complexityPenalty -
        outsideNotes * 0.02;

      const matchPct = Math.max(15, Math.min(100, Math.round((coverage * 0.65 + completeness * 0.35) * 100)));
      const tensionLevel: TensionLevel =
        quality === 'dim' || quality === 'aug' || quality === 'dom7'
          ? 'high'
          : quality === 'maj7' || quality === 'min7' || quality === 'sus2' || quality === 'sus4'
            ? 'medium'
            : 'low';

      const romanNumeral = computeRomanForChord(root, quality, section.root, section.scaleId);
      const label = formatChordName({ root, quality }, section.root, section.scaleId);

      candidates.push({
        rawScore,
        match: {
          root,
          quality,
          romanNumeral,
          tensionLevel,
          vibeLabel: inScale ? 'In-Key Match' : 'Color / Borrowed',
          isBorrowed: !inScale,
          matchPct,
          inScale,
          label,
        },
      });
    }
  }

  candidates.sort((a, b) => b.rawScore - a.rawScore);

  // Deduplicate by root+quality and pick top diverse results (at most 2 per root)
  const results: DetectedChordMatch[] = [];
  const rootCounts = new Map<number, number>();
  for (const c of candidates) {
    const cnt = rootCounts.get(c.match.root) ?? 0;
    if (cnt >= 2) continue;
    results.push(c.match);
    rootCounts.set(c.match.root, cnt + 1);
    if (results.length >= maxResults) break;
  }

  return {
    bar,
    pitchClasses: sortedPcs,
    noteNames: sortedPcs.map((pc) => formatPitchClassForScale(pc, section.root, section.scaleId)),
    matches: results,
  };
}

/**
 * Suggests 4 musical next-bar chords to follow the current bar's chord (or detected chord),
 * balancing functional harmony (cadences, lifts, tension) and smooth shared-tone voice leading.
 */
export function suggestNextBarChords(
  currentChord: Pick<ChordEvent, 'root' | 'quality'>,
  keyRoot: PitchClass,
  scaleId: ScaleId,
): ChordOption[] {
  const scaleChords = getScaleChordOptions(keyRoot, scaleId);
  const currentPcs = new Set(getChordPitchClasses(currentChord));
  const currentDegIdx = scaleChords.findIndex((c) => c.root === currentChord.root);

  // Classic functional progressions by 0-indexed scale degree (I=0, ii=1, iii=2, IV=3, V=4, VI=5, VII=6)
  const isMinorish =
    scaleId === 'natural_minor' ||
    scaleId === 'dorian' ||
    scaleId === 'phrygian' ||
    scaleId === 'phrygian_dominant' ||
    scaleId === 'harmonic_minor' ||
    scaleId === 'locrian';

  const preferredTargets: Record<number, number[]> = isMinorish
    ? {
        0: [5, 6, 3, 1], // i -> bVI, bVII, iv, bII/ii
        1: [0, 4, 6, 5], // bII/ii -> i, V, bVII, bVI
        2: [5, 3, 6, 0], // III -> bVI, iv, bVII, i
        3: [4, 6, 0, 5], // iv -> V, bVII, i, bVI
        4: [0, 5, 3, 6], // v/V -> i, bVI, iv, bVII
        5: [6, 3, 4, 0], // bVI -> bVII, iv, V, i
        6: [0, 5, 2, 3], // bVII -> i, bVI, III, iv
      }
    : {
        0: [4, 5, 3, 1], // I -> V, vi, IV, ii
        1: [4, 3, 0, 5], // ii -> V, IV, I, vi
        2: [5, 3, 1, 4], // iii -> vi, IV, ii, V
        3: [4, 0, 1, 5], // IV -> V, I, ii, vi
        4: [0, 5, 3, 1], // V -> I, vi, IV, ii
        5: [3, 1, 4, 0], // vi -> IV, ii, V, I
        6: [0, 2, 5, 4], // vii° -> I, iii, vi, V
      };

  const targetOrder = preferredTargets[currentDegIdx] ?? [0, 3, 4, 5];
  const scored: Array<{ opt: ChordOption; score: number }> = [];

  for (let deg = 0; deg < scaleChords.length; deg++) {
    const opt = scaleChords[deg];
    // Skip repeating the exact same root+quality
    if (opt.root === currentChord.root && opt.quality === currentChord.quality) continue;

    const optPcs = getChordPitchClasses(opt);
    const sharedTones = optPcs.filter((pc) => currentPcs.has(pc)).length;
    const prefRank = targetOrder.indexOf(deg);
    const functionalScore = prefRank >= 0 ? 4 - prefRank : 0;
    const score = functionalScore * 2.2 + sharedTones * 0.85;

    let reason = opt.vibeLabel;
    if (deg === 0 && currentDegIdx !== 0) {
      reason = 'Resolves Home';
    } else if (deg === 4) {
      reason = 'Builds Dominant Pull';
    } else if (sharedTones >= 2) {
      reason = `Smooth Move (${sharedTones} shared tones)`;
    } else if (deg === 5) {
      reason = isMinorish ? 'Cinematic Lift' : 'Emotional Pivot';
    } else if (deg === 6) {
      reason = 'Driving Loop Lift';
    }

    scored.push({
      score,
      opt: { ...opt, vibeLabel: reason },
    });
  }

  // Also include a strong V7 turnaround option when not already on V
  if (currentDegIdx !== 4) {
    const v7Root = mod12(keyRoot + 7);
    if (v7Root !== currentChord.root) {
      scored.push({
        score: currentDegIdx === 1 || currentDegIdx === 3 || currentDegIdx === 5 ? 7.5 : 4.2,
        opt: {
          root: v7Root,
          quality: 'dom7',
          romanNumeral: 'V7',
          tensionLevel: 'high',
          vibeLabel: 'Dramatic Pull Home',
          isBorrowed: !scaleChords.some((c) => c.root === v7Root && c.quality === 'maj'),
        },
      });
    }
  }

  scored.sort((a, b) => b.score - a.score);

  const picked: ChordOption[] = [];
  const usedRoots = new Set<number>();
  for (const item of scored) {
    if (usedRoots.has(item.opt.root)) continue;
    usedRoots.add(item.opt.root);
    picked.push(item.opt);
    if (picked.length >= 4) break;
  }

  return picked;
}

/**
 * Beginner Coaching Tips per Stem so non-musicians know what musical role each track plays.
 */
export const STEM_COACHING_TIPS: Record<CoreStemId, { title: string; tip: string; autoLabel: string }> = {
  '01_Ambient_Pad': {
    title: 'Atmosphere & Harmony',
    tip: 'Hold long Gold chord tones across each bar to glue the whole track together.',
    autoLabel: 'Fill Pad Chords',
  },
  '02_Rhythm_Pulse': {
    title: 'Motion & Energy',
    tip: 'Use the Chord/Arp Brush or 8th/16th notes on Gold tones to add momentum.',
    autoLabel: 'Fill Chord Arp',
  },
  '03_Bass': {
    title: 'Low-End Anchor',
    tip: 'Hit the Gold "R" (Root) note on Beat 1 of every bar — it makes the chord changes unmistakable.',
    autoLabel: 'Fill Pulse Bass',
  },
  '04_Percussion': {
    title: 'Groove & Impact',
    tip: 'Put Kick on Beat 1, Snare on Beats 2 & 4, and Closed Hats on steady 8ths for an instant groove.',
    autoLabel: 'Fill Groove Beat',
  },
  '05_Lead_Melody': {
    title: 'Memorable Hook',
    tip: 'Start and end phrases on Gold chord tones; connect them with Teal scale notes and leave space!',
    autoLabel: 'Fill Motif Hook',
  },
};

export function getStemCoachingTip(
  stem: Pick<StemTrack, 'id' | 'isDrum' | 'role'>,
): { title: string; tip: string; autoLabel: string } {
  const role = getStemRole(stem);
  if (role === 'voices') {
    return {
      title: 'Vocals & Choir',
      tip: 'Hold lush Gold chord tones or slow stepwise Teal harmonies with Smooth Bow / Hall Reverb!',
      autoLabel: 'Fill Vocal Harmony',
    };
  }
  const coreMap: Record<Exclude<StemRole, 'voices'>, CoreStemId> = {
    pad: '01_Ambient_Pad',
    pulse: '02_Rhythm_Pulse',
    bass: '03_Bass',
    drums: '04_Percussion',
    lead: '05_Lead_Melody',
  };
  return STEM_COACHING_TIPS[coreMap[role]];
}

let noteIdCounter = 1;
export function createNoteId(prefix = 'n'): string {
  noteIdCounter += 1;
  return `${prefix}_${Date.now().toString(36)}_${noteIdCounter}`;
}

/**
 * 1-Click "Auto-Follow Chords" Generator:
 * Generates a cohesive starter pattern for a given stem that follows the section's
 * current chord progression and time signature (4/4, 3/4, or 5/4).
 */
export function generateStemPatternForChords(
  stemId: StemId,
  chords: ChordEvent[],
  bars: number,
  timeSignature: TimeSignature,
  root: PitchClass,
  scaleId: ScaleId,
  style: GrooveStyle = 'balanced',
  roleOverride?: StemRole,
): MidiNote[] {
  const effectiveStemId: CoreStemId =
    roleOverride === 'pad' || roleOverride === 'voices'
      ? '01_Ambient_Pad'
      : roleOverride === 'pulse'
        ? '02_Rhythm_Pulse'
        : roleOverride === 'bass'
          ? '03_Bass'
          : roleOverride === 'drums'
            ? '04_Percussion'
            : roleOverride === 'lead'
              ? '05_Lead_Melody'
              : (stemId as CoreStemId);
  const beatsPerBar = getBeatsPerBar(timeSignature);
  const notes: MidiNote[] = [];

  for (let bar = 0; bar < bars; bar++) {
    const barStart = bar * beatsPerBar;
    const chord = chords[bar] ?? chords[0] ?? {
      bar,
      root,
      quality: 'min' as ChordQuality,
      romanNumeral: 'i',
      tensionLevel: 'low' as TensionLevel,
      vibeLabel: 'Home / Grounded',
    };

    if (effectiveStemId === '01_Ambient_Pad') {
      const voicing = getChordMidiVoicing(chord, 3);
      if (style === 'bouncy') {
        // Syncopated rhythmic chord stabs
        const stabBeats = beatsPerBar >= 4 ? [0, 1.5, 2.5] : [0, 1.5];
        for (const offset of stabBeats) {
          for (const midi of voicing) {
            notes.push({
              id: createNoteId('pad'),
              midi,
              startBeat: barStart + offset,
              durationBeats: 0.45,
              velocity: offset === 0 ? 0.72 : 0.58,
            });
          }
        }
      } else if (style === 'boss') {
        // Dramatic half-bar power swells
        const half = Math.max(1, Math.floor(beatsPerBar / 2));
        for (const offset of [0, half]) {
          for (const midi of voicing) {
            notes.push({
              id: createNoteId('pad'),
              midi,
              startBeat: barStart + offset,
              durationBeats: Math.max(0.5, half - 0.15),
              velocity: 0.78,
            });
          }
        }
      } else {
        // Balanced / Calm: sustained lush pad (Calm is softer & leaves slight breath)
        for (const midi of voicing) {
          notes.push({
            id: createNoteId('pad'),
            midi,
            startBeat: barStart,
            durationBeats: style === 'calm' ? beatsPerBar - 0.25 : beatsPerBar - 0.1,
            velocity: style === 'calm' ? 0.5 : 0.65,
          });
        }
      }
    } else if (effectiveStemId === '02_Rhythm_Pulse') {
      const voicing = getChordMidiVoicing(chord, 4);
      const arpSeq = [...voicing, voicing[0] + 12];
      if (style === 'calm') {
        // Gentle quarter-note harp/plucked arpeggio
        for (let beat = 0; beat < beatsPerBar; beat++) {
          notes.push({
            id: createNoteId('arp'),
            midi: arpSeq[beat % arpSeq.length],
            startBeat: barStart + beat,
            durationBeats: 0.85,
            velocity: beat === 0 ? 0.65 : 0.48,
          });
        }
      } else if (style === 'bouncy') {
        // Syncopated skip-step arpeggio
        const steps = beatsPerBar * 2;
        for (let s = 0; s < steps; s++) {
          if (s % 4 === 2) continue; // leave bouncy pocket
          notes.push({
            id: createNoteId('arp'),
            midi: arpSeq[(s + bar) % arpSeq.length],
            startBeat: barStart + s * 0.5,
            durationBeats: 0.35,
            velocity: s % 2 === 0 ? 0.82 : 0.62,
          });
        }
      } else if (style === 'boss') {
        // Urgent 16th-note boss ostinato
        const steps = beatsPerBar * 4;
        for (let s = 0; s < steps; s++) {
          notes.push({
            id: createNoteId('arp'),
            midi: arpSeq[s % arpSeq.length],
            startBeat: barStart + s * 0.25,
            durationBeats: 0.2,
            velocity: s % 4 === 0 ? 0.86 : 0.56,
          });
        }
      } else {
        const steps = beatsPerBar * 2; // 8th notes
        for (let s = 0; s < steps; s++) {
          notes.push({
            id: createNoteId('arp'),
            midi: arpSeq[s % arpSeq.length],
            startBeat: barStart + s * 0.5,
            durationBeats: 0.4,
            velocity: s % 2 === 0 ? 0.8 : 0.58,
          });
        }
      }
    } else if (effectiveStemId === '03_Bass') {
      const bassRoot = 36 + chord.root; // C2..B2 range
      const bassFifth = bassRoot + 7;
      if (style === 'calm') {
        // Warm sustained root + gentle 5th pickup
        notes.push({
          id: createNoteId('bass'),
          midi: bassRoot,
          startBeat: barStart,
          durationBeats: Math.max(1, beatsPerBar - 1),
          velocity: 0.72,
        });
        if (beatsPerBar >= 3) {
          notes.push({
            id: createNoteId('bass'),
            midi: bassFifth,
            startBeat: barStart + beatsPerBar - 1,
            durationBeats: 0.9,
            velocity: 0.62,
          });
        }
      } else if (style === 'bouncy') {
        // Funky / adventure octave bounce
        const pattern: Array<[number, number, number]> =
          beatsPerBar >= 4
            ? [
                [0, bassRoot, 0.45],
                [0.75, bassRoot + 12, 0.22],
                [1.5, bassFifth, 0.45],
                [2.5, bassRoot, 0.45],
                [3.5, bassRoot + 12, 0.4],
              ]
            : [
                [0, bassRoot, 0.45],
                [1.5, bassFifth, 0.45],
                [2.5, bassRoot + 12, 0.4],
              ];
        for (const [offset, midi, dur] of pattern) {
          if (offset >= beatsPerBar) continue;
          notes.push({
            id: createNoteId('bass'),
            midi,
            startBeat: barStart + offset,
            durationBeats: dur,
            velocity: offset === 0 ? 0.9 : 0.75,
          });
        }
      } else if (style === 'boss') {
        // Heavy galloping 16th boss bass
        const steps = beatsPerBar * 4;
        for (let s = 0; s < steps; s++) {
          const isAccent = s % 4 === 0 || s % 4 === 3;
          const midi = s === steps - 1 ? bassFifth : s % 8 === 6 ? bassRoot + 12 : bassRoot;
          notes.push({
            id: createNoteId('bass'),
            midi,
            startBeat: barStart + s * 0.25,
            durationBeats: 0.21,
            velocity: isAccent ? 0.96 : 0.72,
          });
        }
      } else {
        const steps = beatsPerBar * 4; // 16th-note pulse
        for (let s = 0; s < steps; s++) {
          const isDownbeat = s % 4 === 0;
          const isOctaveLift = s === steps - 2;
          notes.push({
            id: createNoteId('bass'),
            midi: isOctaveLift ? bassRoot + 12 : bassRoot,
            startBeat: barStart + s * 0.25,
            durationBeats: 0.22,
            velocity: isDownbeat ? 0.92 : 0.65,
          });
        }
      }
    } else if (effectiveStemId === '04_Percussion') {
      // Kick (36), Snare (38), Closed Hat (42), Open Hat (46), Crash (49)
      if (style === 'calm') {
        // Minimal heartbeat kick + soft quarter hats
        notes.push({ id: createNoteId('drm'), midi: 36, startBeat: barStart, durationBeats: 0.25, velocity: 0.68 });
        for (let beat = 0; beat < beatsPerBar; beat++) {
          notes.push({
            id: createNoteId('drm'),
            midi: 42,
            startBeat: barStart + beat,
            durationBeats: 0.2,
            velocity: beat === 0 ? 0.48 : 0.36,
          });
        }
      } else if (style === 'bouncy') {
        for (let beat = 0; beat < beatsPerBar; beat++) {
          const b = barStart + beat;
          if (beat === 0) {
            notes.push({ id: createNoteId('drm'), midi: 36, startBeat: b, durationBeats: 0.25, velocity: 0.92 });
          }
          if (beatsPerBar >= 4 && beat === 2) {
            notes.push({ id: createNoteId('drm'), midi: 36, startBeat: b + 0.5, durationBeats: 0.25, velocity: 0.85 });
          }
          if ((beatsPerBar === 4 && (beat === 1 || beat === 3)) || (beatsPerBar !== 4 && beat === 1)) {
            notes.push({ id: createNoteId('drm'), midi: 38, startBeat: b, durationBeats: 0.25, velocity: 0.86 });
          }
          notes.push({ id: createNoteId('drm'), midi: 42, startBeat: b, durationBeats: 0.2, velocity: 0.6 });
          notes.push({
            id: createNoteId('drm'),
            midi: beat % 2 === 1 ? 46 : 42,
            startBeat: b + 0.5,
            durationBeats: 0.2,
            velocity: 0.52,
          });
        }
      } else if (style === 'boss') {
        if (bar === 0) {
          notes.push({ id: createNoteId('drm'), midi: 49, startBeat: barStart, durationBeats: 0.5, velocity: 0.92 });
        }
        for (let beat = 0; beat < beatsPerBar; beat++) {
          const b = barStart + beat;
          // Double-time driving kicks
          notes.push({ id: createNoteId('drm'), midi: 36, startBeat: b, durationBeats: 0.2, velocity: 0.96 });
          if (beat === 0 || beat === 2) {
            notes.push({ id: createNoteId('drm'), midi: 36, startBeat: b + 0.5, durationBeats: 0.2, velocity: 0.84 });
          }
          if ((beatsPerBar === 4 && (beat === 1 || beat === 3)) || (beatsPerBar !== 4 && beat === beatsPerBar - 1)) {
            notes.push({ id: createNoteId('drm'), midi: 38, startBeat: b, durationBeats: 0.25, velocity: 0.95 });
          }
          for (let sub = 0; sub < 2; sub++) {
            notes.push({
              id: createNoteId('drm'),
              midi: beat === beatsPerBar - 1 && sub === 1 ? 46 : 42,
              startBeat: b + sub * 0.5,
              durationBeats: 0.18,
              velocity: sub === 0 ? 0.72 : 0.55,
            });
          }
        }
      } else {
        for (let beat = 0; beat < beatsPerBar; beat++) {
          const b = barStart + beat;
          if (beat === 0 || (beatsPerBar === 4 && beat === 2) || (beatsPerBar === 5 && beat === 3)) {
            notes.push({ id: createNoteId('drm'), midi: 36, startBeat: b, durationBeats: 0.25, velocity: 0.95 });
          }
          if (
            (beatsPerBar === 4 && (beat === 1 || beat === 3)) ||
            (beatsPerBar === 5 && (beat === 2 || beat === 4)) ||
            (beatsPerBar === 3 && beat === 2)
          ) {
            notes.push({ id: createNoteId('drm'), midi: 38, startBeat: b, durationBeats: 0.25, velocity: 0.88 });
          }
          notes.push({ id: createNoteId('drm'), midi: 42, startBeat: b, durationBeats: 0.2, velocity: 0.68 });
          notes.push({
            id: createNoteId('drm'),
            midi: beat === beatsPerBar - 1 ? 46 : 42,
            startBeat: b + 0.5,
            durationBeats: 0.2,
            velocity: 0.52,
          });
        }
      }
    } else if (effectiveStemId === '05_Lead_Melody') {
      const highVoicing = getChordMidiVoicing(chord, 5);
      const voicing =
        Math.max(...highVoicing) > 84 ? getChordMidiVoicing(chord, 4) : highVoicing;
      const r = voicing[0];
      const third = voicing[1] ?? snapMidiToScale(r + 3, root, scaleId);
      const fifth = voicing[2] ?? snapMidiToScale(r + 7, root, scaleId);
      const octave = r + 12 <= 84 ? r + 12 : r;

      if (style === 'calm') {
        // Airy, lyrical long tones
        notes.push({ id: createNoteId('lead'), midi: fifth, startBeat: barStart, durationBeats: 2, velocity: 0.74 });
        if (beatsPerBar >= 4) {
          notes.push({ id: createNoteId('lead'), midi: third, startBeat: barStart + 2.5, durationBeats: 1.4, velocity: 0.68 });
        }
      } else if (style === 'bouncy') {
        // Upbeat melodic hops
        notes.push({ id: createNoteId('lead'), midi: r, startBeat: barStart, durationBeats: 0.45, velocity: 0.85 });
        notes.push({ id: createNoteId('lead'), midi: third, startBeat: barStart + 0.5, durationBeats: 0.45, velocity: 0.78 });
        notes.push({ id: createNoteId('lead'), midi: fifth, startBeat: barStart + 1.5, durationBeats: 0.75, velocity: 0.88 });
        if (beatsPerBar >= 4) {
          notes.push({ id: createNoteId('lead'), midi: octave, startBeat: barStart + 2.5, durationBeats: 0.45, velocity: 0.84 });
          notes.push({ id: createNoteId('lead'), midi: fifth, startBeat: barStart + 3, durationBeats: 0.75, velocity: 0.8 });
        }
      } else if (style === 'boss') {
        // Urgent high-energy heroic motif
        const motif: Array<[number, number, number]> = [
          [0, r, 0.5],
          [0.5, fifth, 0.5],
          [1, octave, 0.75],
          [2, fifth, 0.5],
          [2.5, third, 0.5],
          [3, fifth, 0.9],
        ];
        for (const [offset, midi, dur] of motif) {
          if (offset >= beatsPerBar) continue;
          notes.push({ id: createNoteId('lead'), midi, startBeat: barStart + offset, durationBeats: dur, velocity: 0.9 });
        }
      } else {
        // Balanced: sparse musical motif anchored on chord tones
        notes.push({ id: createNoteId('lead'), midi: r, startBeat: barStart, durationBeats: 1, velocity: 0.85 });
        if (beatsPerBar >= 4) {
          notes.push({ id: createNoteId('lead'), midi: third, startBeat: barStart + 1.5, durationBeats: 0.5, velocity: 0.78 });
          notes.push({ id: createNoteId('lead'), midi: fifth, startBeat: barStart + 2, durationBeats: 1.5, velocity: 0.88 });
        } else {
          notes.push({ id: createNoteId('lead'), midi: fifth, startBeat: barStart + 1.5, durationBeats: 1, velocity: 0.82 });
        }
      }
    }
  }

  return notes;
}

/**
 * Finds the 0..6 scale degree index of a pitch class in (root, scaleId).
 * If the pitch class is outside the scale, returns the nearest scale degree index.
 */
export function findScaleDegree(pc: PitchClass, root: PitchClass, scaleId: ScaleId): number {
  const interval = mod12(pc - root);
  const intervals = SCALES[scaleId].intervals;
  const exact = intervals.indexOf(interval);
  if (exact !== -1) return exact;

  let bestDeg = 0;
  let bestDist = 99;
  intervals.forEach((iv, idx) => {
    const dist = Math.min(Math.abs(iv - interval), 12 - Math.abs(iv - interval));
    if (dist < bestDist) {
      bestDist = dist;
      bestDeg = idx;
    }
  });
  return bestDeg;
}

/**
 * Lossless scale-degree remapping when switching key or scale:
 * Maps each note's exact scale degree (0..6) in (oldRoot, oldScaleId) to the
 * corresponding degree in (newRoot, newScaleId), so switching Scale A -> B -> A
 * returns the exact original melody without collapsing notes downward.
 */
export function remapNotesToScale(
  notes: MidiNote[],
  oldRoot: PitchClass,
  oldScaleId: ScaleId,
  newRoot: PitchClass,
  newScaleId: ScaleId,
): MidiNote[] {
  // Shortest semitone shift between roots (-6..+6)
  let delta = newRoot - oldRoot;
  if (delta > 6) delta -= 12;
  if (delta < -6) delta += 12;

  const newIntervals = SCALES[newScaleId].intervals;

  return notes.map((note) => {
    const semitonesAboveOldRoot = note.midi - oldRoot;
    const octave = Math.floor(semitonesAboveOldRoot / 12);
    const deg = findScaleDegree(mod12(note.midi), oldRoot, oldScaleId);
    const newRootAnchor = oldRoot + octave * 12 + delta;
    const mappedMidi = Math.max(24, Math.min(108, newRootAnchor + newIntervals[deg]));
    return { ...note, midi: mappedMidi };
  });
}

/**
 * Builds an ordered list of MIDI pitches for a fancy arpeggiator pattern
 * across 1, 2, or 3 octaves from the given chord voicing.
 */
export function buildArpPool(
  chord: Pick<ChordEvent, 'root' | 'quality'> | undefined,
  baseOctave: number,
  octaves: 1 | 2 | 3,
  pattern: ArpPattern,
  fallbackMidi = 60,
): number[] {
  const baseVoicing = chord ? getChordMidiVoicing(chord, baseOctave) : [fallbackMidi];
  const ascending: number[] = [];
  for (let oct = 0; oct < octaves; oct++) {
    for (const midi of baseVoicing) {
      const shifted = midi + oct * 12;
      if (shifted <= 108) ascending.push(shifted);
    }
  }
  if (ascending.length === 0) return [fallbackMidi];

  switch (pattern) {
    case 'down':
      return [...ascending].reverse();
    case 'up_down': {
      if (ascending.length <= 2) return ascending;
      const downPart = ascending.slice(1, -1).reverse();
      return [...ascending, ...downPart];
    }
    case 'converge': {
      const result: number[] = [];
      let lo = 0;
      let hi = ascending.length - 1;
      while (lo <= hi) {
        result.push(ascending[lo]);
        if (hi > lo) result.push(ascending[hi]);
        lo += 1;
        hi -= 1;
      }
      return result;
    }
    case 'random':
    case 'up':
    default:
      return ascending;
  }
}

/**
 * Generates 0, 1, or 2 notes for a single arpeggiator step based on pattern & feel:
 * - steady: clean rhythmic stream with beat-1 velocity accents
 * - bouncy: syncopated French House / funk groove with tasteful rests
 * - legato: lush overlapping harp / string sustain
 * - ratchet: energetic double-hit bursts on every 4th step
 */
export function generateArpStepNotes(
  stepIndex: number,
  stepBeat: number,
  gridBeats: number,
  pool: number[],
  settings: ArpSettings,
  maxSectionBeats?: number,
): Omit<MidiNote, 'id'>[] {
  if (pool.length === 0) return [];

  // Bouncy feel skips steps 3 and 6 of every 8-step cycle for syncopated groove
  if (settings.feel === 'bouncy' && (stepIndex % 8 === 3 || stepIndex % 8 === 6)) {
    return [];
  }

  const pickMidi = (idx: number) =>
    settings.pattern === 'random'
      ? pool[Math.floor(Math.random() * pool.length)]
      : pool[idx % pool.length];

  const isAccent = stepIndex % 4 === 0;
  const clampDur = (dur: number) =>
    maxSectionBeats !== undefined
      ? Math.max(0.06, Math.min(dur, maxSectionBeats - stepBeat))
      : Math.max(0.06, dur);

  if (settings.feel === 'ratchet' && stepIndex % 4 === 3) {
    const half = Math.max(0.06, gridBeats / 2);
    const midiA = pickMidi(stepIndex);
    const midiB = pickMidi(stepIndex + 1);
    const notes: Omit<MidiNote, 'id'>[] = [
      {
        midi: midiA,
        startBeat: stepBeat,
        durationBeats: clampDur(half * 0.9),
        velocity: 0.72,
      },
    ];
    if (maxSectionBeats === undefined || stepBeat + half < maxSectionBeats) {
      notes.push({
        midi: midiB,
        startBeat: stepBeat + half,
        durationBeats: clampDur(half * 0.9),
        velocity: 0.88,
      });
    }
    return notes;
  }

  const midi = pickMidi(stepIndex);
  if (settings.feel === 'legato') {
    return [
      {
        midi,
        startBeat: stepBeat,
        durationBeats: clampDur(gridBeats * 1.85),
        velocity: isAccent ? 0.8 : 0.68,
      },
    ];
  }

  if (settings.feel === 'bouncy') {
    return [
      {
        midi,
        startBeat: stepBeat,
        durationBeats: clampDur(gridBeats * 0.72),
        velocity: isAccent ? 0.88 : 0.74,
      },
    ];
  }

  // Steady
  return [
    {
      midi,
      startBeat: stepBeat,
      durationBeats: clampDur(gridBeats * 0.9),
      velocity: isAccent ? 0.86 : 0.73,
    },
  ];
}

/**
 * 1-Click Fancy Arpeggiator generator across all bars of a section,
 * following each bar's chord, grid snap, pattern, octave sweep, and feel.
 */
export function generateSectionArpNotes(
  chords: ChordEvent[],
  bars: number,
  timeSignature: TimeSignature,
  gridBeats: QuantizeGrid,
  settings: ArpSettings,
  baseOctave = 4,
): MidiNote[] {
  const beatsPerBar = getBeatsPerBar(timeSignature);
  const totalBeats = bars * beatsPerBar;
  const stepsPerBar = Math.max(1, Math.round(beatsPerBar / gridBeats));
  const result: MidiNote[] = [];

  for (let bar = 0; bar < bars; bar++) {
    const chord = chords[bar] ?? chords[0];
    const pool = buildArpPool(chord, baseOctave, settings.octaves, settings.pattern);
    for (let step = 0; step < stepsPerBar; step++) {
      const stepBeat = Number((bar * beatsPerBar + step * gridBeats).toFixed(4));
      if (stepBeat >= totalBeats) break;
      const stepNotes = generateArpStepNotes(step, stepBeat, gridBeats, pool, settings, totalBeats);
      for (const n of stepNotes) {
        result.push({ ...n, id: createNoteId('arp') });
      }
    }
  }

  return result;
}
