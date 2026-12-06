import { create } from 'zustand';
import {
  ArpSettings,
  ChordEvent,
  DawProject,
  DrawingTool,
  DRUM_LANES,
  getSectionStemIds,
  getStemRole,
  GrooveStyle,
  InstrumentPresetId,
  isCustomStemId,
  MidiNote,
  NoteRepeatRate,
  PitchClass,
  QuantizeGrid,
  ScaleId,
  SectionRole,
  SimulationScenario,
  SongSection,
  STEM_ORDER,
  StemId,
  StemRole,
  StemToneSettings,
  TimeSignature,
  TransitionQuantization,
} from '../types/daw';
import { createBlankProject, createDefaultProject, MOOD_PRESETS } from '../presets/moodPresets';
import {
  createNoteId,
  findScaleDegree,
  generateSectionArpNotes,
  generateStemPatternForChords,
  getBeatsPerBar,
  getScaleChordOptions,
  isPitchInScale,
  remapNotesToScale,
  shiftMidiByScaleSteps,
  snapMidiToScale,
} from '../theory/musicTheory';
import { audioEngine } from '../audio/audioEngine';
import {
  CustomDrumKitDefinition,
  getCustomDrumKitById,
  saveCustomDrumKit,
} from '../audio/customDrumKits';

const IS_BETA_BUILD =
  typeof window !== 'undefined' && window.location.pathname.includes('/beta/');
const STORAGE_KEY = IS_BETA_BUILD ? 'theory_daw_project_v1_beta' : 'theory_daw_project_v1';

function isValidDawProject(value: unknown): value is DawProject {
  if (!value || typeof value !== 'object') return false;
  const p = value as Partial<DawProject>;
  if (typeof p.bpm !== 'number' || !Number.isFinite(p.bpm)) return false;
  if (p.timeSignature !== '4/4' && p.timeSignature !== '3/4' && p.timeSignature !== '5/4') {
    return false;
  }
  if (typeof p.activeSectionId !== 'string' || !Array.isArray(p.sections) || p.sections.length === 0) {
    return false;
  }
  return p.sections.every((sec) => {
    if (!sec || typeof sec !== 'object') return false;
    if (typeof sec.bars !== 'number' || sec.bars < 1 || !Array.isArray(sec.chords) || !sec.stems) {
      return false;
    }
    return STEM_ORDER.every((sid) => {
      const stem = sec.stems[sid];
      return Boolean(stem && Array.isArray(stem.notes) && typeof stem.instrumentId === 'string');
    });
  });
}

function loadSavedProject(): DawProject {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createDefaultProject();
    const parsed: unknown = JSON.parse(raw);
    if (isValidDawProject(parsed)) {
      return parsed;
    }
  } catch {
    // ignore corrupted local storage
  }
  return createDefaultProject();
}

function saveProjectToStorage(project: DawProject): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(project));
  } catch {
    // ignore quota errors
  }
}

export interface MidiDeviceInfo {
  id: string;
  name: string;
  manufacturer: string;
}

export type LegendTier = 'chord' | 'scale' | 'outside';
export type HelpTopic = 'quickstart' | 'theory' | 'adaptive' | 'soundfonts' | 'export' | 'unity';

interface DawState {
  project: DawProject;
  activeStemId: StemId;
  isPlaying: boolean;
  isRecording: boolean;
  metronomeEnabled: boolean;
  countInBeat: number | null;
  audioUnlocked: boolean;
  masterVolumeDb: number; // -40..+4
  masterMuted: boolean;

  // Piano roll & theory tools
  tool: DrawingTool;
  quantizeGrid: QuantizeGrid;
  scaleLock: boolean;
  foldToScale: boolean;
  arpSettings: ArpSettings;
  noteRepeatEnabled: boolean;
  noteRepeatRate: NoteRepeatRate;
  autoRemapOnKeyChange: boolean;
  qwertyOctave: number; // Base octave for QWERTY input (default 4)
  selectedNoteIds: string[];

  // Live pressed notes (for UI visual feedback on piano roll & input dock)
  activeLiveMidis: number[];

  // Mini USB MIDI keyboard state
  midiSupported: boolean;
  midiDevices: MidiDeviceInfo[];
  selectedMidiDeviceId: string | 'all';

  // UI modals & drawers
  presetModalOpen: boolean;
  instrumentModalOpen: boolean;
  drumKitBuilderOpen: boolean;
  micBarOpen: boolean;
  velocityLaneOpen: boolean;
  exportModalOpen: boolean;
  flowMapOpen: boolean;
  sequenceModalOpen: boolean;
  simulatorOpen: boolean;
  helpModalTopic: HelpTopic | null;
  highlightedLegendTier: LegendTier | null;
  scaleLockFlashCount: number;

  // Adaptive Game State Simulator
  simulatorEnabled: boolean; // When true, simIntensity drives vertical stem crossfading
  simIntensity: number; // 0..1
  recordedScenario: SimulationScenario | null;
  /** Active step index when playing through project.songSequence (null during normal playback) */
  sequencePlayIndex: number | null;

  // Undo stack (lightweight snapshots of sections)
  undoStack: SongSection[][];

  // Derived helper
  getActiveSection: () => SongSection;

  // Actions
  setPresetModalOpen: (open: boolean) => void;
  setInstrumentModalOpen: (open: boolean) => void;
  setDrumKitBuilderOpen: (open: boolean) => void;
  setMicBarOpen: (open: boolean) => void;
  setVelocityLaneOpen: (open: boolean) => void;
  setExportModalOpen: (open: boolean) => void;
  setFlowMapOpen: (open: boolean) => void;
  setSequenceModalOpen: (open: boolean) => void;
  setSimulatorOpen: (open: boolean) => void;
  openHelpModal: (topic: HelpTopic | null) => void;
  setHighlightedLegendTier: (tier: LegendTier | null) => void;
  triggerScaleLockFlash: () => void;
  setSimulatorEnabled: (enabled: boolean) => void;
  setSimIntensity: (intensity: number) => void;
  setRecordedScenario: (scenario: SimulationScenario | null) => void;
  loadMoodPreset: (presetId: string) => void;
  setProjectName: (name: string) => void;
  createBlankSong: () => void;
  importProjectJson: (jsonText: string) => { ok: boolean; error?: string };
  exportProjectJson: () => string;

  // Horizontal Sections (Game States)
  setActiveSection: (sectionId: string) => void;
  addSection: (name: string, role?: SectionRole) => void;
  duplicateActiveSection: () => void;
  renameSection: (sectionId: string, name: string) => void;
  deleteSection: (sectionId: string) => void;
  setSectionFlow: (sectionId: string, role: SectionRole, nextSectionId: string | null) => void;
  setSongSequence: (sectionIds: string[]) => void;
  setLoopSequence: (loop: boolean) => void;
  startSequencePlayback: (startIndex?: number) => Promise<void>;
  setSectionTransitionRule: (
    sectionId: string,
    quantization: TransitionQuantization,
    useTransitionFill: boolean,
    keepBeatPosition?: boolean,
  ) => void;
  requestStateTransition: (targetSectionId: string) => void;
  requestStateTransitionByName: (name: string) => void;
  triggerStinger: (sectionIdOrName?: string) => Promise<void>;

  setActiveStem: (stemId: StemId) => void;
  setBpm: (bpm: number) => void;
  setTimeSignature: (ts: TimeSignature) => void;
  setSectionBars: (bars: number) => void;
  setKeyAndScale: (root: PitchClass, scaleId: ScaleId) => void;
  setAutoRemapOnKeyChange: (val: boolean) => void;

  setTool: (tool: DrawingTool) => void;
  setQuantizeGrid: (grid: QuantizeGrid) => void;
  setScaleLock: (locked: boolean) => void;
  setFoldToScale: (fold: boolean) => void;
  setArpSettings: (patch: Partial<ArpSettings>) => void;
  setNoteRepeatEnabled: (enabled: boolean) => void;
  setNoteRepeatRate: (rate: NoteRepeatRate) => void;
  setQwertyOctave: (oct: number) => void;

  // Transport
  togglePlay: () => Promise<void>;
  pausePlayback: () => void;
  stopPlayback: () => void;
  toggleRecord: () => void;
  toggleMetronome: () => void;
  markAudioUnlocked: () => void;
  setMasterVolume: (volumeDb: number) => void;
  toggleMasterMute: () => void;

