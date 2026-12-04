import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Drum, Play, Plus, Sparkles, Trash2, Upload, Volume2, X } from 'lucide-react';
import { useDawStore } from '../store/useDawStore';
import { DRUM_LANES, StemId } from '../types/daw';
import { noteNameToMidi } from '../theory/musicTheory';
import { audioEngine } from '../audio/audioEngine';
import {
  CustomInstrumentEntry,
  getCustomInstruments,
  importOneShotSampleFile,
  subscribeCustomInstruments,
} from '../audio/customInstruments';
import {
  BUILTIN_DRUM_PIECES,
  BuiltinDrumPieceId,
  createDefaultDrumKitPads,
  CustomDrumKitDefinition,
  deleteCustomDrumKit,
  DRUM_KIT_RECIPES,
  DrumPadSlotConfig,
  DrumPieceCategory,
  getCustomDrumKitById,
  getCustomDrumKits,
  GM_DRUM_NOTE_NAMES,
  previewDrumKitGroove,
  previewDrumPadConfig,
  saveCustomDrumKit,
  subscribeCustomDrumKits,
} from '../audio/customDrumKits';

const CATEGORY_LABELS: Array<{ id: DrumPieceCategory; label: string }> = [
  { id: 'kick', label: 'Kicks' },
  { id: 'snare', label: 'Snares, Claps & Rims' },
  { id: 'hat', label: 'Hi-Hats & Shakers' },
  { id: 'perc', label: 'Percussion, Toms & Cowbell' },
  { id: 'fx', label: 'Crash & FX' },
];

// Display Kick -> Snare -> Clap -> Closed Hat -> Open Hat -> Perc -> Crash for intuitive kit building
const BUILDER_LANE_ORDER = [36, 38, 39, 42, 46, 45, 49];

function getAvailableSampleNotes(entry: CustomInstrumentEntry): Array<{ midi: number; label: string }> {
  const notes = Object.keys(entry.sampleUrls)
    .map((noteName) => {
      const midi = noteNameToMidi(noteName);
      const gmName = GM_DRUM_NOTE_NAMES[midi];
      return {
        midi,
        label: gmName ? `${midi} (${noteName}) · ${gmName}` : `${midi} (${noteName})`,
      };
    })
    .filter((n) => !Number.isNaN(n.midi))
    .sort((a, b) => a.midi - b.midi);
  return notes;
}

