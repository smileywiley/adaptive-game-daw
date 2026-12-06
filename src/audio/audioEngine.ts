import * as Tone from 'tone';
import {
  DawProject,
  getSectionStemIds,
  InstrumentPresetId,
  MidiNote,
  SongSection,
  StemId,
  StemTrack,
  TimeSignature,
  TransitionQuantization,
} from '../types/daw';
import { applySwingToBeat, getBeatsPerBar, getChordMidiVoicing, midiToNoteName } from '../theory/musicTheory';
import {
  computeBeatsUntilTransition,
  computeStemIntensityGain,
  gainToDbOffset,
} from '../adaptive/adaptiveLogic';
import { createInstrumentVoice, SynthVoiceWrapper } from './synthBank';
import { CustomInstrumentEntry } from './customInstruments';

export interface TransitionStatus {
  pendingSectionId: string;
  pendingSectionName: string;
  beatsRemaining: number;
  inFillBridge: boolean;
}

/**
 * Singleton Web Audio / Tone.js engine.
 * Supports vertical intensity crossfading, quantized horizontal section transitions
 * with optional 1-bar fill bridges, and one-shot stinger playback.
 */
class DawAudioEngine {
  private initialized = false;
  private masterLimiter: Tone.Limiter | null = null;
  private masterGain: Tone.Volume | null = null;
  private loopDuckBus: Tone.Volume | null = null;
  private duckRestoreTimer: number | null = null;
  private voices: Partial<Record<StemId, SynthVoiceWrapper>> = {};
  private stingerVoices: Partial<Record<StemId, SynthVoiceWrapper>> = {};
  private previewVoice: Tone.PolySynth | null = null;
  private metronomeVoice: Tone.Synth | null = null;
  private metronomeEnabled = false;
  private countInTimers: number[] = [];
  private countInResolve: ((completed: boolean) => void) | null = null;
  private suppressedNoteIds = new Map<string, number>();
  private liveNoteTokens = new Map<string, number>();
  private liveNoteSeq = 0;
  private scheduledEventIds: number[] = [];
  private loopBeats = 16;
  private currentBpm = 110;
  private currentBeatsPerBar = 4;
  private seekBeat = 0;
  private masterVolumeDb = -2;
  private masterMuted = false;

  // Adaptive vertical intensity (null = simulator off, 0..1 = active vertical layering)
  private simulationIntensity: number | null = null;

  // Auto-flow handler for Intro -> Next Section, Outro -> Stop, or Song Sequence steps
  private autoFlowHandler: ((action: 'stop' | string, exactTime?: number) => void) | null = null;
  private sequenceMode = false;
  private playheadListeners = new Set<() => void>();

  subscribePlayheadChange(fn: () => void): () => void {
    this.playheadListeners.add(fn);
    return () => {
      this.playheadListeners.delete(fn);
    };
  }

  private notifyPlayheadChange(): void {
    this.playheadListeners.forEach((fn) => fn());
  }

  setAutoFlowHandler(handler: ((action: 'stop' | string, exactTime?: number) => void) | null): void {
    this.autoFlowHandler = handler;
  }

  setSequenceMode(enabled: boolean): void {
    this.sequenceMode = enabled;
  }

  setMetronomeEnabled(enabled: boolean): void {
    this.metronomeEnabled = enabled;
  }

  /** Suppresses newly live-recorded notes on the current pass so forward quantization never double-triggers them. */
  suppressNotesForCurrentPass(noteIds: string[], durationSec: number): void {
    const until = Tone.now() + Math.max(0.25, durationSec);
    for (const id of noteIds) {
      this.suppressedNoteIds.set(id, until);
    }
  }

  // Pending horizontal transition state
  private pendingTransition: {
    targetSectionId: string;
    targetSectionName: string;
    targetTimeMs: number;
    timerId: number;
    inFillBridge: boolean;
  } | null = null;

  private ensureMasterBus(): Tone.Volume {
    if (!this.initialized || !this.masterGain) {
      this.masterLimiter = new Tone.Limiter(-1.5).toDestination();
      const compressor = new Tone.Compressor({
        threshold: -14,
        ratio: 3,
        attack: 0.01,
        release: 0.15,
      }).connect(this.masterLimiter);
      this.masterGain = new Tone.Volume(this.masterVolumeDb).connect(compressor);
      this.masterGain.mute = this.masterMuted;
      this.loopDuckBus = new Tone.Volume(0).connect(this.masterGain);
      this.initialized = true;
    }
    return this.masterGain;
  }

