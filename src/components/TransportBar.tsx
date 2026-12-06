import React, { useEffect, useRef, useState } from 'react';
import {
  Circle,
  Download,
  FileArchive,
  Gamepad2,
  HelpCircle,
  Music,
  Music2,
  Pause,
  Pencil,
  Play,
  Plug,
  SlidersHorizontal,
  Sparkles,
  Square,
  Timer,
  Undo2,
  Upload,
  Usb,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useDawStore } from '../store/useDawStore';
import { formatPitchClassForScale, NOTE_NAMES, SCALES } from '../theory/musicTheory';
import { PitchClass, ScaleId, TimeSignature } from '../types/daw';
import { mcpBridge, McpConnectionStatus } from '../bridge/mcpBridge';

export const TransportBar: React.FC = () => {
  const project = useDawStore((s) => s.project);
  const section = useDawStore((s) => s.getActiveSection());
  const isPlaying = useDawStore((s) => s.isPlaying);
  const isRecording = useDawStore((s) => s.isRecording);
  const metronomeEnabled = useDawStore((s) => s.metronomeEnabled);
  const countInBeat = useDawStore((s) => s.countInBeat);
  const masterVolumeDb = useDawStore((s) => s.masterVolumeDb);
  const masterMuted = useDawStore((s) => s.masterMuted);
  const autoRemap = useDawStore((s) => s.autoRemapOnKeyChange);
  const undoCount = useDawStore((s) => s.undoStack.length);
  const midiSupported = useDawStore((s) => s.midiSupported);
  const midiDevices = useDawStore((s) => s.midiDevices);
  const selectedMidiDeviceId = useDawStore((s) => s.selectedMidiDeviceId);
  const simulatorOpen = useDawStore((s) => s.simulatorOpen);
  const simulatorEnabled = useDawStore((s) => s.simulatorEnabled);
  const sequencePlayIndex = useDawStore((s) => s.sequencePlayIndex);

  const togglePlay = useDawStore((s) => s.togglePlay);
  const stopPlayback = useDawStore((s) => s.stopPlayback);
  const toggleRecord = useDawStore((s) => s.toggleRecord);
  const toggleMetronome = useDawStore((s) => s.toggleMetronome);
  const setMasterVolume = useDawStore((s) => s.setMasterVolume);
  const toggleMasterMute = useDawStore((s) => s.toggleMasterMute);
  const setBpm = useDawStore((s) => s.setBpm);
  const setTimeSignature = useDawStore((s) => s.setTimeSignature);
  const setSectionBars = useDawStore((s) => s.setSectionBars);
  const setKeyAndScale = useDawStore((s) => s.setKeyAndScale);
  const setAutoRemap = useDawStore((s) => s.setAutoRemapOnKeyChange);
  const setPresetModalOpen = useDawStore((s) => s.setPresetModalOpen);
  const setInstrumentModalOpen = useDawStore((s) => s.setInstrumentModalOpen);
  const setExportModalOpen = useDawStore((s) => s.setExportModalOpen);
  const setSequenceModalOpen = useDawStore((s) => s.setSequenceModalOpen);
  const setSimulatorOpen = useDawStore((s) => s.setSimulatorOpen);
  const openHelpModal = useDawStore((s) => s.openHelpModal);
  const setSelectedMidiDeviceId = useDawStore((s) => s.setSelectedMidiDeviceId);
  const undo = useDawStore((s) => s.undo);
  const exportProjectJson = useDawStore((s) => s.exportProjectJson);
  const importProjectJson = useDawStore((s) => s.importProjectJson);
  const setProjectName = useDawStore((s) => s.setProjectName);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [editingTitle, setEditingTitle] = useState(false);
  const [draftTitle, setDraftTitle] = useState(project.name);
  const [mcpStatus, setMcpStatus] = useState<McpConnectionStatus>(() => mcpBridge.getStatus());

  useEffect(() => {
    setDraftTitle(project.name);
  }, [project.name]);

  const commitTitle = () => {
    if (draftTitle.trim()) {
      setProjectName(draftTitle);
    } else {
      setDraftTitle(project.name);
    }
    setEditingTitle(false);
  };

  useEffect(() => {
    return mcpBridge.subscribe(setMcpStatus);
  }, []);

  const handleExportJson = () => {
    const json = exportProjectJson();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${project.name.toLowerCase().replace(/[^a-z0-9]+/g, '_')}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const res = importProjectJson(text);
    if (!res.ok && res.error) {
      alert(res.error);
    }
    e.target.value = '';
  };

  const scaleInfo = SCALES[section.scaleId];
  const isBetaBuild =
    typeof window !== 'undefined' && window.location.pathname.includes('/beta/');

  return (
    <header className="studio-panel border-b select-none">
      {/* Slim 1-Row Mobile Header (< md) */}
      <div className="flex md:hidden items-center justify-between gap-1.5 px-2 py-1.5">
        {/* Compact Play / Stop / Rec / Click */}
        <div className="flex items-center bg-zinc-900 border border-zinc-800 rounded-md p-0.5">
          <button
            onClick={() => void togglePlay()}
            className={`px-2.5 py-1.5 rounded flex items-center gap-1 text-xs font-semibold transition cursor-pointer ${
              isPlaying ? 'bg-emerald-500 text-zinc-950' : 'text-zinc-200'
            }`}
            aria-label="Play or Pause"
          >
            {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
          </button>
          <button
            onClick={stopPlayback}
            className="p-1.5 rounded text-zinc-400 active:text-zinc-100 cursor-pointer"
            aria-label="Stop"
          >
            <Square className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={toggleRecord}
            className={`p-1.5 rounded transition cursor-pointer ${
              isRecording ? 'bg-rose-500/25 text-rose-400 animate-pulse' : 'text-zinc-400'
            }`}
            aria-label="Record"
          >
            <Circle className="w-3.5 h-3.5 fill-current" />
          </button>
          <button
            onClick={toggleMetronome}
            className={`p-1.5 rounded transition cursor-pointer ${
              metronomeEnabled ? 'bg-amber-500/20 text-amber-300' : 'text-zinc-400'
            }`}
            aria-label="Metronome Click"
          >
            <Timer className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Editable Song Title + Mood Presets + Beta indicator */}
        <div className="flex-1 min-w-0 flex items-center gap-1">
          <button
            onClick={() => setPresetModalOpen(true)}
            className="p-1.5 rounded-md bg-amber-500/15 border border-amber-500/40 text-amber-300 cursor-pointer shrink-0"
            title="Load Mood Preset or Blank Song"
            aria-label="Mood Presets"
          >
            <Sparkles className="w-3.5 h-3.5" />
          </button>
          {editingTitle ? (
            <input
              type="text"
              autoFocus
              value={draftTitle}
              onChange={(e) => setDraftTitle(e.target.value)}
              onBlur={commitTitle}
              onKeyDown={(e) => {
                if (e.key === 'Enter') commitTitle();
                if (e.key === 'Escape') {
                  setDraftTitle(project.name);
                  setEditingTitle(false);
                }
              }}
              className="flex-1 min-w-0 bg-zinc-900 border border-amber-500 rounded px-2 py-1 text-xs font-semibold text-zinc-100 focus:outline-none"
            />
          ) : (
            <button
              onClick={() => {
                setDraftTitle(project.name);
                setEditingTitle(true);
              }}
              className="flex-1 min-w-0 flex items-center justify-center gap-1 px-2 py-1.5 rounded-md bg-zinc-900 border border-zinc-800 text-zinc-100 text-xs font-medium cursor-pointer"
              title="Tap to rename song"
            >
              <span className="truncate">{project.name}</span>
              <Pencil className="w-3 h-3 text-zinc-500 shrink-0" />
              {isBetaBuild && (
                <span className="px-1 py-0.2 rounded bg-purple-500/30 text-[9px] font-mono font-bold text-purple-200 shrink-0">
                  BETA
                </span>
              )}
            </button>
          )}
        </div>

        {/* Undo + Mobile Settings Drawer Toggle */}
        <div className="flex items-center gap-1 shrink-0">
          <button
            onClick={undo}
            disabled={undoCount === 0}
            className="p-1.5 rounded-md bg-zinc-900 border border-zinc-800 text-zinc-300 disabled:opacity-35 cursor-pointer"
            aria-label="Undo"
          >
            <Undo2 className="w-4 h-4" />
          </button>
          <button
            onClick={() => setMobileMenuOpen((v) => !v)}
            className={`p-1.5 rounded-md border transition cursor-pointer ${
              mobileMenuOpen
                ? 'bg-cyan-500/20 border-cyan-400/60 text-cyan-200'
                : 'bg-zinc-900 border-zinc-800 text-zinc-300'
            }`}
            aria-label="Song Settings & Tools"
          >
            {mobileMenuOpen ? <X className="w-4 h-4" /> : <SlidersHorizontal className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* Mobile Count-In Banner */}
      {countInBeat !== null && (
        <div className="md:hidden px-3 py-1 bg-rose-500/20 border-t border-rose-500/40 text-center text-xs font-mono font-bold text-rose-200 animate-pulse">
          Count-In: {countInBeat}
        </div>
      )}

      {/* Collapsible Mobile Song Settings Drawer (< md) */}
      {mobileMenuOpen && (
        <div className="md:hidden px-3 py-2.5 border-t border-zinc-800 bg-zinc-950/95 space-y-2.5 text-xs">
          {/* BPM / Time Sig / Bars */}
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="text-[10px] uppercase text-zinc-400">BPM</span>
            <input
              type="number"
              min={50}
              max={220}
              value={project.bpm}
              onChange={(e) => setBpm(Number(e.target.value))}
              className="w-14 bg-zinc-900 border border-zinc-700 rounded px-1.5 py-1 text-center font-mono text-amber-300"
            />
            <select
              value={project.timeSignature}
              onChange={(e) => setTimeSignature(e.target.value as TimeSignature)}
              className="bg-zinc-900 border border-zinc-700 rounded px-2 py-1 font-mono text-zinc-200"
            >
              <option value="4/4">4/4</option>
              <option value="3/4">3/4</option>
              <option value="5/4">5/4</option>
            </select>
            <select
              value={section.bars}
              onChange={(e) => setSectionBars(Number(e.target.value))}
              className="bg-zinc-900 border border-zinc-700 rounded px-2 py-1 text-zinc-200"
            >
              <option value={2}>2 Bars</option>
              <option value={4}>4 Bars</option>
              <option value={8}>8 Bars</option>
              <option value={16}>16 Bars</option>
            </select>
          </div>

          {/* Key & Scale */}
          <div className="flex items-center gap-1.5">
            <span className="text-[10px] uppercase text-zinc-400 shrink-0">Key</span>
            <select
              value={section.root}
              onChange={(e) => setKeyAndScale(Number(e.target.value) as PitchClass, section.scaleId)}
              className="bg-zinc-900 border border-zinc-700 rounded px-2 py-1 font-semibold text-cyan-300"
            >
              {NOTE_NAMES.map((name, idx) => (
                <option key={name} value={idx}>
                  {formatPitchClassForScale(idx as PitchClass, idx as PitchClass, section.scaleId)}
                </option>
              ))}
            </select>
            <select
              value={section.scaleId}
              onChange={(e) => setKeyAndScale(section.root, e.target.value as ScaleId)}
              className="flex-1 min-w-0 bg-zinc-900 border border-zinc-700 rounded px-2 py-1 text-zinc-200"
            >
              {Object.values(SCALES).map((sc) => (
                <option key={sc.id} value={sc.id}>
                  {sc.name} — {sc.vibe}
                </option>
              ))}
            </select>
          </div>

          {/* Master Volume */}
          <div className="flex items-center gap-2">
            <button
              onClick={toggleMasterMute}
              className={masterMuted ? 'text-rose-400' : 'text-zinc-300'}
            >
              {masterMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>
            <input
              type="range"
              min={-40}
              max={4}
              step={1}
              value={masterMuted ? -40 : masterVolumeDb}
              onChange={(e) => setMasterVolume(Number(e.target.value))}
              className="flex-1 accent-amber-500"
            />
            <span className="font-mono text-[11px] text-zinc-400 w-10 text-right">
              {masterMuted ? 'MUTE' : `${masterVolumeDb}dB`}
            </span>
          </div>

          {/* Quick Studio Actions */}
          <div className="grid grid-cols-3 gap-1.5 pt-1">
            <button
              onClick={() => {
                setMobileMenuOpen(false);
                setInstrumentModalOpen(true);
              }}
              className="flex items-center justify-center gap-1 py-2 rounded-md bg-zinc-900 border border-zinc-700 text-cyan-300 font-semibold cursor-pointer"
            >
              <Music2 className="w-3.5 h-3.5" />
              .sf2/.sfz
            </button>
            <button
              onClick={() => {
                setMobileMenuOpen(false);
                setExportModalOpen(true);
              }}
              className="flex items-center justify-center gap-1 py-2 rounded-md bg-amber-500/20 border border-amber-500/50 text-amber-200 font-semibold cursor-pointer"
            >
              <FileArchive className="w-3.5 h-3.5" />
              Export
            </button>
            <button
              onClick={() => {
                setMobileMenuOpen(false);
                openHelpModal('quickstart');
              }}
              className="flex items-center justify-center gap-1 py-2 rounded-md bg-zinc-900 border border-zinc-700 text-amber-300 font-semibold cursor-pointer"
            >
              <HelpCircle className="w-3.5 h-3.5" />
              Guide
            </button>
            <button
              onClick={handleExportJson}
              className="flex items-center justify-center gap-1 py-1.5 rounded-md bg-zinc-900 border border-zinc-800 text-zinc-300 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Save
            </button>
            <button
              onClick={() => fileInputRef.current?.click()}
              className="flex items-center justify-center gap-1 py-1.5 rounded-md bg-zinc-900 border border-zinc-800 text-zinc-300 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              Load
            </button>
          </div>
        </div>
      )}

      {/* Full Desktop Header (>= md) */}
      <div className="hidden md:flex px-3 py-2 flex-wrap items-center justify-between gap-2">
        {/* Left: Brand & Quick-Start Mood Presets */}
        <div className="flex items-center gap-2.5">
          <div className="flex items-center gap-2 pr-2 border-r border-zinc-800">
            <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-amber-500 to-rose-600 flex items-center justify-center shadow-lg shadow-amber-500/20">
              <Music className="w-4 h-4 text-zinc-950" />
            </div>
            <div className="leading-tight">
              <div className="flex items-center gap-1.5 text-sm font-bold tracking-tight text-zinc-100">
                <span>TheoryDAW</span>
                {isBetaBuild && (
                  <span
                    className="px-1.5 py-0.5 rounded bg-purple-500/25 border border-purple-400/60 text-[9px] font-mono font-bold uppercase tracking-wider text-purple-200"
                    title="Experimental /beta/ preview build (uses isolated browser storage)"
                  >
                    Beta
                  </span>
                )}
              </div>
              <div className="text-[10px] text-zinc-400">Adaptive Game Studio</div>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            {editingTitle ? (
              <input
                type="text"
                autoFocus
                value={draftTitle}
                onChange={(e) => setDraftTitle(e.target.value)}
                onBlur={commitTitle}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') commitTitle();
                  if (e.key === 'Escape') {
                    setDraftTitle(project.name);
                    setEditingTitle(false);
                  }
                }}
                className="w-44 bg-zinc-900 border border-amber-500 rounded-md px-2 py-1 text-xs font-semibold text-zinc-100 focus:outline-none"
              />
            ) : (
              <button
                onClick={() => {
                  setDraftTitle(project.name);
                  setEditingTitle(true);
                }}
                className="group flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 hover:border-zinc-600 text-zinc-100 text-xs font-semibold transition cursor-pointer"
                title="Click to rename song"
              >
                <span className="max-w-[160px] truncate">{project.name}</span>
                <Pencil className="w-3 h-3 text-zinc-500 group-hover:text-amber-300 shrink-0" />
              </button>
            )}

            <button
              onClick={() => setPresetModalOpen(true)}
              className="flex items-center gap-1 px-2 py-1.5 rounded-md bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 text-amber-300 text-xs font-medium transition cursor-pointer"
              title="Load a 1-click Mood & Progression Starter Template or Blank Song"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Presets</span>
            </button>
          </div>
        </div>

      {/* Center: Transport + Tempo + Key/Scale */}
      <div className="flex flex-wrap items-center gap-2">
        {/* Play / Stop / Record */}
        <div className="flex items-center bg-zinc-900 border border-zinc-800 rounded-md p-0.5">
          <button
            onClick={() => void togglePlay()}
            className={`px-2.5 py-1 rounded flex items-center gap-1 text-xs font-semibold transition cursor-pointer ${
              isPlaying
                ? 'bg-emerald-500 text-zinc-950'
                : 'text-zinc-200 hover:bg-zinc-800'
            }`}
            title="Play / Pause (Spacebar)"
          >
            {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            {isPlaying ? 'Pause' : 'Play'}
          </button>
          <button
            onClick={stopPlayback}
            className="p-1.5 rounded text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800 transition cursor-pointer"
            title="Stop & Rewind"
          >
            <Square className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={toggleRecord}
            className={`px-2 py-1 rounded flex items-center gap-1 text-xs font-semibold transition cursor-pointer ${
              isRecording
                ? 'bg-rose-500/20 text-rose-400 border border-rose-500/50 animate-pulse'
                : 'text-zinc-400 hover:text-rose-300 hover:bg-zinc-800'
            }`}
            title="Arm Live Quantized Recording (plays a 1-bar count-in before recording on QWERTY or Mini MIDI keyboard)"
          >
            <Circle className="w-3 h-3 fill-current" />
            Rec
          </button>
          <button
            onClick={toggleMetronome}
            className={`px-2 py-1 rounded flex items-center gap-1 text-xs font-semibold transition cursor-pointer ${
              metronomeEnabled
                ? 'bg-amber-500/20 text-amber-300 border border-amber-500/50'
                : 'text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800'
            }`}
            title="Toggle Metronome Click Track during playback"
          >
            <Timer className="w-3.5 h-3.5" />
            Click
          </button>
        </div>

        {countInBeat !== null && (
          <span className="px-2.5 py-1 rounded-md bg-rose-500/25 border border-rose-400/60 text-rose-200 text-xs font-mono font-bold animate-pulse">
            Count-In: {countInBeat}
          </span>
        )}

        {isPlaying && sequencePlayIndex !== null && (project.songSequence?.length ?? 0) > 0 && (
          <button
            onClick={() => setSequenceModalOpen(true)}
            className="px-2 py-1 rounded-md bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-emerald-200 text-[11px] font-mono font-semibold cursor-pointer transition"
            title="Playing Song Sequence — click to open Song Sequence window"
          >
            Seq {sequencePlayIndex + 1}/{project.songSequence!.length}
          </button>
        )}

        {/* BPM & Time Signature & Bars */}
        <div className="flex items-center gap-1.5 bg-zinc-900 border border-zinc-800 rounded-md px-2 py-1 text-xs">
          <label className="text-zinc-400 text-[10px] uppercase">BPM</label>
          <input
            type="number"
            min={50}
            max={220}
            value={project.bpm}
            onChange={(e) => setBpm(Number(e.target.value))}
            className="w-12 bg-zinc-950 border border-zinc-700 rounded px-1.5 py-0.5 text-center font-mono text-amber-300 focus:outline-none focus:border-amber-500"
          />
          <span className="text-zinc-700">|</span>
          <select
            value={project.timeSignature}
            onChange={(e) => setTimeSignature(e.target.value as TimeSignature)}
            className="bg-zinc-950 border border-zinc-700 rounded px-1.5 py-0.5 font-mono text-zinc-200 focus:outline-none focus:border-amber-500"
            title="Time Signature"
          >
            <option value="4/4">4/4</option>
            <option value="3/4">3/4</option>
            <option value="5/4">5/4</option>
          </select>
          <select
            value={section.bars}
            onChange={(e) => setSectionBars(Number(e.target.value))}
            className="bg-zinc-950 border border-zinc-700 rounded px-1.5 py-0.5 text-zinc-200 focus:outline-none focus:border-amber-500"
            title="Loop Length in Bars"
          >
            <option value={2}>2 Bars</option>
            <option value={4}>4 Bars</option>
            <option value={8}>8 Bars</option>
            <option value={16}>16 Bars</option>
          </select>
        </div>

        {/* Key & Scale with Beginner Vibe */}
        <div className="flex items-center gap-1.5 bg-zinc-900 border border-zinc-800 rounded-md px-2 py-1 text-xs">
          <span className="text-zinc-400 text-[10px] uppercase">Key</span>
          <select
            value={section.root}
            onChange={(e) => setKeyAndScale(Number(e.target.value) as PitchClass, section.scaleId)}
            className="bg-zinc-950 border border-zinc-700 rounded px-1.5 py-0.5 font-semibold text-cyan-300 focus:outline-none focus:border-cyan-500"
          >
            {NOTE_NAMES.map((name, idx) => (
              <option key={name} value={idx}>
                {formatPitchClassForScale(idx as PitchClass, idx as PitchClass, section.scaleId)}
              </option>
            ))}
          </select>
          <select
            value={section.scaleId}
            onChange={(e) => setKeyAndScale(section.root, e.target.value as ScaleId)}
            className="bg-zinc-950 border border-zinc-700 rounded px-1.5 py-0.5 text-zinc-200 focus:outline-none focus:border-cyan-500 max-w-[195px]"
            title={scaleInfo.description}
          >
            {Object.values(SCALES).map((sc) => (
              <option key={sc.id} value={sc.id}>
                {sc.name} — {sc.vibe}
              </option>
            ))}
          </select>
          <label
            className="flex items-center gap-1 text-[10px] text-zinc-400 cursor-pointer pl-1 border-l border-zinc-800"
            title="Automatically transpose & snap existing notes when you switch Key or Scale"
          >
            <input
              type="checkbox"
              checked={autoRemap}
              onChange={(e) => setAutoRemap(e.target.checked)}
              className="accent-cyan-500"
            />
            Auto-Remap
          </label>
        </div>
      </div>

      {/* Right: Main Volume + Simulator Toggle + Mini USB MIDI Status + Undo + JSON Save/Load */}
      <div className="flex items-center gap-1.5">
        {/* Main / Master Volume */}
        <div
          className="flex items-center gap-1.5 bg-zinc-900 border border-zinc-800 rounded-md px-2 py-1"
          title="Main Output Volume (click speaker to mute)"
        >
          <button
            onClick={toggleMasterMute}
            className={`cursor-pointer transition ${
              masterMuted ? 'text-rose-400 hover:text-rose-300' : 'text-zinc-300 hover:text-amber-300'
            }`}
            title={masterMuted ? 'Unmute Main Output' : 'Mute Main Output'}
          >
            {masterMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
          </button>
          <input
            type="range"
            min={-40}
            max={4}
            step={1}
            value={masterMuted ? -40 : masterVolumeDb}
            onChange={(e) => setMasterVolume(Number(e.target.value))}
            className="w-20 h-1 accent-amber-500 cursor-pointer"
            aria-label="Main Volume"
          />
          <span className="text-[10px] font-mono text-zinc-400 w-9 text-right">
            {masterMuted ? 'MUTE' : `${masterVolumeDb}dB`}
          </span>
        </div>

        <button
          onClick={() => setSimulatorOpen(!simulatorOpen)}
          className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-xs font-semibold transition cursor-pointer ${
            simulatorOpen || simulatorEnabled
              ? 'bg-emerald-500/20 border-emerald-400/70 text-emerald-200'
              : 'bg-zinc-900 border-zinc-800 text-zinc-300 hover:bg-zinc-800'
          }`}
          title="Open Game State Simulator to test live state transitions, intensity layering & gameplay scenarios"
        >
          <Gamepad2 className="w-3.5 h-3.5" />
          <span>Simulator</span>
          {simulatorEnabled && (
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
          )}
        </button>

        <button
          onClick={() => setInstrumentModalOpen(true)}
          className="flex items-center gap-1 px-2 py-1 rounded-md bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-cyan-300 text-xs font-medium transition cursor-pointer"
          title="Import custom .sf2 SoundFonts, .sfz (.zip) instruments, or .wav/.ogg samples"
        >
          <Music2 className="w-3.5 h-3.5" />
          <span>.sf2/.sfz</span>
        </button>

        <button
          onClick={() => setExportModalOpen(true)}
          className="flex items-center gap-1 px-2.5 py-1 rounded-md bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/50 text-amber-200 text-xs font-semibold transition cursor-pointer"
          title="Export loop-ready .wav stems, .mid files, music_manifest.json & Unity C# scripts (.zip)"
        >
          <FileArchive className="w-3.5 h-3.5" />
          <span>Export</span>
        </button>

        {/* Local MCP WebSocket Bridge Toggle */}
        <button
          onClick={() => mcpBridge.toggle()}
          className={`flex items-center gap-1.5 px-2 py-1 rounded-md border text-xs font-medium transition cursor-pointer ${
            mcpStatus === 'connected'
              ? 'bg-emerald-500/15 border-emerald-500/50 text-emerald-300'
              : mcpStatus === 'connecting'
                ? 'bg-amber-500/15 border-amber-500/40 text-amber-300'
                : 'bg-zinc-900 hover:bg-zinc-800 border-zinc-800 text-zinc-400 hover:text-zinc-200'
          }`}
          title={
            mcpStatus === 'connected'
              ? 'Connected to local MCP server (ws://localhost:4321). Click to disconnect.'
              : mcpStatus === 'connecting'
                ? 'Waiting for local MCP server on ws://localhost:4321 (run mcp-server/index.mjs). Click to cancel.'
                : 'Connect to local TheoryDAW MCP server (ws://localhost:4321) so AI assistants can lay out drums, chords & melodies live'
          }
        >
          <Plug className="w-3.5 h-3.5" />
          <span>
            {mcpStatus === 'connected'
              ? 'MCP Live'
              : mcpStatus === 'connecting'
                ? 'MCP...'
                : 'MCP'}
          </span>
          {mcpStatus !== 'disconnected' && (
            <span
              className={`w-1.5 h-1.5 rounded-full ${
                mcpStatus === 'connected' ? 'bg-emerald-400' : 'bg-amber-400 animate-pulse'
              }`}
            />
          )}
        </button>

        {/* Mini USB MIDI Keyboard Indicator */}
        <div
          className={`flex items-center gap-1.5 px-2 py-1 rounded-md border text-xs ${
            midiDevices.length > 0
              ? 'bg-emerald-500/10 border-emerald-500/40 text-emerald-300'
              : 'bg-zinc-900 border-zinc-800 text-zinc-400'
          }`}
          title={
            !midiSupported
              ? 'Web MIDI not supported in this browser (use Chrome/Edge for USB MIDI keyboards)'
              : midiDevices.length > 0
                ? 'Mini USB MIDI keyboard connected! White keys auto-map to scale when Scale-Lock is ON.'
                : 'Plug in a mini USB MIDI keyboard — it will auto-detect here.'
          }
        >
          <Usb className="w-3.5 h-3.5" />
          {midiDevices.length > 0 ? (
            <select
              value={selectedMidiDeviceId}
              onChange={(e) => setSelectedMidiDeviceId(e.target.value)}
              className="bg-transparent text-emerald-300 text-xs focus:outline-none max-w-[125px] truncate"
            >
              <option value="all" className="bg-zinc-900">
                All MIDI ({midiDevices.length})
              </option>
              {midiDevices.map((d) => (
                <option key={d.id} value={d.id} className="bg-zinc-900">
                  {d.name}
                </option>
              ))}
            </select>
          ) : (
            <span className="text-[11px]">{midiSupported ? 'MIDI Ready' : 'No MIDI'}</span>
          )}
        </div>

        <button
          onClick={undo}
          disabled={undoCount === 0}
          className="p-1.5 rounded-md bg-zinc-900 border border-zinc-800 text-zinc-300 hover:bg-zinc-800 disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
          title="Undo last edit"
        >
          <Undo2 className="w-3.5 h-3.5" />
        </button>

        <button
          onClick={handleExportJson}
          className="p-1.5 rounded-md bg-zinc-900 border border-zinc-800 text-zinc-300 hover:bg-zinc-800 cursor-pointer"
          title="Save Project (.json)"
        >
          <Download className="w-3.5 h-3.5" />
        </button>

        <button
          onClick={() => fileInputRef.current?.click()}
          className="p-1.5 rounded-md bg-zinc-900 border border-zinc-800 text-zinc-300 hover:bg-zinc-800 cursor-pointer"
          title="Load Project (.json)"
        >
          <Upload className="w-3.5 h-3.5" />
        </button>
        <input
          ref={fileInputRef}
          type="file"
          accept=".json"
          className="hidden"
          onChange={(e) => void handleImportJson(e)}
        />

        <button
          onClick={() => openHelpModal('quickstart')}
          className="flex items-center gap-1 px-2 py-1.5 rounded-md bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-amber-300 text-xs font-semibold cursor-pointer transition"
          title="Open TheoryDAW Studio Guide (workflows, music theory, adaptive music, SoundFonts & Unity)"
        >
          <HelpCircle className="w-3.5 h-3.5" />
          Guide
        </button>
      </div>
      </div>
    </header>
  );
};
