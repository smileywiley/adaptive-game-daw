import React, { useEffect, useState } from 'react';
import { Drum, Plus, RotateCcw, SlidersHorizontal, Trash2, Volume2, VolumeX, X } from 'lucide-react';
import { useDawStore } from '../store/useDawStore';
import {
  getSectionStemIds,
  InstrumentPresetId,
  isCustomStemId,
  StemId,
  StemRole,
  StemToneSettings,
} from '../types/daw';
import { INSTRUMENT_PRESETS } from '../audio/synthBank';
import {
  CustomInstrumentEntry,
  getCustomInstruments,
  subscribeCustomInstruments,
} from '../audio/customInstruments';
import {
  CustomDrumKitDefinition,
  getCustomDrumKits,
  subscribeCustomDrumKits,
} from '../audio/customDrumKits';

interface CustomStemTemplate {
  id: string;
  label: string;
  desc: string;
  name: string;
  shortLabel: string;
  color: string;
  role: StemRole;
  isDrum: boolean;
  instrumentId: InstrumentPresetId;
  tone?: StemToneSettings;
}

const CUSTOM_STEM_TEMPLATES: CustomStemTemplate[] = [
  {
    id: 'drums',
    label: 'Extra Drums / Perc',
    desc: '2nd drum kit, 909/808 layer, or percussion',
    name: 'Drums 2',
    shortLabel: 'Drums 2',
    color: '#f97316',
    role: 'drums',
    isDrum: true,
    instrumentId: 'industrial_drum_kit',
  },
  {
    id: 'voices',
    label: 'Voices / Choir',
    desc: 'Lush vocal pad or choir harmony layer',
    name: 'Voices / Choir',
    shortLabel: 'Voices',
    color: '#ec4899',
    role: 'voices',
    isDrum: false,
    instrumentId: 'dark_analog_pad',
    tone: { attackSec: 0.28, releaseSec: 0.9, reverbWet: 0.4 },
  },
  {
    id: 'strings',
    label: 'Strings / Pad',
    desc: 'Smooth bowed violins, strings, or synth pad',
    name: 'Strings',
    shortLabel: 'Strings',
    color: '#a78bfa',
    role: 'pad',
    isDrum: false,
    instrumentId: 'retro_rpg_strings',
    tone: { attackSec: 0.22, releaseSec: 0.85, reverbWet: 0.35 },
  },
  {
    id: 'arp',
    label: 'Arp / Rhythm Synth',
    desc: 'Extra arpeggio, plucked guitar, or clavinet',
    name: 'Synth Arp',
    shortLabel: 'Arp 2',
    color: '#22d3ee',
    role: 'pulse',
    isDrum: false,
    instrumentId: 'neon_arp_pluck',
  },
  {
    id: 'bass',
    label: 'Sub / Synth Bass',
    desc: 'Extra sub-bass or funky slap bass layer',
    name: 'Sub Bass',
    shortLabel: 'Bass 2',
    color: '#10b981',
    role: 'bass',
    isDrum: false,
    instrumentId: 'cyberpunk_reese_bass',
  },
  {
    id: 'lead',
    label: 'Counter-Melody / Lead',
    desc: '2nd lead synth, brass, or solo instrument',
    name: 'Lead 2',
    shortLabel: 'Lead 2',
    color: '#fbbf24',
    role: 'lead',
    isDrum: false,
    instrumentId: 'dystopian_brass_lead',
  },
];

interface ToneQuickPreset {
  id: string;
  label: string;
  title: string;
  tone: StemToneSettings | undefined;
}

const MELODIC_TONE_PRESETS: ToneQuickPreset[] = [
  {
    id: 'default',
    label: 'Default',
    title: 'Restore instrument factory envelope and dry signal',
    tone: undefined,
  },
  {
    id: 'smooth_bow',
    label: 'Smooth Bow',
    title: 'Soft bowed fade-in + lingering release tail + concert hall reverb (great for violins & strings)',
    tone: { attackSec: 0.22, releaseSec: 0.85, reverbWet: 0.35 },
  },
  {
    id: 'lush_pad',
    label: 'Lush Pad',
    title: 'Slow dreamy swell + long release + wide hall reverb',
    tone: { attackSec: 0.55, releaseSec: 1.5, reverbWet: 0.55 },
  },
  {
    id: 'pluck',
    label: 'Crisp',
    title: 'Fast snappy attack + tight release',
    tone: { attackSec: 0.005, releaseSec: 0.18, reverbWet: 0.08 },
  },
];