  private ensureLoopDuckBus(): Tone.Volume {
    this.ensureMasterBus();
    if (!this.loopDuckBus) {
      this.loopDuckBus = new Tone.Volume(0).connect(this.ensureMasterBus());
    }
    return this.loopDuckBus;
  }

  private clearDuckTimer(): void {
    if (this.duckRestoreTimer !== null) {
      window.clearTimeout(this.duckRestoreTimer);
      this.duckRestoreTimer = null;
    }
  }

  setMasterVolume(volumeDb: number, muted: boolean): void {
    this.masterVolumeDb = volumeDb;
    this.masterMuted = muted;
    if (!this.masterGain) return;
    if (muted || volumeDb <= -40) {
      this.masterGain.mute = true;
    } else {
      this.masterGain.mute = false;
      this.masterGain.volume.rampTo(volumeDb, 0.03);
    }
  }

  async ensureStarted(): Promise<boolean> {
    if (Tone.getContext().state !== 'running') {
      await Tone.start();
    }
    this.ensureMasterBus();
    return Tone.getContext().state === 'running';
  }

  isContextRunning(): boolean {
    return Tone.getContext().state === 'running';
  }

  private getOrCreateVoice(stemId: StemId, presetId: InstrumentPresetId): SynthVoiceWrapper {
    const loopBus = this.ensureLoopDuckBus();
    const existing = this.voices[stemId];
    if (existing && existing.presetId === presetId) {
      return existing;
    }
    if (existing) {
      existing.releaseAll();
      existing.dispose();
    }
    const voice = createInstrumentVoice(presetId, loopBus);
    this.voices[stemId] = voice;
    return voice;
  }

  /** Dedicated one-shot voice pool for Stingers & 1-Bar Fill Bridges (never muted by loop mixer). */
  private getOrCreateStingerVoice(stemId: StemId, presetId: InstrumentPresetId): SynthVoiceWrapper {
    const master = this.ensureMasterBus();
    const existing = this.stingerVoices[stemId];
    if (existing && existing.presetId === presetId) {
      return existing;
    }
    if (existing) {
      existing.releaseAll();
      existing.dispose();
    }
    const voice = createInstrumentVoice(presetId, master);
    this.stingerVoices[stemId] = voice;
    return voice;
  }

  private getOrCreatePreviewVoice(): Tone.PolySynth {
    const master = this.ensureMasterBus();
    if (!this.previewVoice) {
      this.previewVoice = new Tone.PolySynth(Tone.Synth, {
        oscillator: { type: 'triangle' },
        envelope: { attack: 0.015, decay: 0.25, sustain: 0.35, release: 0.4 },
      }).connect(master);
      this.previewVoice.volume.value = -8;
      this.previewVoice.maxPolyphony = 12;
    }
    return this.previewVoice;
  }

  private getOrCreateMetronomeVoice(): Tone.Synth {
    const master = this.ensureMasterBus();
    if (!this.metronomeVoice) {
      this.metronomeVoice = new Tone.Synth({
        oscillator: { type: 'triangle' },
        envelope: { attack: 0.002, decay: 0.045, sustain: 0, release: 0.02 },
      }).connect(master);
      this.metronomeVoice.volume.value = -9;
    }
    return this.metronomeVoice;
  }

  cancelCountIn(): void {
    for (const id of this.countInTimers) {
      window.clearTimeout(id);
    }
    this.countInTimers = [];
    if (this.countInResolve) {
      const resolve = this.countInResolve;
      this.countInResolve = null;
      resolve(false);
    }
  }