  // Chords & Beginner helpers
  setBarChord: (bar: number, chord: Omit<ChordEvent, 'bar'>) => void;
  autoFillStemFromChords: (stemId: StemId, style?: GrooveStyle) => void;
  fillSectionWithArp: (stemId: StemId, baseOctave?: number) => void;
  clearStemNotes: (stemId: StemId) => void;
  duplicateNotes: (stemId: StemId, noteIds: string[]) => void;
  chopNotes: (stemId: StemId, noteIds: string[] | null, sliceBeats: number) => void;
  applyDynamicsPreset: (
    stemId: StemId,
    noteIds: string[] | null,
    preset: 'humanize' | 'accent_groove' | 'ramp_up' | 'fade_out' | 'reset',
  ) => void;
  setSectionSwing: (swing: number) => void;
  setNotesVelocityBatch: (
    stemId: StemId,
    updates: Array<{ id: string; velocity: number }>,
    commit?: boolean,
  ) => void;
  copyBarToAllBars: (stemId: StemId, sourceBar?: number) => void;
  snapOffKeyNotes: (stemId: StemId) => void;

  // Stem mixer & vertical intensity
  setStemInstrument: (
    stemId: StemId,
    instrumentId: InstrumentPresetId,
    applyToAllStates?: boolean,
  ) => void;
  setStemVolume: (stemId: StemId, volumeDb: number) => void;
  setStemTone: (
    stemId: StemId,
    tone: StemToneSettings | undefined,
    applyToAllStates?: boolean,
  ) => void;
  setStemIntensityRange: (stemId: StemId, intensityMin: number, intensityMax?: number) => void;
  toggleStemMute: (stemId: StemId) => void;
  toggleStemSolo: (stemId: StemId) => void;
  addCustomStem: (config: {
    name: string;
    shortLabel: string;
    color: string;
    role: StemRole;
    isDrum: boolean;
    instrumentId: InstrumentPresetId;
    tone?: StemToneSettings;
  }) => void;
  removeCustomStem: (stemId: StemId) => void;
  renameStem: (stemId: StemId, name: string) => void;

  // Notes
  addNotes: (stemId: StemId, notes: Omit<MidiNote, 'id'>[], suppressCurrentPass?: boolean) => string[];
  updateNote: (stemId: StemId, noteId: string, patch: Partial<MidiNote>, commit?: boolean) => void;
  moveNotesBatch: (
    stemId: StemId,
    updates: Array<{ id: string; startBeat: number; midi: number }>,
    commit?: boolean,
  ) => void;
  removeNote: (stemId: StemId, noteId: string) => void;
  removeNotes: (stemId: StemId, noteIds: string[]) => void;
  setSelectedNoteIds: (ids: string[]) => void;
  shiftNotesPitch: (
    stemId: StemId,
    noteIds: string[] | null,
    delta: number,
    mode: 'scale' | 'semitone',
  ) => void;
  pushUndoSnapshot: () => void;
  commitProjectChanges: () => void;
  undo: () => void;

  // Live input feedback
  addLiveMidi: (midi: number) => void;
  removeLiveMidi: (midi: number) => void;

  // MIDI hardware state
  setMidiStatus: (supported: boolean, devices: MidiDeviceInfo[]) => void;
  setSelectedMidiDeviceId: (id: string | 'all') => void;
}

function updateActiveSection(
  project: DawProject,
  updater: (section: SongSection) => SongSection,
): DawProject {
  const sections = project.sections.map((sec) =>
    sec.id === project.activeSectionId ? updater(sec) : sec,
  );
  return { ...project, sections };
}

function syncAudio(project: DawProject): void {
  const section = project.sections.find((s) => s.id === project.activeSectionId) ?? project.sections[0];
  if (section && audioEngine.isContextRunning()) {
    audioEngine.syncProject(project, section);
  }
}

function syncMixer(project: DawProject): void {
  const section = project.sections.find((s) => s.id === project.activeSectionId) ?? project.sections[0];
  if (section && audioEngine.isContextRunning()) {
    audioEngine.updateMixer(section);
  }
}