export const DrumKitBuilderModal: React.FC = () => {
  const isOpen = useDawStore((s) => s.drumKitBuilderOpen);
  const setDrumKitBuilderOpen = useDawStore((s) => s.setDrumKitBuilderOpen);
  const project = useDawStore((s) => s.project);
  const section = useDawStore((s) => s.getActiveSection());
  const activeStemId = useDawStore((s) => s.activeStemId);
  const setStemInstrument = useDawStore((s) => s.setStemInstrument);

  const [savedKits, setSavedKits] = useState<CustomDrumKitDefinition[]>(() => getCustomDrumKits());
  const [customInsts, setCustomInsts] = useState<CustomInstrumentEntry[]>(() =>
    getCustomInstruments(),
  );

  const [editingKitId, setEditingKitId] = useState<`custom:kit_${string}` | undefined>(undefined);
  const [kitName, setKitName] = useState('My Custom Kit');
  const [pads, setPads] = useState<Record<number, DrumPadSlotConfig>>(() =>
    createDefaultDrumKitPads(),
  );
  const [applyToAllStates, setApplyToAllStates] = useState(true);
  const [auditioningLane, setAuditioningLane] = useState<number | null>(null);
  const [testingBeat, setTestingBeat] = useState(false);

  const uploadLaneRef = useRef<number | null>(null);
  const wavInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const unsubKits = subscribeCustomDrumKits(() => setSavedKits(getCustomDrumKits()));
    const unsubInst = subscribeCustomInstruments(() => setCustomInsts(getCustomInstruments()));
    return () => {
      unsubKits();
      unsubInst();
    };
  }, []);

  // Target drum stem: active stem if it's a drum stem, otherwise 04_Percussion
  const targetStemId: StemId = section.stems[activeStemId]?.isDrum ? activeStemId : '04_Percussion';
  const targetStem = section.stems[targetStemId] ?? section.stems['04_Percussion'];

  // When opening, load the active drum stem's custom kit if it already uses one
  useEffect(() => {
    if (!isOpen) return;
    const currentInstId = targetStem?.instrumentId;
    if (currentInstId && currentInstId.startsWith('custom:kit_')) {
      const existing = getCustomDrumKitById(currentInstId);
      if (existing) {
        setEditingKitId(existing.id);
        setKitName(existing.name);
        setPads({ ...existing.pads });
        return;
      }
    }
    setEditingKitId(undefined);
    setKitName(`Custom Kit ${getCustomDrumKits().length + 1}`);
    setPads(createDefaultDrumKitPads());
  }, [isOpen, targetStem?.instrumentId]);

  const orderedLanes = useMemo(
    () =>
      BUILDER_LANE_ORDER.map((midi) => DRUM_LANES.find((l) => l.midi === midi)).filter(
        (l): l is (typeof DRUM_LANES)[number] => Boolean(l),
      ),
    [],
  );

  if (!isOpen) return null;

  const updatePad = (laneMidi: number, patch: Partial<DrumPadSlotConfig>) => {
    setPads((prev) => ({
      ...prev,
      [laneMidi]: {
        ...(prev[laneMidi] ?? createDefaultDrumKitPads()[laneMidi]),
        ...patch,
      },
    }));
  };

  const handleAuditionPad = async (laneMidi: number, overridePad?: DrumPadSlotConfig) => {
    const pad = overridePad ?? pads[laneMidi];
    if (!pad) return;
    setAuditioningLane(laneMidi);
    try {
      await previewDrumPadConfig(laneMidi, pad);
    } finally {
      window.setTimeout(() => setAuditioningLane((cur) => (cur === laneMidi ? null : cur)), 220);
    }
  };

  const handleTestBeat = async () => {
    if (testingBeat) return;
    setTestingBeat(true);
    try {
      await previewDrumKitGroove(pads, project.bpm);
    } finally {
      const beatMs = Math.ceil((60 / Math.max(60, project.bpm)) * 4 * 1000);
      window.setTimeout(() => setTestingBeat(false), beatMs);
    }
  };

  const handleSourceChange = (laneMidi: number, value: string) => {
    if (value.startsWith('builtin:')) {
      const pieceId = value.slice('builtin:'.length) as BuiltinDrumPieceId;
      const nextPad: DrumPadSlotConfig = {
        ...(pads[laneMidi] ?? createDefaultDrumKitPads()[laneMidi]),
        sourceType: 'builtin',
        builtinPieceId: pieceId,
      };
      updatePad(laneMidi, nextPad);
      void handleAuditionPad(laneMidi, nextPad);
    } else if (value.startsWith('sample:')) {
      const instId = value.slice('sample:'.length);
      const entry = customInsts.find((c) => c.id === instId);
      const availNotes = entry ? getAvailableSampleNotes(entry) : [];
      // Pick exact matching GM lane note if present, otherwise closest note or first note
      let defaultMidi = laneMidi;
      if (availNotes.length > 0) {
        const exact = availNotes.find((n) => n.midi === laneMidi);
        defaultMidi = exact ? exact.midi : availNotes[0].midi;
      }
      const nextPad: DrumPadSlotConfig = {
        ...(pads[laneMidi] ?? createDefaultDrumKitPads()[laneMidi]),
        sourceType: 'custom_sample',
        customInstrumentId: instId,
        sourceMidi: defaultMidi,
      };
      updatePad(laneMidi, nextPad);
      void handleAuditionPad(laneMidi, nextPad);
    }
  };

  const handleWavUploadForLane = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    const laneMidi = uploadLaneRef.current;
    e.target.value = '';
    if (!file || laneMidi === null) return;
    const entry = importOneShotSampleFile(file, laneMidi);
    const nextPad: DrumPadSlotConfig = {
      ...(pads[laneMidi] ?? createDefaultDrumKitPads()[laneMidi]),
      sourceType: 'custom_sample',
      customInstrumentId: entry.id,
      sourceMidi: laneMidi,
    };
    updatePad(laneMidi, nextPad);
    void handleAuditionPad(laneMidi, nextPad);
  };

  const handleLoadSavedKit = (kitId: string) => {
    if (!kitId) {
      setEditingKitId(undefined);
      setKitName(`Custom Kit ${savedKits.length + 1}`);
      setPads(createDefaultDrumKitPads());
      return;
    }
    const found = savedKits.find((k) => k.id === kitId);
    if (!found) return;
    setEditingKitId(found.id);
    setKitName(found.name);
    setPads({ ...found.pads });
  };

  const handleDeleteSavedKit = () => {
    if (!editingKitId) return;
    const idToDelete = editingKitId;
    deleteCustomDrumKit(idToDelete);
    if (targetStem?.instrumentId === idToDelete) {
      setStemInstrument(targetStemId, 'industrial_drum_kit', true);
    }
    setEditingKitId(undefined);
    setKitName(`Custom Kit ${getCustomDrumKits().length + 1}`);
    setPads(createDefaultDrumKitPads());
  };

  const handleSaveAndAssign = () => {
    const saved = saveCustomDrumKit(kitName, pads, editingKitId);
    // Invalidate any cached voice for this kit ID so live edits take effect immediately
    audioEngine.invalidateInstrumentVoices(saved.id);
    setStemInstrument(targetStemId, saved.id, applyToAllStates);
    setDrumKitBuilderOpen(false);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4">
      <div className="bg-zinc-900 border border-zinc-700 rounded-xl shadow-2xl max-w-3xl w-full max-h-[92vh] flex flex-col overflow-hidden">
        {/* Hidden single-pad .wav uploader */}
        <input
          ref={wavInputRef}
          type="file"
          accept=".wav,.mp3,.ogg,.flac"
          className="hidden"
          onChange={handleWavUploadForLane}
        />

        {/* Header */}
        <div className="px-4 py-3 border-b border-zinc-800 flex items-center justify-between bg-zinc-950/70">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-amber-500/20 border border-amber-500/40 flex items-center justify-center text-amber-300 shrink-0">
              <Drum className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-bold text-zinc-100 truncate">
                Custom Drum Kit Builder
              </h2>
              <p className="text-[11px] text-zinc-400 truncate">
                Mix &amp; match pieces from built-in kits, imported SoundFonts, or .wav one-shots per pad
              </p>
            </div>
          </div>
          <button
            onClick={() => setDrumKitBuilderOpen(false)}
            className="p-1.5 rounded hover:bg-zinc-800 text-zinc-400 hover:text-white cursor-pointer"
            title="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Kit Name, Saved Kits & Starter Recipes */}
        <div className="px-4 py-3 border-b border-zinc-800 bg-zinc-950/40 space-y-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex-1 min-w-[160px]">
              <label className="block text-[10px] font-bold uppercase tracking-wider text-zinc-500 mb-0.5">
                Kit Name
              </label>
              <input
                type="text"
                value={kitName}
                onChange={(e) => setKitName(e.target.value)}
                placeholder="e.g. French House 909"
                className="w-full px-2.5 py-1.5 rounded bg-zinc-950 border border-zinc-700 text-xs font-semibold text-zinc-100 focus:outline-none focus:border-amber-500"
              />
            </div>

            <div className="min-w-[170px]">
              <label className="block text-[10px] font-bold uppercase tracking-wider text-zinc-500 mb-0.5">
                Saved Custom Kits
              </label>
              <div className="flex items-center gap-1">
                <select
                  value={editingKitId ?? ''}
                  onChange={(e) => handleLoadSavedKit(e.target.value)}
                  className="flex-1 px-2 py-1.5 rounded bg-zinc-950 border border-zinc-700 text-xs text-zinc-200 focus:outline-none focus:border-amber-500 cursor-pointer"
                >
                  <option value="">+ New Custom Kit</option>
                  {savedKits.map((k) => (
                    <option key={k.id} value={k.id}>
                      {k.name}
                    </option>
                  ))}
                </select>
                {editingKitId && (
                  <button
                    onClick={handleDeleteSavedKit}
                    className="p-1.5 rounded bg-zinc-900 border border-zinc-700 text-zinc-400 hover:text-rose-400 hover:border-rose-500/40 cursor-pointer"
                    title="Delete this custom kit"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* 1-Click Starter Recipes */}
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-500 flex items-center gap-1 mr-1">
              <Sparkles className="w-3 h-3 text-amber-400" />
              Starter Mixes:
            </span>
            {DRUM_KIT_RECIPES.map((recipe) => (
              <button
                key={recipe.id}
                onClick={() => {
                  setPads({ ...recipe.pads });
                  if (!editingKitId) setKitName(recipe.name);
                }}
                className="px-2 py-0.5 rounded bg-zinc-800 hover:bg-amber-500/20 border border-zinc-700 hover:border-amber-500/40 text-[10px] font-medium text-zinc-300 hover:text-amber-200 cursor-pointer transition-colors"
              >
                {recipe.label}
              </button>
            ))}
          </div>
        </div>

        {/* 7 Drum Pad Rows */}
        <div className="flex-1 overflow-y-auto p-3 sm:p-4 space-y-2">
          {orderedLanes.map((lane) => {
            const pad = pads[lane.midi] ?? createDefaultDrumKitPads()[lane.midi];
            const isAuditioning = auditioningLane === lane.midi;
            const selectedCustomEntry =
              pad.sourceType === 'custom_sample' && pad.customInstrumentId
                ? customInsts.find((c) => c.id === pad.customInstrumentId)
                : undefined;
            const sampleNotes = selectedCustomEntry
              ? getAvailableSampleNotes(selectedCustomEntry)
              : [];
            const selectValue =
              pad.sourceType === 'custom_sample' && pad.customInstrumentId
                ? `sample:${pad.customInstrumentId}`
                : `builtin:${pad.builtinPieceId}`;

            return (
              <div
                key={lane.midi}
                className="p-2.5 rounded-lg bg-zinc-950/90 border border-zinc-800 flex flex-col sm:flex-row sm:items-center gap-2"
              >
                {/* Left: Audition Button + Pad Name */}
                <div className="flex items-center gap-2 sm:w-40 shrink-0">
                  <button
                    onClick={() => void handleAuditionPad(lane.midi)}
                    className={`w-8 h-8 rounded-lg flex items-center justify-center border transition-transform cursor-pointer shrink-0 ${
                      isAuditioning ? 'scale-95 brightness-125' : 'hover:brightness-110'
                    }`}
                    style={{
                      backgroundColor: `${lane.color}22`,
                      borderColor: `${lane.color}66`,
                      color: lane.color,
                    }}
                    title={`Audition ${lane.name}`}
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                  </button>
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-zinc-100 truncate">{lane.name}</div>
                    <div className="text-[10px] text-zinc-500">
                      {lane.shortName} · MIDI {lane.midi}
                    </div>
                  </div>
                </div>

                {/* Middle: Source Dropdown + Optional Sample Note Picker + Upload .wav */}
                <div className="flex-1 flex flex-wrap items-center gap-1.5 min-w-0">
                  <select
                    value={selectValue}
                    onChange={(e) => handleSourceChange(lane.midi, e.target.value)}
                    className="flex-1 min-w-[165px] px-2 py-1.5 rounded bg-zinc-900 border border-zinc-700 text-[11px] text-zinc-100 focus:outline-none focus:border-amber-500 cursor-pointer"
                  >
                    {customInsts.length > 0 && (
                      <optgroup label="Imported SoundFonts & Samples">
                        {customInsts.map((inst) => (
                          <option key={inst.id} value={`sample:${inst.id}`}>
                            {inst.isDrum ? '🥁 ' : '🎵 '}
                            {inst.name}
                          </option>
                        ))}
                      </optgroup>
                    )}
                    {CATEGORY_LABELS.map((cat) => (
                      <optgroup key={cat.id} label={`Built-In · ${cat.label}`}>
                        {BUILTIN_DRUM_PIECES.filter((p) => p.category === cat.id).map((piece) => (
                          <option key={piece.id} value={`builtin:${piece.id}`}>
                            {piece.label}
                          </option>
                        ))}
                      </optgroup>
                    ))}
                  </select>

                  {/* If a multi-sample SoundFont/SFZ is picked, allow choosing ANY note/piece from it */}
                  {selectedCustomEntry && sampleNotes.length > 1 && (
                    <select
                      value={pad.sourceMidi ?? sampleNotes[0].midi}
                      onChange={(e) => {
                        const nextMidi = Number(e.target.value);
                        const nextPad = { ...pad, sourceMidi: nextMidi };
                        updatePad(lane.midi, { sourceMidi: nextMidi });
                        void handleAuditionPad(lane.midi, nextPad);
                      }}
                      title="Pick which drum piece / note from this SoundFont plays on this pad"
                      className="max-w-[170px] px-2 py-1.5 rounded bg-zinc-900 border border-cyan-500/40 text-[11px] text-cyan-200 focus:outline-none focus:border-cyan-400 cursor-pointer"
                    >
                      {sampleNotes.map((n) => (
                        <option key={n.midi} value={n.midi}>
                          {n.label}
                        </option>
                      ))}
                    </select>
                  )}

                  {/* Quick 1-click .wav one-shot upload for this pad */}
                  <button
                    onClick={() => {
                      uploadLaneRef.current = lane.midi;
                      wavInputRef.current?.click();
                    }}
                    className="px-2 py-1.5 rounded bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-zinc-300 hover:text-white text-[10px] font-medium flex items-center gap-1 cursor-pointer shrink-0"
                    title={`Upload a .wav/.mp3 one-shot directly onto ${lane.name}`}
                  >
                    <Upload className="w-3 h-3" />
                    .wav
                  </button>
                </div>

                {/* Right: Tune & Volume Sliders */}
                <div className="flex items-center gap-3 sm:w-52 shrink-0">
                  <div className="flex-1">
                    <div className="flex items-center justify-between text-[9px] text-zinc-400">
                      <span>Tune</span>
                      <span className="font-mono text-zinc-300">
                        {pad.pitchSemitones > 0 ? `+${pad.pitchSemitones}` : pad.pitchSemitones} st
                      </span>
                    </div>
                    <input
                      type="range"
                      min={-12}
                      max={12}
                      step={1}
                      value={pad.pitchSemitones}
                      onChange={(e) =>
                        updatePad(lane.midi, { pitchSemitones: Number(e.target.value) })
                      }
                      onPointerUp={() => void handleAuditionPad(lane.midi)}
                      className="w-full h-1 accent-amber-400 cursor-pointer"
                    />
                  </div>
                  <div className="flex-1">
                    <div className="flex items-center justify-between text-[9px] text-zinc-400">
                      <span className="flex items-center gap-0.5">
                        <Volume2 className="w-2.5 h-2.5" />
                        Vol
                      </span>
                      <span className="font-mono text-zinc-300">
                        {Math.round((pad.gain ?? 1) * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0.1}
                      max={1.5}
                      step={0.05}
                      value={pad.gain ?? 1}
                      onChange={(e) => updatePad(lane.midi, { gain: Number(e.target.value) })}
                      onPointerUp={() => void handleAuditionPad(lane.midi)}
                      className="w-full h-1 accent-cyan-400 cursor-pointer"
                    />
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Footer */}
        <div className="px-4 py-3 border-t border-zinc-800 bg-zinc-950/80 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-3">
            <button
              onClick={() => void handleTestBeat()}
              disabled={testingBeat}
              className="px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 text-xs font-semibold text-zinc-100 flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              <Play className="w-3.5 h-3.5 text-amber-400 fill-current" />
              {testingBeat ? 'Playing Beat...' : 'Test 1-Bar Beat'}
            </button>

            <label className="flex items-center gap-1.5 text-[11px] text-zinc-300 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={applyToAllStates}
                onChange={(e) => setApplyToAllStates(e.target.checked)}
                className="accent-amber-500 rounded cursor-pointer"
              />
              Apply to all sections
            </label>
          </div>

          <div className="flex items-center gap-2">
            {editingKitId && (
              <button
                onClick={() => {
                  setEditingKitId(undefined);
                  setKitName(`${kitName} Copy`);
                }}
                className="px-2.5 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-xs text-zinc-300 flex items-center gap-1 cursor-pointer"
                title="Save as a new separate kit instead of overwriting"
              >
                <Plus className="w-3.5 h-3.5" />
                Save As New
              </button>
            )}
            <button
              onClick={handleSaveAndAssign}
              className="px-4 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-zinc-950 text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-lg shadow-amber-500/20"
            >
              <Check className="w-3.5 h-3.5" />
              Save &amp; Assign to {targetStem?.name ?? 'Percussion'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