  /** Plays a 1-bar count-in (1-2-3-4) before live recording begins. Returns false if cancelled. */
  async playCountIn(
    bpm: number,
    beatsPerBar: number,
    onBeat?: (beatNum: number | null) => void,
  ): Promise<boolean> {
    this.cancelCountIn();
    await this.ensureStarted();
    const click = this.getOrCreateMetronomeVoice();
    const secPerBeat = 60 / Math.max(40, bpm);
    const startTime = Tone.now() + 0.04;

    return new Promise<boolean>((resolve) => {
      this.countInResolve = resolve;
      for (let i = 0; i < beatsPerBar; i++) {
        const beatTime = startTime + i * secPerBeat;
        const freq = i === 0 ? 1244.5 : 880; // Crisp woodblock D#6 on beat 1, A5 on beats 2..N
        click.triggerAttackRelease(freq, 0.035, beatTime, i === 0 ? 0.95 : 0.65);
        const uiDelayMs = Math.max(0, Math.round((beatTime - Tone.now()) * 1000));
        this.countInTimers.push(
          window.setTimeout(() => {
            onBeat?.(i + 1);
          }, uiDelayMs),
        );
      }

      const doneDelayMs = Math.max(50, Math.round((startTime + beatsPerBar * secPerBeat - Tone.now()) * 1000));
      this.countInTimers.push(
        window.setTimeout(() => {
          this.countInTimers = [];
          this.countInResolve = null;
          onBeat?.(null);
          resolve(true);
        }, doneDelayMs),
      );
    });
  }

  setSimulationIntensity(intensity: number | null, section?: SongSection): void {
    this.simulationIntensity = intensity;
    if (section && this.isContextRunning()) {
      this.updateMixer(section);
    }
  }

  /** Returns 0..1 effective loudness for a stem (used for animated simulator volume meters). */
  getStemEffectiveLevel(stemId: StemId, section: SongSection): number {
    const stemIds = getSectionStemIds(section);
    const anySolo = stemIds.some((id) => section.stems[id]?.solo);
    const stem = section.stems[stemId];
    if (!stem) return 0;
    const audible = anySolo ? stem.solo : !stem.muted;
    if (!audible) return 0;
    const baseLinear = Math.max(0, Math.min(1, (stem.volumeDb + 30) / 34));
    if (this.simulationIntensity === null) return baseLinear;
    const intensityGain = computeStemIntensityGain(
      this.simulationIntensity,
      stem.intensityMin,
      stem.intensityMax,
    );
    return baseLinear * intensityGain;
  }

  /**
   * Updates stem mute/solo/volume & vertical intensity crossfade in-place without rescheduling MIDI.
   */
  updateMixer(section: SongSection): void {
    const stemIds = getSectionStemIds(section);
    const anySolo = stemIds.some((id) => section.stems[id]?.solo);
    for (const stemId of stemIds) {
      const stem = section.stems[stemId];
      if (!stem) continue;
      const voice = this.getOrCreateVoice(stemId, stem.instrumentId);
      voice.setTone?.(stem.tone);
      const audible = anySolo ? stem.solo : !stem.muted;

      let intensityGain = 1;
      if (this.simulationIntensity !== null) {
        intensityGain = computeStemIntensityGain(
          this.simulationIntensity,
          stem.intensityMin,
          stem.intensityMax,
        );
      }

      if (!audible || intensityGain <= 0.005) {
        voice.output.mute = true;
        voice.releaseAll();
      } else {
        voice.output.mute = false;
        const targetDb = stem.volumeDb + gainToDbOffset(intensityGain);
        voice.output.volume.rampTo(targetDb, 0.08);
      }
    }
  }