export const useDawStore = create<DawState>((set, get) => ({
  project: loadSavedProject(),
  activeStemId: '05_Lead_Melody',
  isPlaying: false,
  isRecording: false,
  metronomeEnabled: false,
  countInBeat: null,
  audioUnlocked: false,
  masterVolumeDb: -2,
  masterMuted: false,

  tool: 'pen',
  quantizeGrid: 0.25,
  scaleLock: true,
  foldToScale: false,
  arpSettings: { pattern: 'up_down', octaves: 2, feel: 'steady' },
  noteRepeatEnabled: false,
  noteRepeatRate: 0.25,
  autoRemapOnKeyChange: true,
  qwertyOctave: 4,
  selectedNoteIds: [],

  activeLiveMidis: [],

  midiSupported: false,
  midiDevices: [],
  selectedMidiDeviceId: 'all',

  presetModalOpen: false,
  instrumentModalOpen: false,
  drumKitBuilderOpen: false,
  micBarOpen: false,
  velocityLaneOpen: false,
  exportModalOpen: false,
  flowMapOpen: false,
  sequenceModalOpen: false,
  simulatorOpen: false,
  helpModalTopic: null,
  highlightedLegendTier: null,
  scaleLockFlashCount: 0,
  simulatorEnabled: false,
  simIntensity: 0.75,
  recordedScenario: null,
  sequencePlayIndex: null,
  undoStack: [],

  getActiveSection: () => {
    const { project } = get();
    return project.sections.find((s) => s.id === project.activeSectionId) ?? project.sections[0];
  },

  setPresetModalOpen: (open) => {
    if (open && get().isPlaying) get().pausePlayback();
    set({ presetModalOpen: open });
  },
  setInstrumentModalOpen: (open) => {
    if (open && get().isPlaying) get().pausePlayback();
    set({ instrumentModalOpen: open });
  },
  setDrumKitBuilderOpen: (open) => {
    if (open && get().isPlaying) get().pausePlayback();
    set({ drumKitBuilderOpen: open });
  },
  setMicBarOpen: (open) => set({ micBarOpen: open }),
  setVelocityLaneOpen: (open) => set({ velocityLaneOpen: open }),
  setExportModalOpen: (open) => {
    if (open && get().isPlaying) get().pausePlayback();
    set({ exportModalOpen: open });
  },
  setFlowMapOpen: (open) => set({ flowMapOpen: open }),
  setSequenceModalOpen: (open) => set({ sequenceModalOpen: open }),
  setSimulatorOpen: (open) => set({ simulatorOpen: open }),
  openHelpModal: (helpModalTopic) => set({ helpModalTopic }),
  setHighlightedLegendTier: (highlightedLegendTier) => set({ highlightedLegendTier }),
  triggerScaleLockFlash: () => set((s) => ({ scaleLockFlashCount: s.scaleLockFlashCount + 1 })),

  setSimulatorEnabled: (enabled) => {
    const { simIntensity } = get();
    const section = get().getActiveSection();
    audioEngine.setSimulationIntensity(enabled ? simIntensity : null, section);
    set({ simulatorEnabled: enabled });
  },

  setSimIntensity: (intensity) => {
    const clamped = Math.max(0, Math.min(1, intensity));
    const { simulatorEnabled } = get();
    const section = get().getActiveSection();
    set({ simIntensity: clamped });
    if (simulatorEnabled) {
      audioEngine.setSimulationIntensity(clamped, section);
    }
  },

  setRecordedScenario: (recordedScenario) => set({ recordedScenario }),

  setActiveSection: (sectionId) => {
    const prev = get().project;
    if (!prev.sections.some((s) => s.id === sectionId)) return;
    audioEngine.cancelPendingTransition();
    audioEngine.setSequenceMode(false);
    const nextProject = { ...prev, activeSectionId: sectionId };
    const nextSection = nextProject.sections.find((s) => s.id === sectionId) ?? nextProject.sections[0];
    const currentStemId = get().activeStemId;
    const nextActiveStemId: StemId = nextSection.stems[currentStemId]
      ? currentStemId
      : '05_Lead_Melody';
    saveProjectToStorage(nextProject);
    set({
      project: nextProject,
      activeStemId: nextActiveStemId,
      selectedNoteIds: [],
      sequencePlayIndex: null,
    });
    syncAudio(nextProject);
  },

  addSection: (name, role = 'loop') => {
    const prev = get().project;
    const base = get().getActiveSection();
    const bars = role === 'loop' ? 4 : 2;
    const id = `sec_${Date.now().toString(36)}`;
    const newChords = base.chords.slice(0, bars).map((c, idx) => ({ ...c, bar: idx }));
    while (newChords.length < bars) {
      newChords.push({ ...base.chords[0], bar: newChords.length });
    }
    const emptyStems: SongSection['stems'] = {};
    for (const sid of getSectionStemIds(base)) {
      emptyStems[sid] = { ...base.stems[sid], notes: [] };
    }

    const defaultNextSectionId =
      role === 'intro' ? base.id : role === 'outro' ? '__stop__' : null;

    const newSection: SongSection = {
      id,
      name: name.trim() || `Section ${prev.sections.length + 1}`,
      role,
      bars,
      root: base.root,
      scaleId: base.scaleId,
      transitionQuantization: role === 'stinger' ? 'next_beat' : 'next_bar',
      useTransitionFill: role === 'loop',
      nextSectionId: defaultNextSectionId,
      chords: newChords,
      stems: emptyStems,
    };

    const nextProject: DawProject = {
      ...prev,
      activeSectionId: id,
      sections: [...prev.sections, newSection],
    };
    saveProjectToStorage(nextProject);
    set((state) => ({
      project: nextProject,
      undoStack: [...state.undoStack.slice(-19), state.project.sections],
    }));
    syncAudio(nextProject);
  },

  duplicateActiveSection: () => {
    const prev = get().project;
    const base = get().getActiveSection();
    const id = `sec_${Date.now().toString(36)}`;
    const clonedStems: SongSection['stems'] = {};
    for (const sid of getSectionStemIds(base)) {
      clonedStems[sid] = {
        ...base.stems[sid],
        notes: base.stems[sid].notes.map((n) => ({ ...n, id: createNoteId('dup') })),
      };
    }

    const clone: SongSection = {
      ...base,
      id,
      name: `${base.name} Copy`,
      chords: base.chords.map((c) => ({ ...c })),
      stems: clonedStems,
    };
    const nextProject: DawProject = {
      ...prev,
      activeSectionId: id,
      sections: [...prev.sections, clone],
    };
    saveProjectToStorage(nextProject);
    set((state) => ({
      project: nextProject,
      undoStack: [...state.undoStack.slice(-19), state.project.sections],
    }));
    syncAudio(nextProject);
  },

  renameSection: (sectionId, name) => {
    const trimmed = name.trim();
    if (!trimmed) return;
    const prev = get().project;
    const nextProject: DawProject = {
      ...prev,
      sections: prev.sections.map((s) => (s.id === sectionId ? { ...s, name: trimmed } : s)),
    };
    saveProjectToStorage(nextProject);
    set({ project: nextProject });
  },

  deleteSection: (sectionId) => {
    const prev = get().project;
    if (prev.sections.length <= 1) return;
    const remaining = prev.sections
      .filter((s) => s.id !== sectionId)
      .map((s) => (s.nextSectionId === sectionId ? { ...s, nextSectionId: null } : s));
    const nextActiveId =
      prev.activeSectionId === sectionId ? remaining[0].id : prev.activeSectionId;
    const nextSequence = prev.songSequence
      ? prev.songSequence.filter((id) => id !== sectionId)
      : undefined;
    const nextProject: DawProject = {
      ...prev,
      activeSectionId: nextActiveId,
      sections: remaining,
      ...(nextSequence ? { songSequence: nextSequence } : {}),
    };
    saveProjectToStorage(nextProject);
    set((state) => ({
      project: nextProject,
      undoStack: [...state.undoStack.slice(-19), state.project.sections],
    }));
    syncAudio(nextProject);
  },

  setSectionFlow: (sectionId, role, nextSectionId) => {
    const prev = get().project;
    const nextProject: DawProject = {
      ...prev,
      sections: prev.sections.map((s) =>
        s.id === sectionId ? { ...s, role, nextSectionId } : s,
      ),
    };
    saveProjectToStorage(nextProject);
    set({ project: nextProject });
    syncAudio(nextProject);
  },

  setSongSequence: (sectionIds) => {
    const prev = get().project;
    const validIds = new Set(prev.sections.map((s) => s.id));
    const cleaned = sectionIds.filter((id) => validIds.has(id));
    const nextProject: DawProject = { ...prev, songSequence: cleaned };
    saveProjectToStorage(nextProject);
    set({ project: nextProject });
  },

  setLoopSequence: (loopSequence) => {
    const prev = get().project;
    const nextProject: DawProject = { ...prev, loopSequence };
    saveProjectToStorage(nextProject);
    set({ project: nextProject });
  },

  startSequencePlayback: async (startIndex = 0) => {
    const prev = get().project;
    const validIds = new Set(prev.sections.map((s) => s.id));
    const seq = (prev.songSequence ?? []).filter((id) => validIds.has(id));
    if (seq.length === 0) return;

    const idx = Math.max(0, Math.min(seq.length - 1, startIndex));
    const targetSection = prev.sections.find((s) => s.id === seq[idx]);
    if (!targetSection) return;

    const nextProject: DawProject = { ...prev, activeSectionId: targetSection.id };
    saveProjectToStorage(nextProject);
    audioEngine.cancelPendingTransition();
    audioEngine.setSequenceMode(true);
    await audioEngine.ensureStarted();
    audioEngine.jumpToSectionStart(nextProject, targetSection);
    set({
      project: nextProject,
      sequencePlayIndex: idx,
      isPlaying: true,
      audioUnlocked: true,
      selectedNoteIds: [],
    });
  },

  setSectionTransitionRule: (sectionId, quantization, useTransitionFill, keepBeatPosition) => {
    const prev = get().project;
    const nextProject: DawProject = {
      ...prev,
      sections: prev.sections.map((s) =>
        s.id === sectionId
          ? {
              ...s,
              transitionQuantization: quantization,
              useTransitionFill,
              keepBeatPosition: keepBeatPosition ?? s.keepBeatPosition,
            }
          : s,
      ),
    };
    saveProjectToStorage(nextProject);
    set({ project: nextProject });
  },

  requestStateTransition: (targetSectionId) => {
    const { project, isPlaying } = get();
    const currentSection = get().getActiveSection();
    const targetSection = project.sections.find((s) => s.id === targetSectionId);
    if (!targetSection || targetSection.id === currentSection.id) return;

    if (!isPlaying) {
      get().setActiveSection(targetSectionId);
      return;
    }

    audioEngine.queueSectionTransition(project, currentSection, targetSection, () => {
      const latest = get().project;
      const freshTarget = latest.sections.find((s) => s.id === targetSectionId);
      if (!freshTarget) return null;
      const nextProject = { ...latest, activeSectionId: targetSectionId };
      saveProjectToStorage(nextProject);
      set({ project: nextProject });
      return { project: nextProject, section: freshTarget };
    });
  },

  requestStateTransitionByName: (name) => {
    const { project } = get();
    const lower = name.toLowerCase();
    const target =
      project.sections.find((s) => s.name.toLowerCase() === lower) ??
      project.sections.find((s) => s.name.toLowerCase().includes(lower));
    if (target) {
      get().requestStateTransition(target.id);
    }
  },

  triggerStinger: async (sectionIdOrName) => {
    const { project } = get();
    let stinger: SongSection | undefined;
    if (sectionIdOrName) {
      stinger =
        project.sections.find((s) => s.id === sectionIdOrName) ??
        project.sections.find((s) => s.name.toLowerCase() === sectionIdOrName.toLowerCase());
    }
    if (!stinger) {
      stinger = project.sections.find((s) => s.role === 'stinger');
    }
    if (stinger) {
      await audioEngine.playStinger(stinger, project.bpm);
      set({ audioUnlocked: true });
    }
  },

  loadMoodPreset: (presetId) => {
    const preset = MOOD_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    const nextProject = preset.buildProject();
    const nextActiveSec =
      nextProject.sections.find((s) => s.id === nextProject.activeSectionId) ??
      nextProject.sections[0];
    saveProjectToStorage(nextProject);
    set((state) => ({
      project: nextProject,
      activeStemId: nextActiveSec.stems[state.activeStemId]
        ? state.activeStemId
        : '05_Lead_Melody',
      undoStack: [...state.undoStack.slice(-19), state.project.sections],
      presetModalOpen: false,
    }));
    syncAudio(nextProject);
  },

  createBlankSong: () => {
    const currentSection = get().getActiveSection();
    const blank = createBlankProject();
    const nextProject: DawProject = {
      ...blank,
      sections: blank.sections.map((sec) => {
        const preservedStems = { ...sec.stems };
        if (currentSection) {
          for (const stemId of getSectionStemIds(currentSection)) {
            const prevStem = currentSection.stems[stemId];
            if (!prevStem) continue;
            const baseStem = sec.stems[stemId] ?? {
              ...prevStem,
              muted: false,
              solo: false,
              notes: [],
            };
            preservedStems[stemId] = {
              ...baseStem,
              instrumentId: prevStem.instrumentId,
              volumeDb: prevStem.volumeDb,
              tone: prevStem.tone ? { ...prevStem.tone } : undefined,
              notes: [],
            };
          }
        }
        return { ...sec, stems: preservedStems };
      }),
    };
    saveProjectToStorage(nextProject);
    set((state) => ({
      project: nextProject,
      selectedNoteIds: [],
      undoStack: [...state.undoStack.slice(-19), state.project.sections],
      presetModalOpen: false,
    }));
    syncAudio(nextProject);
  },

  setProjectName: (name) => {
    const trimmed = name.trim();
    if (!trimmed) return;
    const nextProject = { ...get().project, name: trimmed };
    saveProjectToStorage(nextProject);
    set({ project: nextProject });
  },

  importProjectJson: (jsonText) => {
    try {
      const parsed: unknown = JSON.parse(jsonText);
      if (!isValidDawProject(parsed)) {
        return {
          ok: false,
          error: 'Invalid project file: missing required sections, chords, or stems.',
        };
      }
      // Restore any embedded Custom Drum Kit recipes bundled in the JSON file
      const embedded = (parsed as unknown as { embeddedDrumKits?: unknown }).embeddedDrumKits;
      if (Array.isArray(embedded)) {
        for (const item of embedded) {
          const kit = item as Partial<CustomDrumKitDefinition>;
          if (kit && typeof kit.id === 'string' && kit.id.startsWith('custom:kit_') && typeof kit.name === 'string' && kit.pads) {
            saveCustomDrumKit(kit.name, kit.pads, kit.id as `custom:kit_${string}`);
          }
        }
      }
      const nextActiveSec =
        parsed.sections.find((s) => s.id === parsed.activeSectionId) ?? parsed.sections[0];
      saveProjectToStorage(parsed);
      set((state) => ({
        project: parsed,
        activeStemId: nextActiveSec.stems[state.activeStemId]
          ? state.activeStemId
          : '05_Lead_Melody',
        undoStack: [...state.undoStack.slice(-19), state.project.sections],
      }));
      syncAudio(parsed);
      return { ok: true };
    } catch {
      return { ok: false, error: 'Could not parse JSON file.' };
    }
  },

  exportProjectJson: () => {
    const project = get().project;
    // Bundle any referenced Custom Drum Kit recipes so they travel with the exported JSON
    const kitMap = new Map<string, CustomDrumKitDefinition>();
    for (const sec of project.sections) {
      for (const sid of getSectionStemIds(sec)) {
        const instId = sec.stems[sid]?.instrumentId;
        if (instId && instId.startsWith('custom:kit_') && !kitMap.has(instId)) {
          const kit = getCustomDrumKitById(instId);
          if (kit) kitMap.set(instId, kit);
        }
      }
    }
    const payload =
      kitMap.size > 0
        ? { ...project, embeddedDrumKits: Array.from(kitMap.values()) }
        : project;
    return JSON.stringify(payload, null, 2);
  },

  setActiveStem: (stemId) =>
    set((state) => {
      const section = state.getActiveSection();
      const targetStem = section.stems[stemId];
      const nextTool = targetStem?.isDrum && state.tool === 'arp' ? 'pen' : state.tool;
      return { activeStemId: stemId, tool: nextTool, selectedNoteIds: [] };
    }),

  setBpm: (bpm) => {
    const clamped = Math.max(50, Math.min(220, Math.round(bpm)));
    const nextProject = { ...get().project, bpm: clamped };
    saveProjectToStorage(nextProject);
    set({ project: nextProject });
    syncAudio(nextProject);
  },

  setTimeSignature: (timeSignature: TimeSignature) => {
    const nextProject = { ...get().project, timeSignature };
    saveProjectToStorage(nextProject);
    set({ project: nextProject });
    syncAudio(nextProject);
  },

  setSectionBars: (bars) => {
    const clamped = bars === 2 || bars === 4 || bars === 8 || bars === 16 ? bars : 4;
    const prev = get().project;
    const nextProject = updateActiveSection(prev, (sec) => {
      const nextChords: ChordEvent[] = [];
      for (let b = 0; b < clamped; b++) {
        const existing = sec.chords[b] ?? sec.chords[b % sec.chords.length];
        nextChords.push({ ...existing, bar: b });
      }
      return { ...sec, bars: clamped, chords: nextChords };
    });
    saveProjectToStorage(nextProject);
    set({ project: nextProject });
    syncAudio(nextProject);
  },

  setKeyAndScale: (newRoot, newScaleId) => {
    const { project, autoRemapOnKeyChange } = get();
    const nextProject = updateActiveSection(project, (sec) => {
      const oldRoot = sec.root;
      const oldScaleId = sec.scaleId;
      const diatonic = getScaleChordOptions(newRoot, newScaleId);

      // Remap each bar's chord by its exact scale degree (0..6) so switching A -> B -> A is lossless
      const nextChords: ChordEvent[] = sec.chords.map((c) => {
        const deg = findScaleDegree(c.root, oldRoot, oldScaleId);
        const match = diatonic[deg] ?? diatonic[0];
        return {
          bar: c.bar,
          root: match.root,
          quality: match.quality,
          romanNumeral: match.romanNumeral,
          tensionLevel: match.tensionLevel,
          vibeLabel: match.vibeLabel,
        };
      });

      const nextStems = { ...sec.stems };
      if (autoRemapOnKeyChange) {
        for (const sid of getSectionStemIds(sec)) {
          const stem = sec.stems[sid];
          if (stem && !stem.isDrum) {
            nextStems[sid] = {
              ...stem,
              notes: remapNotesToScale(stem.notes, oldRoot, oldScaleId, newRoot, newScaleId),
            };
          }
        }
      }

      return { ...sec, root: newRoot, scaleId: newScaleId, chords: nextChords, stems: nextStems };
    });

    saveProjectToStorage(nextProject);
    set((state) => ({
      project: nextProject,
      undoStack: [...state.undoStack.slice(-19), state.project.sections],
    }));
    syncAudio(nextProject);
  },

  setAutoRemapOnKeyChange: (val) => set({ autoRemapOnKeyChange: val }),

  setTool: (tool) => set({ tool }),
  setQuantizeGrid: (quantizeGrid) => set({ quantizeGrid }),
  setScaleLock: (scaleLock) => set({ scaleLock }),
  setFoldToScale: (foldToScale) => set({ foldToScale }),
  setArpSettings: (patch) =>
    set((state) => ({ arpSettings: { ...state.arpSettings, ...patch } })),
  setNoteRepeatEnabled: (noteRepeatEnabled) => set({ noteRepeatEnabled }),
  setNoteRepeatRate: (noteRepeatRate) => set({ noteRepeatRate }),
  setQwertyOctave: (oct) => set({ qwertyOctave: Math.max(2, Math.min(6, oct)) }),

  togglePlay: async () => {
    const { isPlaying, isRecording, countInBeat, project } = get();
    if (countInBeat !== null) {
      audioEngine.cancelCountIn();
      set({ countInBeat: null });
      return;
    }
    if (isPlaying) {
      audioEngine.pause();
      set({ isPlaying: false });
    } else {
      if (isRecording) {
        const beatsPerBar = getBeatsPerBar(project.timeSignature);
        const completed = await audioEngine.playCountIn(project.bpm, beatsPerBar, (b) => {
          set({ countInBeat: b });
        });
        if (!completed) {
          set({ countInBeat: null });
          return;
        }
      }
      const latest = get();
      await audioEngine.play(latest.project, latest.getActiveSection());
      set({ isPlaying: true, audioUnlocked: true, countInBeat: null });
    }
  },

  pausePlayback: () => {
    if (get().countInBeat !== null) {
      audioEngine.cancelCountIn();
      set({ countInBeat: null });
      return;
    }
    if (!get().isPlaying) return;
    audioEngine.pause();
    set({ isPlaying: false, countInBeat: null });
  },

  stopPlayback: () => {
    audioEngine.setSequenceMode(false);
    audioEngine.stop();
    set({ isPlaying: false, isRecording: false, sequencePlayIndex: null, countInBeat: null });
  },

  toggleRecord: () => {
    const { isRecording, isPlaying, countInBeat } = get();
    if (!isRecording) {
      set({ isRecording: true });
      if (!isPlaying && countInBeat === null) {
        void get().togglePlay();
      }
    } else {
      if (countInBeat !== null) {
        audioEngine.cancelCountIn();
      }
      set({ isRecording: false, countInBeat: null });
    }
  },
  toggleMetronome: () =>
    set((s) => {
      const next = !s.metronomeEnabled;
      audioEngine.setMetronomeEnabled(next);
      return { metronomeEnabled: next };
    }),
  markAudioUnlocked: () => set({ audioUnlocked: true }),

  setMasterVolume: (volumeDb) => {
    const clamped = Math.max(-40, Math.min(4, Math.round(volumeDb)));
    const nextMuted = clamped <= -40;
    audioEngine.setMasterVolume(clamped, nextMuted);
    set({ masterVolumeDb: clamped, masterMuted: nextMuted });
  },

  toggleMasterMute: () => {
    const { masterVolumeDb, masterMuted } = get();
    const nextMuted = !masterMuted;
    const nextDb = !nextMuted && masterVolumeDb <= -40 ? -6 : masterVolumeDb;
    audioEngine.setMasterVolume(nextDb, nextMuted);
    set({ masterMuted: nextMuted, masterVolumeDb: nextDb });
  },

  setBarChord: (bar, chord) => {
    const prev = get().project;
    const nextProject = updateActiveSection(prev, (sec) => ({
      ...sec,
      chords: sec.chords.map((c) => (c.bar === bar ? { ...chord, bar } : c)),
    }));
    saveProjectToStorage(nextProject);
    set((state) => ({
      project: nextProject,
      undoStack: [...state.undoStack.slice(-19), state.project.sections],
    }));
  },

  autoFillStemFromChords: (stemId, style = 'balanced') => {
    const prev = get().project;
    const nextProject = updateActiveSection(prev, (sec) => {
      const stem = sec.stems[stemId];
      if (!stem) return sec;
      const generated = generateStemPatternForChords(
        stemId,
        sec.chords,
        sec.bars,
        prev.timeSignature,
        sec.root,
        sec.scaleId,
        style,
        getStemRole(stem),
      );
      return {
        ...sec,
        stems: {
          ...sec.stems,
          [stemId]: { ...stem, notes: generated },
        },
      };
    });
    saveProjectToStorage(nextProject);
    set((state) => ({
      project: nextProject,
      selectedNoteIds: [],
      undoStack: [...state.undoStack.slice(-19), state.project.sections],
    }));
    syncAudio(nextProject);
  },

  fillSectionWithArp: (stemId, baseOctave) => {
    const { project: prev, quantizeGrid, arpSettings } = get();
    const nextProject = updateActiveSection(prev, (sec) => {
      const stem = sec.stems[stemId];
      if (!stem || stem.isDrum) return sec;
      const role = getStemRole(stem);
      const defaultOct = role === 'bass' ? 2 : role === 'pad' || role === 'voices' ? 3 : 4;
      const oct = baseOctave ?? defaultOct;
      const generated = generateSectionArpNotes(
        sec.chords,
        sec.bars,
        prev.timeSignature,
        quantizeGrid,
        arpSettings,
        oct,
      );
      return {
        ...sec,
        stems: {
          ...sec.stems,
          [stemId]: { ...sec.stems[stemId], notes: generated },
        },
      };
    });
    saveProjectToStorage(nextProject);
    set((state) => ({
      project: nextProject,
      selectedNoteIds: [],
      undoStack: [...state.undoStack.slice(-19), state.project.sections],
    }));
    syncAudio(nextProject);
  },

  clearStemNotes: (stemId) => {
    const prev = get().project;
    const nextProject = updateActiveSection(prev, (sec) => ({
      ...sec,
      stems: {
        ...sec.stems,
        [stemId]: { ...sec.stems[stemId], notes: [] },
      },
    }));
    saveProjectToStorage(nextProject);
    set((state) => ({
      project: nextProject,
      selectedNoteIds: [],
      undoStack: [...state.undoStack.slice(-19), state.project.sections],
    }));
    syncAudio(nextProject);
  },

  chopNotes: (stemId, noteIds, sliceBeats) => {
    const prev = get().project;
    const sec = get().getActiveSection();
    const stem = sec.stems[stemId];
    if (!stem || stem.notes.length === 0) return;

    const targetSet = noteIds && noteIds.length > 0 ? new Set(noteIds) : null;
    const step = Math.max(0.125, sliceBeats);
    let didChop = false;
    const newSelectedIds: string[] = [];
    const nextNotes: MidiNote[] = [];

    for (const note of stem.notes) {
      if (targetSet && !targetSet.has(note.id)) {
        nextNotes.push(note);
        continue;
      }

      if (note.durationBeats > step + 0.01) {
        // Slice long note into rhythmic grid chunks
        didChop = true;
        let offset = 0;
        while (offset < note.durationBeats - 0.01) {
          const pieceDur = Math.min(step, note.durationBeats - offset);
          if (pieceDur < 0.05) break;
          const id = createNoteId('chp');
          nextNotes.push({
            id,
            midi: note.midi,
            startBeat: Number((note.startBeat + offset).toFixed(4)),
            durationBeats: Number(pieceDur.toFixed(4)),
            velocity: note.velocity,
          });
          if (targetSet) newSelectedIds.push(id);
          offset += step;
        }
      } else if (note.durationBeats >= 0.25) {
        // Already <= grid step: halve it cleanly (down to 1/32 = 0.125 beats)
        didChop = true;
        const half = Number((note.durationBeats / 2).toFixed(4));
        const idA = createNoteId('chp');
        const idB = createNoteId('chp');
        nextNotes.push(
          {
            id: idA,
            midi: note.midi,
            startBeat: note.startBeat,
            durationBeats: half,
            velocity: note.velocity,
          },
          {
            id: idB,
            midi: note.midi,
            startBeat: Number((note.startBeat + half).toFixed(4)),
            durationBeats: half,
            velocity: note.velocity,
          },
        );
        if (targetSet) newSelectedIds.push(idA, idB);
      } else {
        nextNotes.push(note);
        if (targetSet) newSelectedIds.push(note.id);
      }
    }

    if (!didChop) return;

    const nextProject = updateActiveSection(prev, (s) => ({
      ...s,
      stems: {
        ...s.stems,
        [stemId]: { ...s.stems[stemId], notes: nextNotes },
      },
    }));
    saveProjectToStorage(nextProject);
    set((state) => ({
      project: nextProject,
      selectedNoteIds: targetSet ? newSelectedIds : state.selectedNoteIds,
      undoStack: [...state.undoStack.slice(-19), state.project.sections],
    }));
    syncAudio(nextProject);
  },

  duplicateNotes: (stemId, noteIds) => {
    if (noteIds.length === 0) return;
    const prev = get().project;
    const sec = get().getActiveSection();
    const stem = sec.stems[stemId];
    if (!stem) return;
    const idSet = new Set(noteIds);
    const selected = stem.notes.filter((n) => idSet.has(n.id));
    if (selected.length === 0) return;

    const beatsPerBar = getBeatsPerBar(prev.timeSignature);
    const totalBeats = sec.bars * beatsPerBar;
    const minStart = Math.min(...selected.map((n) => n.startBeat));
    const maxEnd = Math.max(...selected.map((n) => n.startBeat + n.durationBeats));
    // Shift by whole bars spanned by the selection so leading & trailing silence/rests stay intact
    const startBar = Math.floor(minStart / beatsPerBar);
    const endBar = Math.floor(Math.max(minStart, maxEnd - 0.001) / beatsPerBar);
    const shiftBeats = (endBar - startBar + 1) * beatsPerBar;

    const copies: MidiNote[] = [];
    for (const n of selected) {
      const nextStart = n.startBeat + shiftBeats;
      if (nextStart >= totalBeats) continue;
      copies.push({
        ...n,
        id: createNoteId('dup'),
        startBeat: nextStart,
        durationBeats: Math.min(n.durationBeats, totalBeats - nextStart),
      });
    }
    if (copies.length === 0) return;

    const nextProject = updateActiveSection(prev, (s) => ({
      ...s,
      stems: {
        ...s.stems,
        [stemId]: {
          ...s.stems[stemId],
          notes: [...s.stems[stemId].notes, ...copies],
        },
      },
    }));
    saveProjectToStorage(nextProject);
    set((state) => ({
      project: nextProject,
      selectedNoteIds: copies.map((c) => c.id),
      undoStack: [...state.undoStack.slice(-19), state.project.sections],
    }));
    syncAudio(nextProject);
  },

  copyBarToAllBars: (stemId, sourceBar = 0) => {
    const prev = get().project;
    const sec = get().getActiveSection();
    const stem = sec.stems[stemId];
    if (!stem || sec.bars <= 1) return;

    const beatsPerBar = getBeatsPerBar(prev.timeSignature);
    const barStart = sourceBar * beatsPerBar;
    const barEnd = barStart + beatsPerBar;
    const sourceNotes = stem.notes.filter(
      (n) => n.startBeat >= barStart && n.startBeat < barEnd,
    );
    if (sourceNotes.length === 0) return;

    const repeated: MidiNote[] = [];
    for (let bar = 0; bar < sec.bars; bar++) {
      const targetBarStart = bar * beatsPerBar;
      for (const n of sourceNotes) {
        const offsetInBar = n.startBeat - barStart;
        repeated.push({
          ...n,
          id: bar === sourceBar ? n.id : createNoteId('bar'),
          startBeat: targetBarStart + offsetInBar,
          durationBeats: Math.min(n.durationBeats, beatsPerBar - offsetInBar),
        });
      }
    }

    const nextProject = updateActiveSection(prev, (s) => ({
      ...s,
      stems: {
        ...s.stems,
        [stemId]: { ...s.stems[stemId], notes: repeated },
      },
    }));
    saveProjectToStorage(nextProject);
    set((state) => ({
      project: nextProject,
      selectedNoteIds: [],
      undoStack: [...state.undoStack.slice(-19), state.project.sections],
    }));
    syncAudio(nextProject);
  },

  applyDynamicsPreset: (stemId, noteIds, preset) => {
    const prev = get().project;
    const sec = get().getActiveSection();
    const stem = sec.stems[stemId];
    if (!stem || stem.notes.length === 0) return;

    const targetSet = noteIds && noteIds.length > 0 ? new Set(noteIds) : null;
    const targets = stem.notes.filter((n) => !targetSet || targetSet.has(n.id));
    if (targets.length === 0) return;

    const beatsPerBar = getBeatsPerBar(prev.timeSignature);
    // Compute time span for Ramp Up / Fade Out curves
    const minBeat = Math.min(...targets.map((n) => n.startBeat));
    const maxBeat = Math.max(...targets.map((n) => n.startBeat));
    const span = Math.max(0.001, maxBeat - minBeat);

    const updatedNotes = stem.notes.map((n) => {
      if (targetSet && !targetSet.has(n.id)) return n;

      let nextVel = n.velocity;
      if (preset === 'humanize') {
        // Noticeable organic ±28% push-and-pull around current velocity
        const base = Math.max(0.42, Math.min(0.86, n.velocity));
        const jitter = (Math.random() * 2 - 1) * 0.28;
        nextVel = Math.max(0.2, Math.min(0.98, base + jitter));
      } else if (preset === 'accent_groove') {
        const beatInBar = ((n.startBeat % beatsPerBar) + beatsPerBar) % beatsPerBar;
        const distToBar = Math.min(beatInBar, beatsPerBar - beatInBar);
        const distToQuarter = Math.min(beatInBar % 1, 1 - (beatInBar % 1));
        const distToEighth = Math.min(beatInBar % 0.5, 0.5 - (beatInBar % 0.5));
        if (distToBar < 0.05) {
          nextVel = 0.98; // Strong Beat 1 accent
        } else if (distToQuarter < 0.05) {
          nextVel = 0.78; // Quarter-note pulse / backbeat
        } else if (distToEighth < 0.05) {
          nextVel = 0.38; // Soft 8th off-beat
        } else {
          nextVel = 0.18; // True ghost 16th hit (-14 dB contrast)
        }
      } else if (preset === 'ramp_up') {
        const t = targets.length === 1 ? 1 : (n.startBeat - minBeat) / span;
        nextVel = 0.15 + Math.pow(t, 1.35) * 0.83;
      } else if (preset === 'fade_out') {
        const t = targets.length === 1 ? 0.25 : (n.startBeat - minBeat) / span;
        nextVel = 0.98 - Math.pow(t, 1.15) * 0.84;
      } else if (preset === 'reset') {
        nextVel = 0.85;
      }

      return { ...n, velocity: Math.round(nextVel * 100) / 100 };
    });

    const nextProject = updateActiveSection(prev, (s) => ({
      ...s,
      stems: {
        ...s.stems,
        [stemId]: { ...s.stems[stemId], notes: updatedNotes },
      },
    }));
    saveProjectToStorage(nextProject);
    set((state) => ({
      project: nextProject,
      undoStack: [...state.undoStack.slice(-19), state.project.sections],
    }));
    syncAudio(nextProject);
  },

  setSectionSwing: (swing) => {
    const clamped = Math.round(Math.max(0, Math.min(0.6, swing)) * 100) / 100;
    const prev = get().project;
    const nextProject = updateActiveSection(prev, (s) => ({
      ...s,
      swing: clamped,
    }));
    saveProjectToStorage(nextProject);
    set({ project: nextProject });
    syncAudio(nextProject);
  },

  setNotesVelocityBatch: (stemId, updates, commit = false) => {
    if (updates.length === 0) return;
    const prev = get().project;
    const map = new Map(
      updates.map((u) => [u.id, Math.round(Math.max(0.1, Math.min(1, u.velocity)) * 100) / 100]),
    );
    const nextProject = updateActiveSection(prev, (s) => {
      const stem = s.stems[stemId];
      if (!stem) return s;
      return {
        ...s,
        stems: {
          ...s.stems,
          [stemId]: {
            ...stem,
            notes: stem.notes.map((n) => (map.has(n.id) ? { ...n, velocity: map.get(n.id)! } : n)),
          },
        },
      };
    });
    if (commit) {
      saveProjectToStorage(nextProject);
      set((state) => ({
        project: nextProject,
        undoStack: [...state.undoStack.slice(-19), state.project.sections],
      }));
    } else {
      set({ project: nextProject });
    }
    syncAudio(nextProject);
  },

  snapOffKeyNotes: (stemId) => {
    const prev = get().project;
    const sec = get().getActiveSection();
    const stem = sec.stems[stemId];
    if (!stem || stem.isDrum) return;

    const hasOffKey = stem.notes.some((n) => !isPitchInScale(n.midi, sec.root, sec.scaleId));
    if (!hasOffKey) return;

    const nextProject = updateActiveSection(prev, (s) => ({
      ...s,
      stems: {
        ...s.stems,
        [stemId]: {
          ...s.stems[stemId],
          notes: s.stems[stemId].notes.map((n) => ({
            ...n,
            midi: snapMidiToScale(n.midi, s.root, s.scaleId),
          })),
        },
      },
    }));
    saveProjectToStorage(nextProject);
    set((state) => ({
      project: nextProject,
      undoStack: [...state.undoStack.slice(-19), state.project.sections],
    }));
    syncAudio(nextProject);
  },

  setStemInstrument: (stemId, instrumentId, applyToAllStates = false) => {
    const prev = get().project;
    const nextProject: DawProject = applyToAllStates
      ? {
          ...prev,
          sections: prev.sections.map((sec) => ({
            ...sec,
            stems: {
              ...sec.stems,
              [stemId]: { ...sec.stems[stemId], instrumentId },
            },
          })),
        }
      : updateActiveSection(prev, (sec) => ({
          ...sec,
          stems: {
            ...sec.stems,
            [stemId]: { ...sec.stems[stemId], instrumentId },
          },
        }));
    saveProjectToStorage(nextProject);
    set({ project: nextProject });
    syncAudio(nextProject);
  },

  setStemVolume: (stemId, volumeDb) => {
    const prev = get().project;
    const nextProject = updateActiveSection(prev, (sec) => ({
      ...sec,
      stems: {
        ...sec.stems,
        [stemId]: { ...sec.stems[stemId], volumeDb },
      },
    }));
    saveProjectToStorage(nextProject);
    set({ project: nextProject });
    syncMixer(nextProject);
  },

  setStemTone: (stemId, tone, applyToAllStates = false) => {
    const prev = get().project;
    const cleanedTone =
      tone &&
      (tone.attackSec !== undefined ||
        tone.releaseSec !== undefined ||
        (tone.reverbWet !== undefined && tone.reverbWet > 0))
        ? { ...tone }
        : undefined;
    const nextProject: DawProject = applyToAllStates
      ? {
          ...prev,
          sections: prev.sections.map((sec) => ({
            ...sec,
            stems: {
              ...sec.stems,
              [stemId]: { ...sec.stems[stemId], tone: cleanedTone },
            },
          })),
        }
      : updateActiveSection(prev, (sec) => ({
          ...sec,
          stems: {
            ...sec.stems,
            [stemId]: { ...sec.stems[stemId], tone: cleanedTone },
          },
        }));
    saveProjectToStorage(nextProject);
    set({ project: nextProject });
    syncMixer(nextProject);
  },

  setStemIntensityRange: (stemId, intensityMin, intensityMax = 1.0) => {
    const clampedMin = Math.max(0, Math.min(0.95, intensityMin));
    const clampedMax = Math.max(clampedMin + 0.05, Math.min(1, intensityMax));
    const prev = get().project;
    const nextProject = updateActiveSection(prev, (sec) => ({
      ...sec,
      stems: {
        ...sec.stems,
        [stemId]: {
          ...sec.stems[stemId],
          intensityMin: clampedMin,
          intensityMax: clampedMax,
        },
      },
    }));
    saveProjectToStorage(nextProject);
    set({ project: nextProject });
    syncMixer(nextProject);
  },

  toggleStemMute: (stemId) => {
    const prev = get().project;
    const nextProject = updateActiveSection(prev, (sec) => {
      const target = sec.stems[stemId];
      const nextMuted = !target.muted;
      return {
        ...sec,
        stems: {
          ...sec.stems,
          [stemId]: {
            ...target,
            muted: nextMuted,
            solo: nextMuted ? false : target.solo,
          },
        },
      };
    });
    saveProjectToStorage(nextProject);
    set({ project: nextProject });
    syncMixer(nextProject);
  },

  toggleStemSolo: (stemId) => {
    const prev = get().project;
    const nextProject = updateActiveSection(prev, (sec) => {
      const target = sec.stems[stemId];
      const nextSolo = !target.solo;
      return {
        ...sec,
        stems: {
          ...sec.stems,
          [stemId]: {
            ...target,
            solo: nextSolo,
            muted: nextSolo ? false : target.muted,
          },
        },
      };
    });
    saveProjectToStorage(nextProject);
    set({ project: nextProject });
    syncMixer(nextProject);
  },

  addCustomStem: (config) => {
    const prev = get().project;
    const baseSec = get().getActiveSection();
    const existingCount = getSectionStemIds(baseSec).length;
    const numPrefix = String(existingCount + 1).padStart(2, '0');
    const slug = config.name
      .trim()
      .replace(/[^a-zA-Z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '') || 'Layer';
    const stemId: StemId = `custom_stem:${numPrefix}_${slug}_${Date.now().toString(36).slice(-4)}`;

    const nextProject: DawProject = {
      ...prev,
      sections: prev.sections.map((sec) => ({
        ...sec,
        stems: {
          ...sec.stems,
          [stemId]: {
            id: stemId,
            name: config.name.trim() || 'Custom Layer',
            shortLabel: config.shortLabel.trim() || config.name.slice(0, 8),
            color: config.color,
            instrumentId: config.instrumentId,
            volumeDb: config.isDrum ? -2 : -5,
            muted: false,
            solo: false,
            intensityMin: 0,
            intensityMax: 1,
            isDrum: config.isDrum,
            role: config.role,
            tone: config.tone ? { ...config.tone } : undefined,
            notes: [],
          },
        },
      })),
    };

    saveProjectToStorage(nextProject);
    set((state) => ({
      project: nextProject,
      activeStemId: stemId,
      selectedNoteIds: [],
      tool: config.isDrum && state.tool === 'arp' ? 'pen' : state.tool,
      undoStack: [...state.undoStack.slice(-19), state.project.sections],
    }));
    syncAudio(nextProject);
  },

  removeCustomStem: (stemId) => {
    if (!isCustomStemId(stemId)) return;
    const prev = get().project;
    audioEngine.disposeStemVoice(stemId);
    const nextProject: DawProject = {
      ...prev,
      sections: prev.sections.map((sec) => {
        const nextStems = { ...sec.stems };
        delete nextStems[stemId];
        return { ...sec, stems: nextStems };
      }),
    };
    saveProjectToStorage(nextProject);
    set((state) => ({
      project: nextProject,
      activeStemId: state.activeStemId === stemId ? '05_Lead_Melody' : state.activeStemId,
      selectedNoteIds: state.activeStemId === stemId ? [] : state.selectedNoteIds,
      undoStack: [...state.undoStack.slice(-19), state.project.sections],
    }));
    syncAudio(nextProject);
  },

  renameStem: (stemId, name) => {
    const trimmed = name.trim();
    if (!trimmed) return;
    const prev = get().project;
    const shortLabel = trimmed.length <= 10 ? trimmed : trimmed.slice(0, 9) + '…';
    const nextProject: DawProject = {
      ...prev,
      sections: prev.sections.map((sec) => {
        const target = sec.stems[stemId];
        if (!target) return sec;
        return {
          ...sec,
          stems: {
            ...sec.stems,
            [stemId]: { ...target, name: trimmed, shortLabel },
          },
        };
      }),
    };
    saveProjectToStorage(nextProject);
    set({ project: nextProject });
  },

  addNotes: (stemId, newNotes, suppressCurrentPass = false) => {
    if (newNotes.length === 0) return [];
    const prev = get().project;
    const totalBeats = get().getActiveSection().bars * getBeatsPerBar(prev.timeSignature);
    const stamped: MidiNote[] = newNotes
      .filter((n) => n.startBeat >= 0 && n.startBeat < totalBeats)
      .map((n) => ({ ...n, id: createNoteId('n') }));

    let createdIds: string[] = [];
    const nextProject = updateActiveSection(prev, (sec) => {
      const existing = sec.stems[stemId].notes;
      // Avoid exact duplicate note at same pitch & startBeat
      const filtered = stamped.filter(
        (sn) =>
          !existing.some(
            (ex) => ex.midi === sn.midi && Math.abs(ex.startBeat - sn.startBeat) < 0.05,
          ),
      );
      createdIds = filtered.map((n) => n.id);
      return {
        ...sec,
        stems: {
          ...sec.stems,
          [stemId]: { ...sec.stems[stemId], notes: [...existing, ...filtered] },
        },
      };
    });
    saveProjectToStorage(nextProject);
    set((state) => ({
      project: nextProject,
      undoStack: [...state.undoStack.slice(-19), state.project.sections],
    }));
    if (get().isPlaying && (get().isRecording || suppressCurrentPass) && createdIds.length > 0) {
      const suppressSec = suppressCurrentPass
        ? Math.max(0.6, (60 / prev.bpm) * Math.max(get().quantizeGrid, 1))
        : Math.max(0.35, (60 / prev.bpm) * get().quantizeGrid * 0.75);
      audioEngine.suppressNotesForCurrentPass(createdIds, suppressSec);
    }
    syncAudio(nextProject);
    return createdIds;
  },

  updateNote: (stemId, noteId, patch, commit = true) => {
    const prev = get().project;
    const nextProject = updateActiveSection(prev, (sec) => ({
      ...sec,
      stems: {
        ...sec.stems,
        [stemId]: {
          ...sec.stems[stemId],
          notes: sec.stems[stemId].notes.map((n) => (n.id === noteId ? { ...n, ...patch } : n)),
        },
      },
    }));
    set({ project: nextProject });
    if (commit) {
      saveProjectToStorage(nextProject);
      syncAudio(nextProject);
    }
  },

  moveNotesBatch: (stemId, updates, commit = true) => {
    if (updates.length === 0) return;
    const updateMap = new Map(updates.map((u) => [u.id, u]));
    const prev = get().project;
    const nextProject = updateActiveSection(prev, (sec) => ({
      ...sec,
      stems: {
        ...sec.stems,
        [stemId]: {
          ...sec.stems[stemId],
          notes: sec.stems[stemId].notes.map((n) => {
            const u = updateMap.get(n.id);
            return u ? { ...n, startBeat: u.startBeat, midi: u.midi } : n;
          }),
        },
      },
    }));
    set({ project: nextProject });
    if (commit) {
      saveProjectToStorage(nextProject);
      syncAudio(nextProject);
    }
  },

  pushUndoSnapshot: () =>
    set((state) => ({
      undoStack: [...state.undoStack.slice(-19), state.project.sections],
    })),

  commitProjectChanges: () => {
    const project = get().project;
    saveProjectToStorage(project);
    syncAudio(project);
  },

  removeNote: (stemId, noteId) => {
    const prev = get().project;
    const nextProject = updateActiveSection(prev, (sec) => ({
      ...sec,
      stems: {
        ...sec.stems,
        [stemId]: {
          ...sec.stems[stemId],
          notes: sec.stems[stemId].notes.filter((n) => n.id !== noteId),
        },
      },
    }));
    saveProjectToStorage(nextProject);
    set((state) => ({
      project: nextProject,
      selectedNoteIds: state.selectedNoteIds.filter((id) => id !== noteId),
      undoStack: [...state.undoStack.slice(-19), state.project.sections],
    }));
    syncAudio(nextProject);
  },

  removeNotes: (stemId, noteIds) => {
    if (noteIds.length === 0) return;
    const toRemove = new Set(noteIds);
    const prev = get().project;
    const nextProject = updateActiveSection(prev, (sec) => ({
      ...sec,
      stems: {
        ...sec.stems,
        [stemId]: {
          ...sec.stems[stemId],
          notes: sec.stems[stemId].notes.filter((n) => !toRemove.has(n.id)),
        },
      },
    }));
    saveProjectToStorage(nextProject);
    set((state) => ({
      project: nextProject,
      selectedNoteIds: state.selectedNoteIds.filter((id) => !toRemove.has(id)),
      undoStack: [...state.undoStack.slice(-19), state.project.sections],
    }));
    syncAudio(nextProject);
  },

  setSelectedNoteIds: (selectedNoteIds) => set({ selectedNoteIds }),

  shiftNotesPitch: (stemId, noteIds, delta, mode) => {
    if (delta === 0) return;
    const prev = get().project;
    const activeSec = get().getActiveSection();
    const stem = activeSec.stems[stemId];
    if (!stem || stem.notes.length === 0) return;

    const targetSet = noteIds && noteIds.length > 0 ? new Set(noteIds) : null;
    const drumMidis = DRUM_LANES.map((l) => l.midi);

    const nextProject = updateActiveSection(prev, (sec) => ({
      ...sec,
      stems: {
        ...sec.stems,
        [stemId]: {
          ...sec.stems[stemId],
          notes: sec.stems[stemId].notes.map((n) => {
            if (targetSet && !targetSet.has(n.id)) return n;
            if (stem.isDrum) {
              const curIdx = drumMidis.indexOf(n.midi);
              if (curIdx === -1) return n;
              // Visual up (delta > 0) moves toward lane 0; visual down (delta < 0) moves toward last lane
              const step = delta > 0 ? -1 : 1;
              const nextIdx = Math.max(0, Math.min(drumMidis.length - 1, curIdx + step));
              return { ...n, midi: drumMidis[nextIdx] };
            }
            const nextMidi =
              mode === 'scale'
                ? shiftMidiByScaleSteps(n.midi, sec.root, sec.scaleId, delta, 36, 84)
                : Math.max(36, Math.min(84, n.midi + delta));
            return { ...n, midi: nextMidi };
          }),
        },
      },
    }));
    saveProjectToStorage(nextProject);
    set((state) => ({
      project: nextProject,
      undoStack: [...state.undoStack.slice(-19), state.project.sections],
    }));
    syncAudio(nextProject);
  },

  undo: () => {
    const { undoStack, project, activeStemId } = get();
    if (undoStack.length === 0) return;
    const previousSections = undoStack[undoStack.length - 1];
    const nextProject = { ...project, sections: previousSections };
    const nextActiveSec =
      nextProject.sections.find((s) => s.id === nextProject.activeSectionId) ??
      nextProject.sections[0];
    const nextActiveStemId: StemId = nextActiveSec?.stems[activeStemId]
      ? activeStemId
      : '05_Lead_Melody';
    saveProjectToStorage(nextProject);
    set({
      project: nextProject,
      activeStemId: nextActiveStemId,
      undoStack: undoStack.slice(0, -1),
    });
    syncAudio(nextProject);
  },

  addLiveMidi: (midi) =>
    set((s) =>
      s.activeLiveMidis.includes(midi) ? s : { activeLiveMidis: [...s.activeLiveMidis, midi] },
    ),

  removeLiveMidi: (midi) =>
    set((s) => ({ activeLiveMidis: s.activeLiveMidis.filter((m) => m !== midi) })),

  setMidiStatus: (midiSupported, midiDevices) => set({ midiSupported, midiDevices }),
  setSelectedMidiDeviceId: (selectedMidiDeviceId) => set({ selectedMidiDeviceId }),
}));

// Wire automatic Song Sequence, Intro -> Next Section, and Outro -> Stop flow transitions
audioEngine.setAutoFlowHandler((action, exactTime) => {
  const state = useDawStore.getState();
  if (!state.isPlaying) return;

  if (action === '__sequence_next__') {
    const validIds = new Set(state.project.sections.map((s) => s.id));
    const seq = (state.project.songSequence ?? []).filter((id) => validIds.has(id));
    const curIdx = state.sequencePlayIndex ?? 0;
    let nextIdx = curIdx + 1;
    if (nextIdx >= seq.length) {
      if (state.project.loopSequence && seq.length > 0) {
        nextIdx = 0;
      } else {
        audioEngine.scheduleUiAt(exactTime, () => {
          if (useDawStore.getState().isPlaying) {
            useDawStore.getState().stopPlayback();
          }
        });
        return;
      }
    }
    const target = state.project.sections.find((s) => s.id === seq[nextIdx]);
    if (!target) {
      audioEngine.scheduleUiAt(exactTime, () => {
        useDawStore.getState().stopPlayback();
      });
      return;
    }
    const nextProject = { ...state.project, activeSectionId: target.id };
    audioEngine.jumpToSectionStart(nextProject, target, exactTime);
    audioEngine.scheduleUiAt(exactTime, () => {
      if (!useDawStore.getState().isPlaying) return;
      saveProjectToStorage(nextProject);
      useDawStore.setState({
        project: nextProject,
        sequencePlayIndex: nextIdx,
        selectedNoteIds: [],
      });
    });
    return;
  }

  if (action === 'stop') {
    audioEngine.scheduleUiAt(exactTime, () => {
      if (useDawStore.getState().isPlaying) {
        useDawStore.getState().stopPlayback();
      }
    });
    return;
  }
  const target = state.project.sections.find((s) => s.id === action);
  if (!target) {
    audioEngine.scheduleUiAt(exactTime, () => {
      useDawStore.getState().stopPlayback();
    });
    return;
  }
  const nextProject = { ...state.project, activeSectionId: target.id };
  // Schedule next section's audio FIRST at the exact sample boundary (zero gap, no missed beat 1.1)
  audioEngine.jumpToSectionStart(nextProject, target, exactTime);
  // Sync UI tab & storage right when the audio boundary hits the speakers
  audioEngine.scheduleUiAt(exactTime, () => {
    if (!useDawStore.getState().isPlaying) return;
    saveProjectToStorage(nextProject);
    useDawStore.setState({ project: nextProject, selectedNoteIds: [] });
  });
});
