import React, { useEffect, useRef, useState } from 'react';
import {
  Circle,
  Drum,
  Mic,
  MicOff,
  RotateCcw,
  ShieldAlert,
  Square,
  Stamp,
  Undo2,
  X,
} from 'lucide-react';
import { useDawStore } from '../store/useDawStore';
import { audioEngine } from '../audio/audioEngine';
import {
  GridSlotPitchSample,
  MicFrameData,
  MicListenerHandle,
  resolveGridSlotPitch,
  startMicListener,
} from '../audio/micInput';
import {
  formatMidiForScale,
  getBeatsPerBar,
  snapMidiToScale,
} from '../theory/musicTheory';
import { DRUM_LANES, getStemRole, StemId } from '../types/daw';

type DrumMicMode = 'single' | 'beatbox';

const OCTAVE_OPTIONS = [-2, -1, 0, 1, 2] as const;

function quantizeToGrid(beat: number, grid: number): number {
  return Math.round(beat / grid) * grid;
}

export const MicInputBar: React.FC = () => {
  const isOpen = useDawStore((s) => s.micBarOpen);
  const setMicBarOpen = useDawStore((s) => s.setMicBarOpen);
  const project = useDawStore((s) => s.project);
  const section = useDawStore((s) => s.getActiveSection());
  const activeStemId = useDawStore((s) => s.activeStemId);
  const scaleLock = useDawStore((s) => s.scaleLock);
  const quantizeGrid = useDawStore((s) => s.quantizeGrid);
  const masterVolumeDb = useDawStore((s) => s.masterVolumeDb);
  const togglePlay = useDawStore((s) => s.togglePlay);
  const pausePlayback = useDawStore((s) => s.pausePlayback);
  const addNotes = useDawStore((s) => s.addNotes);
  const updateNote = useDawStore((s) => s.updateNote);
  const removeNotes = useDawStore((s) => s.removeNotes);
  const addLiveMidi = useDawStore((s) => s.addLiveMidi);
  const removeLiveMidi = useDawStore((s) => s.removeLiveMidi);

  const activeStem = section.stems[activeStemId] ?? section.stems['05_Lead_Melody'];
  const isDrum = Boolean(activeStem?.isDrum);
  const stemRole = activeStem ? getStemRole(activeStem) : 'lead';
  const beatsPerBar = getBeatsPerBar(project.timeSignature);
  const totalBeats = section.bars * beatsPerBar;

  const [micActive, setMicActive] = useState(false);
  const [micRecording, setMicRecording] = useState(false);
  const [countInBeat, setCountInBeat] = useState<number | null>(null);
  const [micError, setMicError] = useState<string | null>(null);
  const [micSafeMode, setMicSafeMode] = useState(true);
  // Sensitivity 0..100 (higher = more sensitive = lower RMS gate)
  const [sensitivity, setSensitivity] = useState(75);
  const [octaveShift, setOctaveShift] = useState<number>(stemRole === 'bass' ? -1 : 0);
  const [drumMode, setDrumMode] = useState<DrumMicMode>('single');
  const [selectedDrumLane, setSelectedDrumLane] = useState<number>(36);

  // Live UI readouts
  const [level, setLevel] = useState(0);
  const [detectedMidi, setDetectedMidi] = useState<number | null>(null);
  const [lastStableMidi, setLastStableMidi] = useState<number | null>(null);
  const [detectedCents, setDetectedCents] = useState(0);
  const [lastDrumHitMidi, setLastDrumHitMidi] = useState<number | null>(null);
  const [visualBeatIdx, setVisualBeatIdx] = useState(0);

  // Post-take review state
  const [lastTake, setLastTake] = useState<{ stemId: StemId; noteIds: string[] } | null>(null);

  // Refs for real-time rAF callback access without stale closures
  const listenerRef = useRef<MicListenerHandle | null>(null);
  const liveHighlightMidiRef = useRef<number | null>(null);
  const micRecordingRef = useRef(false);
  const takeNoteIdsRef = useRef<string[]>([]);
  const takeStemIdRef = useRef<StemId>(activeStemId);
  const micSafeActiveRef = useRef(false);

  // Grid-slot pitch voting refs for clean, noise-free melodic recording
  const candidateMidiRef = useRef<number | null>(null);
  const candidateFramesRef = useRef(0);
  const silentFramesRef = useRef(0);
  const activeSlotRef = useRef<{
    slotIdx: number;
    samples: GridSlotPitchSample[];
    totalFrames: number;
    peakRms: number;
  } | null>(null);
  const lastCommittedSlotRef = useRef<{
    noteId: string;
    midi: number;
    startBeat: number;
    durationBeats: number;
    endSlotIdx: number;
  } | null>(null);

  // Keep latest reactive values accessible inside rAF handler
  const latestRef = useRef({
    activeStemId,
    isDrum,
    scaleLock,
    quantizeGrid,
    octaveShift,
    drumMode,
    selectedDrumLane,
    sectionRoot: section.root,
    sectionScaleId: section.scaleId,
    totalBeats,
    beatsPerBar,
  });
  latestRef.current = {
    activeStemId,
    isDrum,
    scaleLock,
    quantizeGrid,
    octaveShift,
    drumMode,
    selectedDrumLane,
    sectionRoot: section.root,
    sectionScaleId: section.scaleId,
    totalBeats,
    beatsPerBar,
  };

  // Auto-match octave when switching between Bass and non-Bass stems
  useEffect(() => {
    setOctaveShift(stemRole === 'bass' ? -1 : 0);
  }, [activeStemId, stemRole]);

  // Update sensitivity gate live
  useEffect(() => {
    const gate = 0.045 - (sensitivity / 100) * 0.041; // 0 -> 0.045, 75 -> 0.014, 100 -> 0.004
    listenerRef.current?.setThreshold(gate);
  }, [sensitivity]);

  // Visual beat flash animation while recording
  useEffect(() => {
    if (!micRecording) return;
    let raf = 0;
    const updateBeat = () => {
      const beat = audioEngine.getCurrentBeat();
      setVisualBeatIdx(Math.floor(beat) % Math.max(1, beatsPerBar));
      raf = requestAnimationFrame(updateBeat);
    };
    raf = requestAnimationFrame(updateBeat);
    return () => cancelAnimationFrame(raf);
  }, [micRecording, beatsPerBar]);

  const flushActiveMelodicSlot = () => {
    const slot = activeSlotRef.current;
    activeSlotRef.current = null;
    if (!slot) return;

    const winningMidi = resolveGridSlotPitch(slot.samples, slot.totalFrames);
    if (winningMidi === null) {
      // Silence breaks sustained notes so the next phrase starts a fresh note
      lastCommittedSlotRef.current = null;
      return;
    }

    const { quantizeGrid: grid, totalBeats: loopBeats } = latestRef.current;
    const slotStartBeat = slot.slotIdx * grid;
    if (slotStartBeat < 0 || slotStartBeat >= loopBeats) {
      lastCommittedSlotRef.current = null;
      return;
    }

    const prev = lastCommittedSlotRef.current;
    // If the user held the exact same pitch seamlessly into the next adjacent grid slot, extend the note
    if (
      prev &&
      prev.midi === winningMidi &&
      prev.endSlotIdx === slot.slotIdx &&
      prev.startBeat + prev.durationBeats + grid <= loopBeats + 0.001
    ) {
      const nextDuration = prev.durationBeats + grid;
      updateNote(takeStemIdRef.current, prev.noteId, { durationBeats: nextDuration }, true);
      lastCommittedSlotRef.current = {
        ...prev,
        durationBeats: nextDuration,
        endSlotIdx: slot.slotIdx + 1,
      };
      return;
    }

    const velocity = Math.max(0.45, Math.min(0.95, 0.45 + slot.peakRms * 3.5));
    const ids = addNotes(
      takeStemIdRef.current,
      [
        {
          midi: winningMidi,
          startBeat: slotStartBeat,
          durationBeats: Math.min(grid, loopBeats - slotStartBeat),
          velocity,
        },
      ],
      true,
    );
    if (ids.length > 0) {
      takeNoteIdsRef.current.push(...ids);
      lastCommittedSlotRef.current = {
        noteId: ids[0],
        midi: winningMidi,
        startBeat: slotStartBeat,
        durationBeats: Math.min(grid, loopBeats - slotStartBeat),
        endSlotIdx: slot.slotIdx + 1,
      };
    } else {
      lastCommittedSlotRef.current = null;
    }
  };

  const clearLiveHighlight = () => {
    if (liveHighlightMidiRef.current !== null) {
      removeLiveMidi(liveHighlightMidiRef.current);
      liveHighlightMidiRef.current = null;
    }
  };

  const restoreMicSafeMute = () => {
    if (micSafeActiveRef.current) {
      micSafeActiveRef.current = false;
      const st = useDawStore.getState();
      audioEngine.setMasterVolume(st.masterVolumeDb, st.masterMuted);
    }
  };

  const stopMicRecording = () => {
    audioEngine.cancelCountIn();
    setCountInBeat(null);
    if (!micRecordingRef.current) return;
    flushActiveMelodicSlot();
    lastCommittedSlotRef.current = null;
    micRecordingRef.current = false;
    setMicRecording(false);
    restoreMicSafeMute();
    if (useDawStore.getState().isPlaying) {
      pausePlayback();
    }
    if (takeNoteIdsRef.current.length > 0) {
      setLastTake({
        stemId: takeStemIdRef.current,
        noteIds: [...takeNoteIdsRef.current],
      });
    }
  };

  const stopMic = () => {
    stopMicRecording();
    listenerRef.current?.stop();
    listenerRef.current = null;
    clearLiveHighlight();
    setMicActive(false);
    setLevel(0);
    setDetectedMidi(null);
    setDetectedCents(0);
    candidateMidiRef.current = null;
    candidateFramesRef.current = 0;
  };

  // Cleanup when bar closes or unmounts
  useEffect(() => {
    if (!isOpen) {
      stopMic();
    }
    return () => {
      audioEngine.cancelCountIn();
      listenerRef.current?.stop();
      listenerRef.current = null;
      if (liveHighlightMidiRef.current !== null) {
        useDawStore.getState().removeLiveMidi(liveHighlightMidiRef.current);
        liveHighlightMidiRef.current = null;
      }
      if (micSafeActiveRef.current) {
        micSafeActiveRef.current = false;
        const st = useDawStore.getState();
        audioEngine.setMasterVolume(st.masterVolumeDb, st.masterMuted);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  const handleMicFrame = (frame: MicFrameData) => {
    const cur = latestRef.current;
    setLevel(Math.min(1, frame.rms * 6.5));

    // --- DRUM MODE ---
    if (cur.isDrum) {
      if (frame.onset) {
        const hitMidi = cur.drumMode === 'beatbox' ? frame.beatboxMidi : cur.selectedDrumLane;
        setLastDrumHitMidi(hitMidi);
        window.setTimeout(() => {
          setLastDrumHitMidi((prev) => (prev === hitMidi ? null : prev));
        }, 160);

        if (micRecordingRef.current) {
          const beat = audioEngine.getCurrentBeat();
          const qStart =
            ((quantizeToGrid(beat, cur.quantizeGrid) % cur.totalBeats) + cur.totalBeats) %
            cur.totalBeats;
          const vel = Math.max(0.45, Math.min(0.98, 0.45 + frame.rms * 3.8));
          const ids = addNotes(
            takeStemIdRef.current,
            [
              {
                midi: hitMidi,
                startBeat: qStart,
                durationBeats: Math.min(0.25, cur.quantizeGrid),
                velocity: vel,
              },
            ],
            true,
          );
          takeNoteIdsRef.current.push(...ids);
        }
      }
      return;
    }

    // --- MELODIC MODE ---
    let mappedMidi: number | null = null;
    if (frame.midi !== null) {
      silentFramesRef.current = 0;
      const shifted = Math.max(24, Math.min(108, frame.midi + cur.octaveShift * 12));
      const mapped = cur.scaleLock
        ? snapMidiToScale(shifted, cur.sectionRoot, cur.sectionScaleId)
        : shifted;
      mappedMidi = mapped;

      setDetectedMidi(mapped);
      setDetectedCents(frame.cents);

      // Update live highlight on Piano Roll
      if (liveHighlightMidiRef.current !== mapped) {
        if (liveHighlightMidiRef.current !== null) {
          removeLiveMidi(liveHighlightMidiRef.current);
        }
        addLiveMidi(mapped);
        liveHighlightMidiRef.current = mapped;
      }

      // 2-frame stability filter for Live Pitch Finder & Stamp button
      if (candidateMidiRef.current === mapped) {
        candidateFramesRef.current += 1;
      } else {
        candidateMidiRef.current = mapped;
        candidateFramesRef.current = 1;
      }
      if (candidateFramesRef.current >= 2) {
        setLastStableMidi(mapped);
      }
    } else {
      silentFramesRef.current += 1;
      if (silentFramesRef.current >= 2) {
        setDetectedMidi(null);
        setDetectedCents(0);
      }
      if (silentFramesRef.current >= 5) {
        candidateMidiRef.current = null;
        candidateFramesRef.current = 0;
        clearLiveHighlight();
      }
    }

    // Grid-slot pitch averaging during live melodic Mic Record (eliminates vocal glide noise)
    if (micRecordingRef.current) {
      const beat = audioEngine.getCurrentBeat();
      const slotIdx = Math.floor(beat / cur.quantizeGrid);
      if (activeSlotRef.current && activeSlotRef.current.slotIdx !== slotIdx) {
        flushActiveMelodicSlot();
      }
      if (!activeSlotRef.current) {
        activeSlotRef.current = {
          slotIdx,
          samples: [],
          totalFrames: 0,
          peakRms: 0,
        };
      }
      const slot = activeSlotRef.current;
      slot.totalFrames += 1;
      if (mappedMidi !== null) {
        slot.samples.push({
          midi: mappedMidi,
          weight: (frame.pitch?.clarity ?? 0.8) * Math.max(0.005, frame.rms),
        });
        slot.peakRms = Math.max(slot.peakRms, frame.rms);
      }
    }
  };

  const startMic = async (): Promise<boolean> => {
    if (listenerRef.current) return true;
    setMicError(null);
    try {
      const gate = 0.045 - (sensitivity / 100) * 0.041;
      const handle = await startMicListener(handleMicFrame, gate);
      listenerRef.current = handle;
      setMicActive(true);
      return true;
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Microphone permission was denied or unavailable.';
      setMicError(msg);
      setMicActive(false);
      return false;
    }
  };

  const startMicRecording = async () => {
    const ok = await startMic();
    if (!ok) return;

    setLastTake(null);
    takeNoteIdsRef.current = [];
    takeStemIdRef.current = activeStemId;
    activeSlotRef.current = null;
    lastCommittedSlotRef.current = null;
    candidateMidiRef.current = null;
    candidateFramesRef.current = 0;
    silentFramesRef.current = 0;

    // Pause current playback & seek to bar 1 for a clean 1-bar metronome count-in
    if (useDawStore.getState().isPlaying) {
      pausePlayback();
    }
    audioEngine.seekToBeat(0);

    // Audible + visual 1-bar metronome count-in BEFORE muting speakers in Mic-Safe mode
    const completed = await audioEngine.playCountIn(project.bpm, beatsPerBar, (b) => {
      setCountInBeat(b);
    });
    setCountInBeat(null);
    if (!completed) return;

    if (micSafeMode) {
      micSafeActiveRef.current = true;
      audioEngine.setMasterVolume(masterVolumeDb, true);
    }

    micRecordingRef.current = true;
    setMicRecording(true);

    if (!useDawStore.getState().isPlaying) {
      await togglePlay();
    }
  };

  const handleStampNote = () => {
    const targetMidi = detectedMidi ?? lastStableMidi;
    if (targetMidi === null || isDrum) return;
    const beat = audioEngine.getCurrentBeat();
    const qStart = ((quantizeToGrid(beat, quantizeGrid) % totalBeats) + totalBeats) % totalBeats;
    addNotes(activeStemId, [
      {
        midi: targetMidi,
        startBeat: qStart,
        durationBeats: quantizeGrid,
        velocity: 0.85,
      },
    ]);
    // Audition the stamped note briefly so the user confirms the match
    if (activeStem) {
      void audioEngine.noteOn(activeStemId, activeStem.instrumentId, targetMidi, 0.8);
      window.setTimeout(() => audioEngine.noteOff(activeStemId, targetMidi), 220);
    }
    const nextBeat = (qStart + quantizeGrid) % totalBeats;
    audioEngine.seekToBeat(nextBeat);
  };

  const handleUndoTake = () => {
    if (!lastTake) return;
    removeNotes(lastTake.stemId, lastTake.noteIds);
    setLastTake(null);
  };

  const handleRerecord = () => {
    if (lastTake) {
      removeNotes(lastTake.stemId, lastTake.noteIds);
      setLastTake(null);
    }
    void startMicRecording();
  };

  if (!isOpen) return null;

  const displayMidi = detectedMidi ?? lastStableMidi;
  const displayNoteLabel =
    displayMidi !== null ? formatMidiForScale(displayMidi, section.root, section.scaleId) : '—';

  return (
    <div className="bg-zinc-950/95 border-b border-fuchsia-500/35 px-3 py-2 flex flex-col gap-2 shrink-0 select-none">
      {/* Main Row */}
      <div className="flex flex-wrap items-center gap-2">
        {/* Mic Enable / Disable */}
        <button
          onClick={() => (micActive ? stopMic() : void startMic())}
          className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-xs font-bold transition cursor-pointer ${
            micActive
              ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-300'
              : 'bg-zinc-900 border-zinc-700 text-zinc-200 hover:border-fuchsia-500/60'
          }`}
          title={micActive ? 'Turn microphone off' : 'Enable live microphone listening'}
        >
          {micActive ? <Mic className="w-3.5 h-3.5" /> : <MicOff className="w-3.5 h-3.5" />}
          <span>{micActive ? 'Mic On' : 'Enable Mic'}</span>
        </button>

        {/* Live Input Level Bar */}
        <div
          className="w-16 h-2.5 rounded-full bg-zinc-900 border border-zinc-800 overflow-hidden shrink-0"
          title="Live microphone input level"
        >
          <div
            className="h-full transition-all duration-75"
            style={{
              width: `${Math.round(level * 100)}%`,
              backgroundColor: level > 0.75 ? '#ef4444' : level > 0.3 ? '#10b981' : '#38bdf8',
            }}
          />
        </div>

        {/* Melodic vs Drum Live Panel */}
        {!isDrum ? (
          <>
            {/* Live Pitch Finder Readout */}
            <div className="flex items-center gap-2 px-2.5 py-1 rounded-md bg-zinc-900 border border-zinc-800">
              <span className="text-[10px] uppercase tracking-wider text-zinc-500">Pitch</span>
              <span
                className={`text-sm font-bold font-mono min-w-[36px] text-center ${
                  detectedMidi !== null ? 'text-amber-300' : 'text-zinc-500'
                }`}
              >
                {displayNoteLabel}
              </span>
              {/* Tuning Meter (-50..+50 cents) */}
              <div
                className="relative w-14 h-2 rounded-full bg-zinc-950 border border-zinc-800 overflow-hidden"
                title={`Tuning offset: ${detectedCents > 0 ? `+${detectedCents}` : detectedCents} cents`}
              >
                <div className="absolute left-1/2 top-0 bottom-0 w-px bg-zinc-600" />
                {detectedMidi !== null && (
                  <div
                    className="absolute top-0 bottom-0 w-1.5 rounded-full bg-amber-400"
                    style={{
                      left: `calc(${Math.max(5, Math.min(95, 50 + detectedCents))}% - 3px)`,
                    }}
                  />
                )}
              </div>
            </div>

            {/* Step-Entry Stamp Button */}
            <button
              onClick={handleStampNote}
              disabled={displayMidi === null || micRecording}
              className="flex items-center gap-1 px-2.5 py-1 rounded-md bg-cyan-500/15 hover:bg-cyan-500/25 disabled:opacity-35 disabled:cursor-not-allowed border border-cyan-500/40 text-cyan-200 text-xs font-semibold cursor-pointer transition"
              title="Stamp the hummed note at the playhead and advance by 1 grid step"
            >
              <Stamp className="w-3.5 h-3.5" />
              <span>Stamp</span>
            </button>

            {/* Octave Auto-Match & Override */}
            <div
              className="flex items-center gap-0.5 bg-zinc-900 border border-zinc-800 rounded-md p-0.5 text-[10px]"
              title="Octave shift applied to your hummed/whistled pitch (auto-matches Bass vs Lead)"
            >
              <span className="px-1 text-zinc-500 uppercase font-semibold">Oct</span>
              {OCTAVE_OPTIONS.map((oct) => (
                <button
                  key={oct}
                  onClick={() => setOctaveShift(oct)}
                  className={`px-1.5 py-0.5 rounded font-mono font-bold cursor-pointer transition ${
                    octaveShift === oct
                      ? 'bg-amber-500/25 text-amber-300 border border-amber-500/40'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {oct > 0 ? `+${oct}` : oct}
                </button>
              ))}
            </div>
          </>
        ) : (
          <>
            {/* Drum Mode Toggle: Single Lane vs 3-Sound Beatbox */}
            <div className="flex items-center bg-zinc-900 border border-zinc-800 rounded-md p-0.5 text-[10px]">
              <button
                onClick={() => setDrumMode('single')}
                className={`px-2 py-0.5 rounded font-semibold cursor-pointer transition ${
                  drumMode === 'single'
                    ? 'bg-amber-500/25 text-amber-300'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                Single Lane
              </button>
              <button
                onClick={() => setDrumMode('beatbox')}
                className={`px-2 py-0.5 rounded font-semibold cursor-pointer transition ${
                  drumMode === 'beatbox'
                    ? 'bg-fuchsia-500/25 text-fuchsia-200'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                3-Sound Beatbox
              </button>
            </div>

            {drumMode === 'single' ? (
              <div className="flex items-center gap-1 flex-wrap">
                {DRUM_LANES.slice()
                  .reverse()
                  .map((lane) => {
                    const isSelected = selectedDrumLane === lane.midi;
                    const isHit = lastDrumHitMidi === lane.midi;
                    return (
                      <button
                        key={lane.midi}
                        onClick={() => setSelectedDrumLane(lane.midi)}
                        className={`px-1.5 py-0.5 rounded border text-[10px] font-bold cursor-pointer transition ${
                          isHit
                            ? 'scale-110 brightness-125'
                            : isSelected
                              ? 'text-white'
                              : 'text-zinc-400 opacity-70 hover:opacity-100'
                        }`}
                        style={{
                          backgroundColor: isSelected || isHit ? `${lane.color}33` : '#18181b',
                          borderColor: isSelected || isHit ? lane.color : '#27272a',
                        }}
                        title={`Tap/clap rhythm onto ${lane.name}`}
                      >
                        {lane.shortName}
                      </button>
                    );
                  })}
              </div>
            ) : (
              <div className="flex items-center gap-1.5 text-[10px]">
                {[
                  { midi: 36, label: 'Low → KCK', color: '#ef4444' },
                  { midi: 38, label: 'Mid → SNR', color: '#f59e0b' },
                  { midi: 42, label: 'High → HAT', color: '#22d3ee' },
                ].map((b) => {
                  const isHit = lastDrumHitMidi === b.midi;
                  return (
                    <span
                      key={b.midi}
                      className={`px-2 py-0.5 rounded border font-semibold transition ${
                        isHit ? 'scale-105 text-white' : 'text-zinc-400'
                      }`}
                      style={{
                        backgroundColor: isHit ? `${b.color}44` : '#18181b',
                        borderColor: isHit ? b.color : '#27272a',
                      }}
                    >
                      {b.label}
                    </span>
                  );
                })}
              </div>
            )}
          </>
        )}

        {/* Rec Mic / Stop Button */}
        <button
          onClick={() =>
            micRecording || countInBeat !== null ? stopMicRecording() : void startMicRecording()
          }
          className={`flex items-center gap-1.5 px-3 py-1 rounded-md border text-xs font-bold cursor-pointer transition ${
            micRecording
              ? 'bg-rose-500 border-rose-400 text-white animate-pulse'
              : countInBeat !== null
                ? 'bg-amber-500 border-amber-400 text-zinc-950 animate-pulse'
                : 'bg-rose-500/15 hover:bg-rose-500/25 border-rose-500/50 text-rose-200'
          }`}
          title={
            micRecording
              ? 'Stop microphone recording'
              : countInBeat !== null
                ? 'Cancel count-in'
                : '1-bar metronome count-in then record live from mic'
          }
        >
          {micRecording ? (
            <>
              <Square className="w-3 h-3 fill-current" />
              <span>Stop Rec</span>
            </>
          ) : countInBeat !== null ? (
            <>
              <Square className="w-3 h-3 fill-current" />
              <span>Count-in {countInBeat}...</span>
            </>
          ) : (
            <>
              {isDrum ? <Drum className="w-3.5 h-3.5" /> : <Circle className="w-3 h-3 fill-current" />}
              <span>{isDrum ? 'Rec Beat' : 'Rec Mic'}</span>
            </>
          )}
        </button>

        {/* Mic-Safe Mode Toggle (Mutes speaker playback during Mic Rec to avoid bleed) */}
        <button
          onClick={() => setMicSafeMode((v) => !v)}
          className={`flex items-center gap-1 px-2 py-1 rounded-md border text-[10px] font-semibold cursor-pointer transition ${
            micSafeMode
              ? 'bg-amber-500/15 border-amber-500/40 text-amber-300'
              : 'bg-zinc-900 border-zinc-800 text-zinc-400 hover:text-zinc-200'
          }`}
          title="Mic-Safe: mutes backing audio during mic recording and flashes the beat visually to prevent speaker bleed (turn off if wearing headphones)"
        >
          <ShieldAlert className="w-3 h-3" />
          <span>{micSafeMode ? 'Mic-Safe (Speakers)' : 'Headphones'}</span>
        </button>

        {/* Sensitivity Slider */}
        <label className="flex items-center gap-1.5 text-[10px] text-zinc-400 ml-auto">
          <span>Sens</span>
          <input
            type="range"
            min={15}
            max={95}
            step={5}
            value={sensitivity}
            onChange={(e) => setSensitivity(Number(e.target.value))}
            className="w-16 h-1 accent-fuchsia-400 cursor-pointer"
            title={`Mic sensitivity: ${sensitivity}%`}
          />
        </label>

        {/* Close Bar */}
        <button
          onClick={() => {
            stopMic();
            setMicBarOpen(false);
          }}
          className="p-1 rounded hover:bg-zinc-800 text-zinc-400 hover:text-white cursor-pointer"
          title="Close Mic Input"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Visual Count-In Bar */}
      {countInBeat !== null && (
        <div className="flex items-center gap-2 text-[11px] bg-amber-500/15 border border-amber-500/40 rounded-md px-2.5 py-1">
          <span className="text-amber-200 font-bold">Get Ready — Count-In:</span>
          <div className="flex items-center gap-1.5">
            {Array.from({ length: beatsPerBar }, (_, i) => (
              <span
                key={i}
                className={`w-6 h-5 rounded flex items-center justify-center font-mono font-bold text-xs transition ${
                  countInBeat === i + 1
                    ? 'bg-amber-400 text-zinc-950 scale-110'
                    : 'bg-zinc-800 text-zinc-500'
                }`}
              >
                {i + 1}
              </span>
            ))}
          </div>
          <span className="text-[10px] text-amber-200/80 ml-auto">
            Recording starts right on Beat 1
          </span>
        </div>
      )}

      {/* Visual Beat Flash Bar (visible while recording in Mic-Safe mode) */}
      {micRecording && micSafeMode && (
        <div className="flex items-center gap-2 text-[11px] bg-zinc-900/90 border border-amber-500/30 rounded-md px-2.5 py-1">
          <span className="text-amber-300 font-semibold">Visual Beat (Speakers Muted):</span>
          <div className="flex items-center gap-1.5">
            {Array.from({ length: beatsPerBar }, (_, i) => (
              <span
                key={i}
                className={`w-6 h-5 rounded flex items-center justify-center font-mono font-bold text-xs transition ${
                  visualBeatIdx === i
                    ? i === 0
                      ? 'bg-amber-400 text-zinc-950 scale-110'
                      : 'bg-cyan-400 text-zinc-950 scale-105'
                    : 'bg-zinc-800 text-zinc-500'
                }`}
              >
                {i + 1}
              </span>
            ))}
          </div>
          <span className="text-[10px] text-zinc-500 ml-auto">
            {isDrum
              ? drumMode === 'beatbox'
                ? 'Beatbox Low/Mid/High on the beat'
                : 'Tap or clap the rhythm on the beat'
              : scaleLock
                ? 'Hum/whistle — snapping to active Scale'
                : 'Hum/whistle — Chromatic'}
          </span>
        </div>
      )}

      {/* Post-Take Quick Review Bar */}
      {lastTake && !micRecording && (
        <div className="flex items-center justify-between gap-2 text-xs bg-emerald-500/10 border border-emerald-500/30 rounded-md px-2.5 py-1">
          <span className="text-emerald-200 font-medium">
            Captured <strong>{lastTake.noteIds.length}</strong>{' '}
            {lastTake.noteIds.length === 1 ? 'note' : 'notes'} onto{' '}
            <strong>{activeStem?.name ?? 'stem'}</strong>.
          </span>
          <div className="flex items-center gap-1.5">
            <button
              onClick={handleUndoTake}
              className="flex items-center gap-1 px-2 py-0.5 rounded bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-zinc-200 text-[11px] font-semibold cursor-pointer"
            >
              <Undo2 className="w-3 h-3" />
              Undo Take
            </button>
            <button
              onClick={handleRerecord}
              className="flex items-center gap-1 px-2 py-0.5 rounded bg-rose-500/20 hover:bg-rose-500/30 border border-rose-500/40 text-rose-200 text-[11px] font-semibold cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              Re-record
            </button>
          </div>
        </div>
      )}

      {/* Error Message */}
      {micError && (
        <div className="text-[11px] text-rose-300 bg-rose-500/10 border border-rose-500/30 rounded-md px-2.5 py-1">
          Mic error: {micError}
        </div>
      )}
    </div>
  );
};