  syncProject(project: DawProject, section: SongSection): void {
    this.currentBpm = project.bpm;
    const beatsPerBar = getBeatsPerBar(project.timeSignature);
    this.currentBeatsPerBar = beatsPerBar;
    this.loopBeats = section.bars * beatsPerBar;

    const transport = Tone.getTransport();
    transport.bpm.value = project.bpm;
    transport.timeSignature = beatsPerBar;
    const loopDurationSec = (this.loopBeats * 60) / project.bpm;

    const hasAutoStop =
      !this.sequenceMode && (section.role === 'outro' || section.nextSectionId === '__stop__');
    const hasAutoNext =
      !this.sequenceMode &&
      !hasAutoStop &&
      Boolean(section.nextSectionId) &&
      project.sections.some((s) => s.id === section.nextSectionId);

    transport.loop = !this.sequenceMode && !hasAutoStop && !hasAutoNext;
    transport.loopStart = 0;
    transport.loopEnd = loopDurationSec;

    this.updateMixer(section);

    this.clearScheduledEvents();
    const secPerBeat = 60 / project.bpm;

    for (const stemId of getSectionStemIds(section)) {
      const stem = section.stems[stemId];
      if (!stem) continue;
      const swing = section.swing ?? 0;
      for (const note of stem.notes) {
        if (note.startBeat < 0 || note.startBeat >= this.loopBeats) continue;
        const swungBeat = Math.min(this.loopBeats - 0.01, applySwingToBeat(note.startBeat, swing));
        const startTimeSec = swungBeat * secPerBeat;
        const durationSec = Math.max(0.05, note.durationBeats * secPerBeat);

        const eventId = transport.schedule((time) => {
          const suppressUntil = this.suppressedNoteIds.get(note.id);
          if (suppressUntil !== undefined) {
            if (time <= suppressUntil) return;
            this.suppressedNoteIds.delete(note.id);
          }
          const voice = this.voices[stemId];
          if (!voice || voice.output.mute) return;
          voice.triggerAttackRelease(note.midi, durationSec, time, note.velocity);
        }, startTimeSec);
        this.scheduledEventIds.push(eventId);
      }
    }

    // Schedule lightweight metronome beat clicks (instant toggleable during playback)
    for (let beat = 0; beat < this.loopBeats; beat++) {
      const isBarDownbeat = beat % beatsPerBar === 0;
      const clickId = transport.schedule((time) => {
        if (!this.metronomeEnabled) return;
        const click = this.getOrCreateMetronomeVoice();
        click.triggerAttackRelease(
          isBarDownbeat ? 1244.5 : 880,
          0.035,
          time,
          isBarDownbeat ? 0.9 : 0.58,
        );
      }, beat * secPerBeat);
      this.scheduledEventIds.push(clickId);
    }

    // Schedule auto-flow (Song Sequence, Intro -> Next Section, or Outro -> Stop) sample-accurately at loop end
    if (this.sequenceMode || hasAutoStop || hasAutoNext) {
      const targetAction: 'stop' | string = this.sequenceMode
        ? '__sequence_next__'
        : hasAutoStop
          ? 'stop'
          : (section.nextSectionId as string);
      const endId = transport.schedule((time) => {
        this.autoFlowHandler?.(targetAction, time);
      }, loopDurationSec);
      this.scheduledEventIds.push(endId);
    }
  }

  private clearScheduledEvents(): void {
    const transport = Tone.getTransport();
    for (const id of this.scheduledEventIds) {
      transport.clear(id);
    }
    this.scheduledEventIds = [];
  }

  cancelPendingTransition(): void {
    if (this.pendingTransition) {
      window.clearTimeout(this.pendingTransition.timerId);
      this.pendingTransition = null;
    }
  }

  getTransitionStatus(): TransitionStatus | null {
    if (!this.pendingTransition) return null;
    const msLeft = Math.max(0, this.pendingTransition.targetTimeMs - performance.now());
    const beatsRemaining = (msLeft / 1000) * (this.currentBpm / 60);
    return {
      pendingSectionId: this.pendingTransition.targetSectionId,
      pendingSectionName: this.pendingTransition.targetSectionName,
      beatsRemaining,
      inFillBridge: this.pendingTransition.inFillBridge,
    };
  }