function formatSecLabel(sec: number | undefined): string {
  if (sec === undefined) return 'Auto';
  if (sec < 0.1) return `${Math.round(sec * 1000)}ms`;
  return `${sec.toFixed(2)}s`;
}

export const StemSidebar: React.FC = () => {
  const project = useDawStore((s) => s.project);
  const section = useDawStore((s) => s.getActiveSection());
  const activeStemId = useDawStore((s) => s.activeStemId);
  const setActiveStem = useDawStore((s) => s.setActiveStem);
  const setStemInstrument = useDawStore((s) => s.setStemInstrument);
  const setStemVolume = useDawStore((s) => s.setStemVolume);
  const setStemTone = useDawStore((s) => s.setStemTone);
  const setStemIntensityRange = useDawStore((s) => s.setStemIntensityRange);
  const toggleStemMute = useDawStore((s) => s.toggleStemMute);
  const toggleStemSolo = useDawStore((s) => s.toggleStemSolo);
  const clearStemNotes = useDawStore((s) => s.clearStemNotes);
  const addCustomStem = useDawStore((s) => s.addCustomStem);
  const removeCustomStem = useDawStore((s) => s.removeCustomStem);
  const renameStem = useDawStore((s) => s.renameStem);
  const setDrumKitBuilderOpen = useDawStore((s) => s.setDrumKitBuilderOpen);

  const [applyAllStates, setApplyAllStates] = useState(false);
  const [openToneStemId, setOpenToneStemId] = useState<StemId | null>(null);
  const [addMenuOpen, setAddMenuOpen] = useState(false);
  const [customInstruments, setCustomInstruments] = useState<CustomInstrumentEntry[]>(() =>
    getCustomInstruments(),
  );
  const [customDrumKits, setCustomDrumKits] = useState<CustomDrumKitDefinition[]>(() =>
    getCustomDrumKits(),
  );

  useEffect(() => {
    const unsubInst = subscribeCustomInstruments(() => {
      setCustomInstruments(getCustomInstruments());
    });
    const unsubKits = subscribeCustomDrumKits(() => {
      setCustomDrumKits(getCustomDrumKits());
    });
    return () => {
      unsubInst();
      unsubKits();
    };
  }, []);

  const stemIds = getSectionStemIds(section);
  const analogInstruments = INSTRUMENT_PRESETS.filter((i) => i.bank === 'Dark Analog / Cyberpunk');
  const retroInstruments = INSTRUMENT_PRESETS.filter((i) => i.bank === 'Retro 16-Bit / GM');
  const acousticInstruments = INSTRUMENT_PRESETS.filter((i) => i.bank === 'Acoustic / Plucked');

  const handleAddTemplate = (tpl: CustomStemTemplate) => {
    addCustomStem({
      name: tpl.name,
      shortLabel: tpl.shortLabel,
      color: tpl.color,
      role: tpl.role,
      isDrum: tpl.isDrum,
      instrumentId: tpl.instrumentId,
      tone: tpl.tone,
    });
    setAddMenuOpen(false);
  };

  return (
    <aside className="w-full md:w-64 shrink-0 studio-panel md:border-r flex flex-col overflow-y-auto select-none">
      <div className="px-3 py-2 border-b border-zinc-800/80 space-y-1.5">
        <div className="flex items-center justify-between gap-1">
          <div>
            <h2 className="text-xs font-bold uppercase tracking-wider text-zinc-300">
              Vertical Stems
            </h2>
            <p className="text-[10px] text-zinc-500">
              {stemIds.length} Layers · Double-click name to rename
            </p>
          </div>
          <button
            onClick={() => setAddMenuOpen((v) => !v)}
            className={`inline-flex items-center gap-1 px-2 py-1 rounded border text-[10px] font-semibold transition cursor-pointer ${
              addMenuOpen
                ? 'bg-amber-500/20 border-amber-500/60 text-amber-200'
                : 'bg-zinc-900 hover:bg-zinc-800 border-zinc-700 text-amber-300'
            }`}
            title="Add a new vertical stem layer (Extra Drums, Voices/Choir, Strings, Arp, Bass, or Lead)"
          >
            <Plus className="w-3 h-3" />
            Add Stem
          </button>
        </div>

        {/* Add Stem Template Picker */}
        {addMenuOpen && (
          <div className="p-2 rounded-lg bg-zinc-950 border border-amber-500/40 space-y-1">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-bold uppercase tracking-wider text-amber-300">
                Choose New Stem Type
              </span>
              <button
                onClick={() => setAddMenuOpen(false)}
                className="text-zinc-500 hover:text-zinc-200 cursor-pointer"
                aria-label="Close Add Stem menu"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
            <div className="grid grid-cols-1 gap-1">
              {CUSTOM_STEM_TEMPLATES.map((tpl) => (
                <button
                  key={tpl.id}
                  onClick={() => handleAddTemplate(tpl)}
                  className="w-full text-left px-2 py-1.5 rounded bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 hover:border-zinc-600 transition cursor-pointer flex items-center gap-2"
                >
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: tpl.color }}
                  />
                  <div className="min-w-0">
                    <div className="text-[11px] font-semibold text-zinc-100 truncate">
                      {tpl.label}
                    </div>
                    <div className="text-[9px] text-zinc-400 truncate">{tpl.desc}</div>
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}

        {project.sections.length > 1 && (
          <label
            className="flex items-center gap-1.5 text-[10px] text-zinc-400 hover:text-zinc-200 cursor-pointer"
            title="When checked, changing a stem’s instrument or Sound Shaping applies to all game states at once"
          >
            <input
              type="checkbox"
              checked={applyAllStates}
              onChange={(e) => setApplyAllStates(e.target.checked)}
              className="accent-amber-500"
            />
            Apply instrument &amp; tone to all states
          </label>
        )}
      </div>

      <div className="p-2 space-y-2 flex-1">
        {stemIds.map((stemId) => {
          const stem = section.stems[stemId];
          if (!stem) return null;
          const isActive = activeStemId === stemId;
          const isToneOpen = openToneStemId === stemId;
          const isCustom = isCustomStemId(stemId);
          const hasCustomTone = Boolean(
            stem.tone &&
              (stem.tone.attackSec !== undefined ||
                stem.tone.releaseSec !== undefined ||
                (stem.tone.reverbWet !== undefined && stem.tone.reverbWet > 0)),
          );

          return (
            <div
              key={stemId}
              onClick={() => setActiveStem(stemId)}
              className={`rounded-lg border p-2.5 transition cursor-pointer ${
                isActive
                  ? 'bg-zinc-800/85 border-zinc-500 shadow-md'
                  : 'bg-zinc-950/60 border-zinc-800/90 hover:border-zinc-700'
              }`}
            >
              {/* Header Row */}
              <div className="flex items-center justify-between gap-1.5 mb-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: stem.color }}
                  />
                  <div
                    className="truncate"
                    onDoubleClick={(e) => {
                      e.stopPropagation();
                      const next = window.prompt('Rename stem:', stem.name);
                      if (next && next.trim()) renameStem(stemId, next.trim());
                    }}
                    title="Double-click to rename stem"
                  >
                    <div className="text-xs font-semibold text-zinc-100 truncate">
                      {stem.name}
                    </div>
                    <div className="text-[10px] text-zinc-500 font-mono">
                      {stem.notes.length} notes · Int ≥{Math.round(stem.intensityMin * 100)}%
                    </div>
                  </div>
                </div>

                {/* Mute / Solo / Tone / Clear / Remove Custom */}
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      toggleStemMute(stemId);
                    }}
                    className={`w-6 h-6 rounded text-[10px] font-bold flex items-center justify-center border transition cursor-pointer ${
                      stem.muted
                        ? 'bg-rose-500/20 border-rose-500/60 text-rose-300'
                        : 'bg-zinc-900 border-zinc-700 text-zinc-400 hover:text-zinc-200'
                    }`}
                    title="Mute stem"
                  >
                    M
                  </button>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      toggleStemSolo(stemId);
                    }}
                    className={`w-6 h-6 rounded text-[10px] font-bold flex items-center justify-center border transition cursor-pointer ${
                      stem.solo
                        ? 'bg-amber-500/25 border-amber-500/70 text-amber-300'
                        : 'bg-zinc-900 border-zinc-700 text-zinc-400 hover:text-zinc-200'
                    }`}
                    title="Solo stem"
                  >
                    S
                  </button>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      setOpenToneStemId((prev) => (prev === stemId ? null : stemId));
                    }}
                    className={`w-6 h-6 rounded flex items-center justify-center border transition cursor-pointer ${
                      isToneOpen || hasCustomTone
                        ? 'bg-cyan-500/20 border-cyan-500/60 text-cyan-300'
                        : 'bg-zinc-900 border-zinc-700 text-zinc-400 hover:text-zinc-200'
                    }`}
                    title="Sound Shaping: Fade-In (Attack), Tail (Release) & Hall Reverb"
                  >
                    <SlidersHorizontal className="w-3 h-3" />
                  </button>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      clearStemNotes(stemId);
                    }}
                    className="w-6 h-6 rounded flex items-center justify-center bg-zinc-900 hover:bg-rose-950/60 border border-zinc-800 text-zinc-500 hover:text-rose-300 transition cursor-pointer"
                    title="Clear all notes in this stem"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                  {isCustom && (
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        removeCustomStem(stemId);
                      }}
                      className="w-6 h-6 rounded flex items-center justify-center bg-zinc-900 hover:bg-rose-950/80 border border-zinc-800 text-zinc-500 hover:text-rose-300 transition cursor-pointer"
                      title="Delete this custom stem from all sections"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </div>
              </div>

              {/* Instrument Selector (+ Custom Drum Kit Builder button on drum stems) */}
              <div className="flex items-center gap-1 mb-2" onClick={(e) => e.stopPropagation()}>
                <select
                  value={stem.instrumentId}
                  onChange={(e) =>
                    setStemInstrument(stemId, e.target.value as InstrumentPresetId, applyAllStates)
                  }
                  className="flex-1 min-w-0 bg-zinc-950 border border-zinc-800 rounded px-2 py-1 text-[11px] text-zinc-200 focus:outline-none focus:border-amber-500"
                >
                  <optgroup label="Dark Analog / Cyberpunk">
                    {analogInstruments
                      .filter((i) => i.isDrum === stem.isDrum)
                      .map((inst) => (
                        <option key={inst.id} value={inst.id}>
                          {inst.name}
                        </option>
                      ))}
                  </optgroup>
                  <optgroup label="Retro 16-Bit / GM">
                    {retroInstruments
                      .filter((i) => i.isDrum === stem.isDrum)
                      .map((inst) => (
                        <option key={inst.id} value={inst.id}>
                          {inst.name}
                        </option>
                      ))}
                  </optgroup>
                  {!stem.isDrum && (
                    <optgroup label="Acoustic / Plucked">
                      {acousticInstruments.map((inst) => (
                        <option key={inst.id} value={inst.id}>
                          {inst.name}
                        </option>
                      ))}
                    </optgroup>
                  )}
                  {stem.isDrum && customDrumKits.length > 0 && (
                    <optgroup label="Custom Drum Kits">
                      {customDrumKits.map((kit) => (
                        <option key={kit.id} value={kit.id}>
                          🥁 {kit.name}
                        </option>
                      ))}
                    </optgroup>
                  )}
                  {customInstruments.some((inst) => inst.isDrum === stem.isDrum) && (
                    <optgroup label="Custom Imported (.sf2 / .sfz / .wav)">
                      {customInstruments
                        .filter((inst) => inst.isDrum === stem.isDrum)
                        .map((inst) => (
                          <option key={inst.id} value={inst.id}>
                            {inst.name}
                          </option>
                        ))}
                    </optgroup>
                  )}
                </select>
                {stem.isDrum && (
                  <button
                    onClick={() => {
                      setActiveStem(stemId);
                      setDrumKitBuilderOpen(true);
                    }}
                    className="px-1.5 py-1 rounded bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 text-amber-300 text-[10px] font-semibold flex items-center gap-1 shrink-0 cursor-pointer transition"
                    title="Mix & match custom drum pieces per pad (Kick, Snare, Hats, Perc)"
                  >
                    <Drum className="w-3 h-3" />
                    Kit
                  </button>
                )}
              </div>

              {/* Volume Slider */}
              <div
                className="flex items-center gap-2 mb-1.5"
                onClick={(e) => e.stopPropagation()}
              >
                {stem.muted ? (
                  <VolumeX className="w-3.5 h-3.5 text-zinc-500 shrink-0" />
                ) : (
                  <Volume2 className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                )}
                <input
                  type="range"
                  min={-30}
                  max={4}
                  step={1}
                  value={stem.volumeDb}
                  onChange={(e) => setStemVolume(stemId, Number(e.target.value))}
                  className="w-full h-1 accent-amber-500 cursor-pointer"
                />
                <span className="text-[10px] font-mono text-zinc-400 w-8 text-right">
                  {stem.volumeDb}dB
                </span>
              </div>

              {/* Vertical Intensity Entry Threshold */}
              <div
                className="flex items-center gap-2"
                onClick={(e) => e.stopPropagation()}
                title="Intensity threshold where this stem fades in during Game State Simulation"
              >
                <span className="text-[9px] uppercase text-zinc-500 w-7 shrink-0">Int≥</span>
                <input
                  type="range"
                  min={0}
                  max={0.9}
                  step={0.05}
                  value={stem.intensityMin}
                  onChange={(e) => setStemIntensityRange(stemId, Number(e.target.value), stem.intensityMax)}
                  className="w-full h-1 accent-emerald-500 cursor-pointer"
                />
                <span className="text-[10px] font-mono text-emerald-400 w-8 text-right">
                  {Math.round(stem.intensityMin * 100)}%
                </span>
              </div>

              {/* Expandable Sound Shaping Tray (Attack / Release / Hall Reverb) */}
              {isToneOpen && (
                <div
                  className="mt-2 pt-2 border-t border-zinc-800/90 space-y-2"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-cyan-300">
                      Sound Shaping
                    </span>
                    {hasCustomTone && (
                      <button
                        onClick={() => setStemTone(stemId, undefined, applyAllStates)}
                        className="inline-flex items-center gap-1 text-[10px] text-zinc-400 hover:text-zinc-100 cursor-pointer"
                        title="Reset to instrument default"
                      >
                        <RotateCcw className="w-2.5 h-2.5" />
                        Reset
                      </button>
                    )}
                  </div>

                  {/* 1-Click Feel Presets for Melodic Stems */}
                  {!stem.isDrum && (
                    <div className="grid grid-cols-2 gap-1">
                      {MELODIC_TONE_PRESETS.map((preset) => (
                        <button
                          key={preset.id}
                          onClick={() => setStemTone(stemId, preset.tone, applyAllStates)}
                          title={preset.title}
                          className="px-1.5 py-1 rounded text-[10px] font-semibold bg-zinc-900 hover:bg-cyan-500/20 border border-zinc-700 hover:border-cyan-500/50 text-zinc-200 transition cursor-pointer"
                        >
                          {preset.label}
                        </button>
                      ))}
                    </div>
                  )}

                  {/* Attack (Fade-In) */}
                  {!stem.isDrum && (
                    <div
                      className="flex items-center gap-1.5"
                      title="Fade-In (Attack): Raise this for smooth bowed violins and soft swells"
                    >
                      <span className="text-[9px] text-zinc-400 w-12 shrink-0">Fade-In</span>
                      <input
                        type="range"
                        min={0.005}
                        max={1.2}
                        step={0.01}
                        value={stem.tone?.attackSec ?? 0.01}
                        onChange={(e) =>
                          setStemTone(
                            stemId,
                            { ...stem.tone, attackSec: Number(e.target.value) },
                            applyAllStates,
                          )
                        }
                        className="w-full h-1 accent-cyan-400 cursor-pointer"
                      />
                      <span className="text-[10px] font-mono text-cyan-300 w-10 text-right">
                        {formatSecLabel(stem.tone?.attackSec)}
                      </span>
                    </div>
                  )}

                  {/* Release (Tail) */}
                  {!stem.isDrum && (
                    <div
                      className="flex items-center gap-1.5"
                      title="Tail (Release): Raise this so notes ring smoothly into the next note"
                    >
                      <span className="text-[9px] text-zinc-400 w-12 shrink-0">Tail</span>
                      <input
                        type="range"
                        min={0.05}
                        max={2.2}
                        step={0.05}
                        value={stem.tone?.releaseSec ?? 0.35}
                        onChange={(e) =>
                          setStemTone(
                            stemId,
                            { ...stem.tone, releaseSec: Number(e.target.value) },
                            applyAllStates,
                          )
                        }
                        className="w-full h-1 accent-cyan-400 cursor-pointer"
                      />
                      <span className="text-[10px] font-mono text-cyan-300 w-10 text-right">
                        {formatSecLabel(stem.tone?.releaseSec)}
                      </span>
                    </div>
                  )}

                  {/* Concert Hall Reverb */}
                  <div
                    className="flex items-center gap-1.5"
                    title="Hall Reverb: Adds smooth concert-hall space (included in WAV exports)"
                  >
                    <span className="text-[9px] text-zinc-400 w-12 shrink-0">Reverb</span>
                    <input
                      type="range"
                      min={0}
                      max={0.8}
                      step={0.05}
                      value={stem.tone?.reverbWet ?? 0}
                      onChange={(e) =>
                        setStemTone(
                          stemId,
                          { ...stem.tone, reverbWet: Number(e.target.value) },
                          applyAllStates,
                        )
                      }
                      className="w-full h-1 accent-purple-400 cursor-pointer"
                    />
                    <span className="text-[10px] font-mono text-purple-300 w-10 text-right">
                      {Math.round((stem.tone?.reverbWet ?? 0) * 100)}%
                    </span>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </aside>
  );
};