  /**
   * Queues a quantized horizontal transition to targetSection using its quantization rule
   * and optional 1-bar fill bridge. Reads fresh project/section state from onCommit when firing.
   */
  queueSectionTransition(
    project: DawProject,
    currentSection: SongSection,
    targetSection: SongSection,
    onCommit: () => { project: DawProject; section: SongSection } | null,
  ): void {
    this.cancelPendingTransition();
    const transport = Tone.getTransport();
    if (transport.state !== 'started') {
      onCommit();
      return;
    }

    const quant: TransitionQuantization = targetSection.transitionQuantization ?? 'next_bar';
    const currentBeat = this.getCurrentBeat();
    const beatsUntilBoundary = computeBeatsUntilTransition(
      currentBeat,
      this.loopBeats,
      this.currentBeatsPerBar,
      quant,
    );

    const secPerBeat = 60 / project.bpm;
    const delaySec = beatsUntilBoundary * secPerBeat;
    const useFill = Boolean(targetSection.useTransitionFill);

    // Optional 1-bar fill bridge: fire on dedicated stinger drum voice so it punches through even at low intensity
    if (useFill && beatsUntilBoundary >= 1) {
      const drumStem = currentSection.stems['04_Percussion'];
      const fillVoice = this.getOrCreateStingerVoice('04_Percussion', drumStem.instrumentId);
      fillVoice.output.volume.value = drumStem.volumeDb;
      const fillStart = Tone.now() + Math.max(0.02, delaySec - Math.min(delaySec, secPerBeat * 2));
      const steps = 4;
      for (let i = 0; i < steps; i++) {
        fillVoice.triggerAttackRelease(
          i === steps - 1 ? 49 : 38,
          0.12,
          fillStart + i * (secPerBeat * 0.5),
          0.65 + i * 0.08,
        );
      }
    }

    const delayMs = Math.max(20, Math.round(delaySec * 1000));
    const timerId = window.setTimeout(() => {
      this.pendingTransition = null;
      const fresh = onCommit();
      if (!fresh) return;
      for (const voice of Object.values(this.voices)) {
        voice?.releaseAll();
      }
      const nextLoopSec =
        (fresh.section.bars * getBeatsPerBar(fresh.project.timeSignature) * 60) /
        fresh.project.bpm;
      if (fresh.section.keepBeatPosition && nextLoopSec > 0) {
        // Phase-locked Banjo-Kazooie style swap: stay on the exact same beat!
        transport.seconds = ((transport.seconds % nextLoopSec) + nextLoopSec) % nextLoopSec;
        this.syncProject(fresh.project, fresh.section);
      } else {
        this.jumpToSectionStart(fresh.project, fresh.section);
      }
    }, delayMs);

    this.pendingTransition = {
      targetSectionId: targetSection.id,
      targetSectionName: targetSection.name,
      targetTimeMs: performance.now() + delayMs,
      timerId,
      inFillBridge: useFill,
    };
  }

  /**
   * Plays a one-shot stinger section on dedicated voices:
   * - Respects stem Mute/Solo inside the stinger
   * - Snaps to the next beat when the background loop is playing
   * - Smoothly ducks the background loop (-9 dB) while the stinger plays, then fades it back up
   */
  async playStinger(stingerSection: SongSection, bpm: number): Promise<void> {
    await this.ensureStarted();
    const secPerBeat = 60 / bpm;
    const transport = Tone.getTransport();
    const isLoopPlaying = transport.state === 'started';

    let startOffsetSec = 0.02;
    if (isLoopPlaying) {
      const curBeat = this.getCurrentBeat();
      const frac = curBeat - Math.floor(curBeat);
      const beatsUntilNextBeat = frac < 0.05 ? 0 : 1 - frac;
      startOffsetSec = Math.max(0.02, beatsUntilNextBeat * secPerBeat);
    }

    const baseTime = Tone.now() + startOffsetSec;
    const stingerStemIds = getSectionStemIds(stingerSection);
    const anySolo = stingerStemIds.some((id) => stingerSection.stems[id]?.solo);
    let maxEndSec = 0;

    for (const stemId of stingerStemIds) {
      const stem = stingerSection.stems[stemId];
      if (!stem || stem.notes.length === 0) continue;
      const audible = anySolo ? stem.solo : !stem.muted;
      if (!audible) continue;

      const voice = this.getOrCreateStingerVoice(stemId, stem.instrumentId);
      voice.setTone?.(stem.tone);
      voice.output.mute = false;
      voice.output.volume.value = stem.volumeDb;
      for (const note of stem.notes) {
        const noteOffsetSec = note.startBeat * secPerBeat;
        const durSec = Math.max(0.08, note.durationBeats * secPerBeat);
        voice.triggerAttackRelease(note.midi, durSec, baseTime + noteOffsetSec, note.velocity);
        maxEndSec = Math.max(maxEndSec, noteOffsetSec + durSec);
      }
    }

    // Gently duck the background loop while the stinger plays, then restore smoothly
    if (isLoopPlaying && maxEndSec > 0) {
      const duckBus = this.ensureLoopDuckBus();
      this.clearDuckTimer();
      duckBus.volume.rampTo(-9, 0.06, Math.max(Tone.now(), baseTime - 0.02));
      const restoreDelayMs = Math.max(120, Math.round((startOffsetSec + maxEndSec) * 1000));
      this.duckRestoreTimer = window.setTimeout(() => {
        this.duckRestoreTimer = null;
        this.loopDuckBus?.volume.rampTo(0, 0.35);
      }, restoreDelayMs);
    }
  }

  async play(project: DawProject, section: SongSection): Promise<void> {
    await this.ensureStarted();
    this.syncProject(project, section);
    const transport = Tone.getTransport();
    if (transport.state !== 'started') {
      const clampedBeat = Math.max(0, Math.min(Math.max(0, this.loopBeats - 0.01), this.seekBeat));
      transport.seconds = (clampedBeat * 60) / project.bpm;
      transport.start('+0.02');
    }
  }

  /** Seamlessly jumps to beat 0 of a chained section at the exact Web Audio clock boundary. */
  jumpToSectionStart(project: DawProject, section: SongSection, exactTime?: number): void {
    const transport = Tone.getTransport();
    this.seekBeat = 0;
    // Stop transport clock BEFORE rescheduling so Beat 1.1 (t=0) notes are never skipped
    transport.stop();
    this.syncProject(project, section);
    const startAt = exactTime !== undefined ? Math.max(Tone.now(), exactTime) : Tone.now() + 0.01;
    transport.start(startAt, 0);
  }

  /** Aligns a React UI update with an exact Web Audio timestamp (using Tone.Draw). */
  scheduleUiAt(exactTime: number | undefined, fn: () => void): void {
    if (exactTime !== undefined) {
      Tone.getDraw().schedule(fn, exactTime);
    } else {
      fn();
    }
  }

  /** Disposes a removed custom stem's voices cleanly. */
  disposeStemVoice(stemId: StemId): void {
    const v = this.voices[stemId];
    if (v) {
      v.releaseAll();
      v.dispose();
      delete this.voices[stemId];
    }
    const sv = this.stingerVoices[stemId];
    if (sv) {
      sv.releaseAll();
      sv.dispose();
      delete this.stingerVoices[stemId];
    }
  }

  /** Disposes any cached voices using an edited custom drum kit so the next sync rebuilds them. */
  invalidateInstrumentVoices(instrumentId: InstrumentPresetId): void {
    for (const [stemId, v] of Object.entries(this.voices)) {
      if (v && v.presetId === instrumentId) {
        this.disposeStemVoice(stemId as StemId);
      }
    }
    for (const [stemId, sv] of Object.entries(this.stingerVoices)) {
      if (sv && sv.presetId === instrumentId) {
        sv.releaseAll();
        sv.dispose();
        delete this.stingerVoices[stemId as StemId];
      }
    }
  }

  /** Rebuilds any cached custom: voices after IndexedDB SoundFont hydration (no-op if audio hasn't started yet). */
  refreshCustomVoices(project: DawProject, section: SongSection): void {
    if (!this.initialized) return;
    for (const [stemId, v] of Object.entries(this.voices)) {
      if (v && v.presetId.startsWith('custom:')) {
        this.disposeStemVoice(stemId as StemId);
      }
    }
    for (const [stemId, sv] of Object.entries(this.stingerVoices)) {
      if (sv && sv.presetId.startsWith('custom:')) {
        sv.releaseAll();
        sv.dispose();
        delete this.stingerVoices[stemId as StemId];
      }
    }
    this.syncProject(project, section);
  }

  /** Scrubs the playhead to an exact beat position (works while playing, paused, or stopped). */
  seekToBeat(beat: number): void {
    const maxBeat = Math.max(0, this.loopBeats - 0.01);
    const clamped = Math.max(0, Math.min(maxBeat, beat));
    this.seekBeat = clamped;
    const transport = Tone.getTransport();
    for (const voice of Object.values(this.voices)) {
      voice?.releaseAll();
    }
    transport.seconds = (clamped * 60) / Math.max(40, this.currentBpm);
    this.notifyPlayheadChange();
  }

  stop(): void {
    this.cancelPendingTransition();
    this.cancelCountIn();
    this.suppressedNoteIds.clear();
    this.clearDuckTimer();
    this.loopDuckBus?.volume.rampTo(0, 0.05);
    const transport = Tone.getTransport();
    transport.stop();
    this.seekBeat = 0;
    transport.seconds = 0;
    for (const voice of Object.values(this.voices)) {
      voice?.releaseAll();
    }
    for (const voice of Object.values(this.stingerVoices)) {
      voice?.releaseAll();
    }
    this.notifyPlayheadChange();
  }

  pause(): void {
    this.cancelPendingTransition();
    this.cancelCountIn();
    this.seekBeat = this.getCurrentBeat();
    Tone.getTransport().pause();
    for (const voice of Object.values(this.voices)) {
      voice?.releaseAll();
    }
  }

  /** Returns current playhead position in quarter-note beats within the active loop. */
  getCurrentBeat(): number {
    const transport = Tone.getTransport();
    if (transport.state === 'stopped') {
      return Math.max(0, Math.min(Math.max(0, this.loopBeats - 0.01), this.seekBeat));
    }
    const sec = transport.seconds;
    const beats = (sec * this.currentBpm) / 60;
    if (this.loopBeats <= 0) return 0;
    return ((beats % this.loopBeats) + this.loopBeats) % this.loopBeats;
  }

  async noteOn(stemId: StemId, presetId: InstrumentPresetId, midi: number, velocity = 0.8): Promise<void> {
    const key = `${stemId}:${midi}`;
    const token = ++this.liveNoteSeq;
    this.liveNoteTokens.set(key, token);

    if (Tone.getContext().state === 'running' && this.initialized) {
      const voice = this.getOrCreateVoice(stemId, presetId);
      voice.triggerAttack(midi, undefined, velocity);
      return;
    }

    await this.ensureStarted();
    const voice = this.getOrCreateVoice(stemId, presetId);
    if (this.liveNoteTokens.get(key) !== token) {
      // User already released while AudioContext was unlocking on first tap: play a clean short hit instead of sticking
      voice.triggerAttackRelease(midi, 0.16, undefined, velocity);
      return;
    }
    voice.triggerAttack(midi, undefined, velocity);
  }

  noteOff(stemId: StemId, midi: number): void {
    const key = `${stemId}:${midi}`;
    this.liveNoteTokens.delete(key);
    const voice = this.voices[stemId];
    voice?.triggerRelease(midi);
  }

  async auditionNote(
    stemId: StemId,
    presetId: InstrumentPresetId,
    midi: number,
    durationSec = 0.25,
    velocity = 0.8,
  ): Promise<void> {
    await this.ensureStarted();
    const voice = this.getOrCreateVoice(stemId, presetId);
    voice.triggerAttackRelease(midi, durationSec, undefined, velocity);
  }

  async auditionChord(
    stemId: StemId,
    presetId: InstrumentPresetId,
    midis: number[],
    durationSec = 0.65,
  ): Promise<void> {
    await this.ensureStarted();
    const voice = this.getOrCreateVoice(stemId, presetId);
    const now = Tone.now();
    for (const midi of midis) {
      voice.triggerAttackRelease(midi, durationSec, now, 0.65);
    }
  }

  /** Plays a clean neutral chord preview (used when editing chords on Percussion or a muted stem). */
  async auditionPreviewChord(midis: number[], durationSec = 0.6): Promise<void> {
    await this.ensureStarted();
    const preview = this.getOrCreatePreviewVoice();
    const freqs = midis.map((m) => Tone.Frequency(m, 'midi').toFrequency());
    preview.triggerAttackRelease(freqs, durationSec, Tone.now(), 0.6);
  }

  private activePreviewCleanup: (() => void) | null = null;
  private previewRequestId = 0;

  stopInstrumentPreview(): void {
    this.previewRequestId += 1;
    if (this.activePreviewCleanup) {
      this.activePreviewCleanup();
      this.activePreviewCleanup = null;
    }
  }

  /**
   * Auditions a custom .sf2/.sfz/.wav instrument by playing the first non-empty bar
   * of the active stem (or 3 musical sample notes / 4 drum hits if all bars are empty).
   */
  async previewCustomInstrument(
    entry: CustomInstrumentEntry,
    section: SongSection,
    stem: StemTrack,
    bpm: number,
    timeSignature: TimeSignature,
  ): Promise<{ mode: 'bar' | 'sample'; barNumber?: number }> {
    await this.ensureStarted();
    this.stopInstrumentPreview();
    const reqId = this.previewRequestId;

    const master = this.ensureMasterBus();
    const bpb = getBeatsPerBar(timeSignature);
    const secPerBeat = 60 / Math.max(40, bpm);

    // Find the first bar containing at least 1 note in this stem
    let barNotes: MidiNote[] = [];
    let foundBar = -1;
    for (let bar = 0; bar < section.bars; bar++) {
      const start = bar * bpb;
      const end = start + bpb;
      const inBar = stem.notes.filter((n) => n.startBeat >= start && n.startBeat < end);
      if (inBar.length > 0) {
        barNotes = inBar.map((n) => ({ ...n, startBeat: n.startBeat - start }));
        foundBar = bar;
        break;
      }
    }

    let mode: 'bar' | 'sample' = 'bar';
    if (barNotes.length === 0) {
      mode = 'sample';
      if (entry.isDrum || stem.isDrum) {
        // 4-hit sample drum groove: Kick, Hat, Snare, Hat
        barNotes = [
          { id: 'pv1', midi: 36, startBeat: 0, durationBeats: 0.4, velocity: 0.9 },
          { id: 'pv2', midi: 42, startBeat: 0.5, durationBeats: 0.3, velocity: 0.7 },
          { id: 'pv3', midi: 38, startBeat: 1.0, durationBeats: 0.4, velocity: 0.85 },
          { id: 'pv4', midi: 42, startBeat: 1.5, durationBeats: 0.3, velocity: 0.7 },
        ];
      } else {
        // 3-note musical triad preview in the current bar 1 chord & octave
        const baseOct = stem.id === '03_Bass' ? 2 : 4;
        const chord = section.chords[0] ?? { root: section.root, quality: 'min' as const };
        const voicing = getChordMidiVoicing(chord, baseOct).slice(0, 3);
        barNotes = voicing.map((midi, idx) => ({
          id: `pv_${idx}`,
          midi,
          startBeat: idx * 0.55,
          durationBeats: 0.5,
          velocity: 0.82,
        }));
      }
    }

    const outVol = new Tone.Volume(-3).connect(master);

    const sampler = await new Promise<Tone.Sampler>((resolve, reject) => {
      const s = new Tone.Sampler({
        urls: entry.sampleUrls,
        attack: entry.attackSec,
        release: entry.releaseSec,
        onload: () => resolve(s),
        onerror: (err) => reject(err),
      }).connect(outVol);
    });

    if (reqId !== this.previewRequestId) {
      sampler.dispose();
      outVol.dispose();
      return { mode, barNumber: foundBar >= 0 ? foundBar + 1 : undefined };
    }

    const now = Tone.now() + 0.04;
    let maxEndSec = 0;
    for (const note of barNotes) {
      const startSec = note.startBeat * secPerBeat;
      const durSec = Math.max(0.08, Math.min(2.5, note.durationBeats * secPerBeat));
      sampler.triggerAttackRelease(midiToNoteName(note.midi), durSec, now + startSec, note.velocity);
      maxEndSec = Math.max(maxEndSec, startSec + durSec);
    }

    const cleanupTimer = window.setTimeout(() => {
      if (reqId === this.previewRequestId) {
        this.stopInstrumentPreview();
      }
    }, Math.round((maxEndSec + 1.4) * 1000));

    this.activePreviewCleanup = () => {
      window.clearTimeout(cleanupTimer);
      try {
        sampler.releaseAll();
        sampler.dispose();
        outVol.dispose();
      } catch {
        // ignore disposal races
      }
    };

    return { mode, barNumber: foundBar >= 0 ? foundBar + 1 : undefined };
  }
}

if (
  typeof window !== 'undefined' &&
  typeof navigator !== 'undefined' &&
  /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent)
) {
  try {
    Tone.setContext(new Tone.Context({ latencyHint: 'playback', lookAhead: 0.12 }));
  } catch {
    // ignore if AudioContext cannot be constructed before gesture
  }
}

export const audioEngine = new DawAudioEngine();
