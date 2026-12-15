import React, { useState } from 'react';
import { ArrowRight, RefreshCw, Search, Volume2, Wand2 } from 'lucide-react';
import { useDawStore } from '../store/useDawStore';
import {
  ChordOption,
  detectChordsForBar,
  formatChordName,
  getBeatsPerBar,
  getCadenceSuggestions,
  getChordMidiVoicing,
  getScaleChordOptions,
  getStemCoachingTip,
  suggestNextBarChords,
} from '../theory/musicTheory';
import { ChordQuality, getSectionStemIds, GrooveStyle } from '../types/daw';
import { audioEngine } from '../audio/audioEngine';

interface ChordTrackProps {
  keyGutterWidth: number;
  barWidthPx: number;
  scrollLeft: number;
}

const TENSION_STYLES = {
  low: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40',
  medium: 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40',
  high: 'bg-rose-500/20 text-rose-300 border-rose-500/40',
};

const CHORD_FLAVORS: Array<{ quality: ChordQuality; label: string; hint: string }> = [
  { quality: 'maj', label: 'Maj', hint: 'Bright & happy major triad' },
  { quality: 'min', label: 'Min', hint: 'Moody / emotional minor triad' },
  { quality: 'sus2', label: 'sus2', hint: 'Open, floating RPG / exploration feel' },
  { quality: 'sus4', label: 'sus4', hint: 'Suspended tension that wants to resolve' },
  { quality: 'maj7', label: 'maj7', hint: 'Warm, dreamy town / lo-fi feel' },
  { quality: 'min7', label: 'm7', hint: 'Smooth, cozy / mellow minor 7th' },
  { quality: 'dom7', label: '7', hint: 'Strong turnaround / pull back to home' },
  { quality: 'power', label: '5', hint: 'Punchy rock / boss-fight power chord' },
  { quality: 'dim', label: 'dim', hint: 'Dark, eerie / suspenseful diminished' },
  { quality: 'aug', label: 'aug', hint: 'Mysterious, sci-fi / dreamlike augmented' },
];

const GROOVE_STYLES: Array<{ id: GrooveStyle; label: string; hint: string }> = [
  { id: 'balanced', label: 'Balanced', hint: 'Versatile all-around game groove' },
  { id: 'calm', label: 'Calm', hint: 'Sparse, ambient exploration / town feel' },
  { id: 'bouncy', label: 'Bouncy', hint: 'Syncopated adventure / platformer groove' },
  { id: 'boss', label: 'Boss', hint: 'Driving, high-energy combat / boss rhythm' },
];

export const ChordTrack: React.FC<ChordTrackProps> = ({
  keyGutterWidth,
  barWidthPx,
  scrollLeft,
}) => {
  const project = useDawStore((s) => s.project);
  const section = useDawStore((s) => s.getActiveSection());
  const activeStemId = useDawStore((s) => s.activeStemId);
  const setBarChord = useDawStore((s) => s.setBarChord);
  const autoFillStemFromChords = useDawStore((s) => s.autoFillStemFromChords);
  const [editingBar, setEditingBar] = useState<number | null>(null);
  const [showCadenceHelper, setShowCadenceHelper] = useState(false);
  const [grooveStyle, setGrooveStyle] = useState<GrooveStyle>('balanced');

  const beatsPerBar = getBeatsPerBar(project.timeSignature);
  const chordOptions = getScaleChordOptions(section.root, section.scaleId);
  const cadenceOptions = getCadenceSuggestions(section.root, section.scaleId);
  const activeStem = section.stems[activeStemId];

  const audition = (opt: Pick<ChordOption, 'root' | 'quality'>) => {
    const midis = getChordMidiVoicing(opt, 3);
    // Play chords using the currently selected melodic stem (if audible), otherwise a clean neutral preview
    if (!activeStem.isDrum && !activeStem.muted) {
      void audioEngine.auditionChord(activeStem.id, activeStem.instrumentId, midis, 0.65);
    } else {
      void audioEngine.auditionPreviewChord(midis, 0.6);
    }
  };

  const applyChord = (bar: number, opt: ChordOption) => {
    setBarChord(bar, {
      root: opt.root,
      quality: opt.quality,
      romanNumeral: opt.romanNumeral,
      tensionLevel: opt.tensionLevel,
      vibeLabel: opt.vibeLabel,
    });
    audition(opt);
  };

  const lastBarIdx = section.bars - 1;
  const activeBarChord = editingBar !== null ? section.chords[editingBar] : null;
  const lastBarChord = section.chords[lastBarIdx];
  const barAnalysis =
    editingBar !== null ? detectChordsForBar(section, editingBar, beatsPerBar, 4) : null;
  const nextBarIdx = editingBar !== null ? (editingBar + 1) % section.bars : 0;
  const nextBarSeed = barAnalysis?.matches[0] ?? activeBarChord;
  const nextBarSuggestions =
    editingBar !== null && nextBarSeed
      ? suggestNextBarChords(nextBarSeed, section.root, section.scaleId)
      : [];

  return (
    <div className="relative bg-zinc-900 border-b border-zinc-800 flex items-stretch h-14 select-none">
      {/* Left Gutter Label */}
      <div
        style={{ width: keyGutterWidth }}
        className="shrink-0 border-r border-zinc-800 px-2 flex flex-col justify-center bg-zinc-950/90"
      >
        <span className="text-[10px] font-bold uppercase tracking-wider text-amber-400">
          Chords
        </span>
        <span className="text-[9px] text-zinc-500">Click bar to edit</span>
      </div>

      {/* Scroll-synced Bar Cells */}
      <div className="flex-1 overflow-hidden relative">
        <div
          className="flex h-full"
          style={{
            transform: `translateX(${-scrollLeft}px)`,
            width: section.bars * barWidthPx,
          }}
        >
          {section.chords.slice(0, section.bars).map((chord) => {
            const isLastBar = chord.bar === lastBarIdx;
            const isSelected = editingBar === chord.bar;

            return (
              <div
                key={chord.bar}
                style={{ width: barWidthPx }}
                onClick={() => {
                  setShowCadenceHelper(false);
                  setEditingBar(isSelected ? null : chord.bar);
                  audition(chord);
                }}
                className={`shrink-0 h-full border-r border-zinc-800 px-2.5 py-1 flex flex-col justify-between cursor-pointer transition ${
                  isSelected
                    ? 'bg-amber-500/15 ring-1 ring-inset ring-amber-400/70'
                    : 'hover:bg-zinc-800/70'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <div className="flex items-center gap-1.5">
                    <span className="text-[10px] font-mono text-zinc-500">B{chord.bar + 1}</span>
                    <span className="text-sm font-bold text-zinc-100">
                      {formatChordName(chord, section.root, section.scaleId)}
                    </span>
                    <span className="text-[11px] font-mono font-semibold text-amber-300">
                      {chord.romanNumeral}
                    </span>
                  </div>

                  {isLastBar ? (
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        setEditingBar(null);
                        setShowCadenceHelper(!showCadenceHelper);
                      }}
                      className="flex items-center gap-1 px-1.5 py-0.5 rounded bg-rose-500/20 hover:bg-rose-500/35 border border-rose-500/40 text-rose-200 text-[9px] font-semibold cursor-pointer"
                      title="Final-Bar Cadence / Turnaround Helper: smoothly pull the loop back to Bar 1"
                    >
                      <RefreshCw className="w-2.5 h-2.5" />
                      Turnaround
                    </button>
                  ) : (
                    <span
                      className={`text-[9px] px-1.5 py-0.5 rounded-full border ${TENSION_STYLES[chord.tensionLevel]}`}
                    >
                      {chord.tensionLevel === 'low'
                        ? 'Stable'
                        : chord.tensionLevel === 'medium'
                          ? 'Moving'
                          : 'Tense'}
                    </span>
                  )}
                </div>

                <div className="text-[10px] text-zinc-400 truncate">{chord.vibeLabel}</div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Diatonic & Borrowed Chord Picker Popover */}
      {editingBar !== null && (
        <div
          className="absolute top-14 left-4 sm:left-20 z-40 w-[460px] max-w-[94vw] max-h-[78vh] overflow-y-auto bg-zinc-900 border border-zinc-700 rounded-xl shadow-2xl p-3"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-center justify-between mb-2">
            <div>
              <h4 className="text-xs font-bold text-zinc-100">
                Choose Chord for Bar {editingBar + 1}
              </h4>
              <p className="text-[10px] text-zinc-400">
                Click chords to audition &amp; compare. Click Done when happy.
              </p>
            </div>
            <button
              onClick={() => setEditingBar(null)}
              className="text-[11px] font-semibold text-zinc-950 bg-amber-400 hover:bg-amber-300 px-2.5 py-1 rounded cursor-pointer"
            >
              Done
            </button>
          </div>

          {/* Live Chord Matcher + Next-Bar Suggestions */}
          {barAnalysis && (
            <div className="mb-3 p-2.5 rounded-lg bg-zinc-950/90 border border-cyan-500/35 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-bold uppercase tracking-wider text-cyan-300 flex items-center gap-1">
                  <Search className="w-3 h-3" />
                  Chord Matcher · Bar {editingBar + 1}
                </span>
                {barAnalysis.noteNames.length > 0 && (
                  <span className="text-[10px] font-mono text-zinc-400 truncate">
                    Notes: {barAnalysis.noteNames.slice(0, 6).join(', ')}
                  </span>
                )}
              </div>

              {barAnalysis.matches.length > 0 ? (
                <div className="grid grid-cols-2 gap-1.5">
                  {barAnalysis.matches.map((m, idx) => {
                    const isCurrent =
                      activeBarChord &&
                      activeBarChord.root === m.root &&
                      activeBarChord.quality === m.quality;
                    return (
                      <button
                        key={`match_${m.root}_${m.quality}_${idx}`}
                        onClick={() => applyChord(editingBar, m)}
                        className={`text-left px-2 py-1.5 rounded-md border transition cursor-pointer ${
                          isCurrent
                            ? 'bg-cyan-500/20 border-cyan-400 text-cyan-100'
                            : 'bg-zinc-900 hover:bg-zinc-800 border-zinc-800 hover:border-cyan-500/60'
                        }`}
                        title={`Apply ${m.label} (${m.romanNumeral}) to Bar ${editingBar + 1}`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-xs font-bold text-zinc-100">
                            {m.label}{' '}
                            <span className="text-[10px] font-mono font-normal text-cyan-300">
                              {m.romanNumeral}
                            </span>
                          </span>
                          <span className="text-[10px] font-mono px-1 rounded bg-emerald-500/15 text-emerald-300">
                            {m.matchPct}%
                          </span>
                        </div>
                        <div className="text-[9px] text-zinc-400 mt-0.5">
                          {m.inScale ? 'In-Key Match' : 'Color / Borrowed'} · Click to lock Bar{' '}
                          {editingBar + 1}
                        </div>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <p className="text-[10px] text-zinc-500">
                  No melodic notes in Bar {editingBar + 1} yet — draw or hum notes to detect
                  matching chords automatically.
                </p>
              )}

              {/* Suggested Next-Bar Chords */}
              {nextBarSuggestions.length > 0 && section.bars > 1 && (
                <div className="pt-2 border-t border-zinc-800/80">
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-amber-300 flex items-center gap-1">
                      <ArrowRight className="w-3 h-3" />
                      Great Next Chords for Bar {nextBarIdx + 1}
                    </span>
                    <span className="text-[9px] text-zinc-500">Click to apply to Bar {nextBarIdx + 1}</span>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {nextBarSuggestions.map((opt, idx) => {
                      const nextChord = section.chords[nextBarIdx];
                      const isNextCurrent =
                        nextChord &&
                        nextChord.root === opt.root &&
                        nextChord.quality === opt.quality;
                      return (
                        <button
                          key={`next_${opt.root}_${opt.quality}_${idx}`}
                          onClick={() => applyChord(nextBarIdx, opt)}
                          className={`text-left px-2 py-1.5 rounded-md border transition cursor-pointer ${
                            isNextCurrent
                              ? 'bg-amber-500/20 border-amber-400'
                              : 'bg-zinc-900 hover:bg-zinc-800 border-zinc-800 hover:border-amber-500/60'
                          }`}
                          title={`Audition & apply ${formatChordName(opt, section.root, section.scaleId)} to Bar ${nextBarIdx + 1}`}
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span className="text-xs font-bold text-zinc-100">
                              {formatChordName(opt, section.root, section.scaleId)}
                            </span>
                            <span className="text-[10px] font-mono text-amber-300">
                              {opt.romanNumeral}
                            </span>
                          </div>
                          <div className="text-[9px] text-zinc-400 truncate mt-0.5">
                            {opt.vibeLabel}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          <div className="grid grid-cols-3 gap-1.5">
            {chordOptions.map((opt, idx) => {
              const isCurrent =
                activeBarChord &&
                activeBarChord.root === opt.root &&
                activeBarChord.quality === opt.quality;
              return (
                <button
                  key={`${opt.romanNumeral}_${idx}`}
                  onClick={() => applyChord(editingBar, opt)}
                  className={`text-left p-2 rounded-lg border transition cursor-pointer group ${
                    isCurrent
                      ? 'bg-amber-500/20 border-amber-400 ring-1 ring-amber-400/50'
                      : 'bg-zinc-950 hover:bg-zinc-800 border-zinc-800 hover:border-amber-500/60'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span
                      className={`text-xs font-bold ${
                        isCurrent ? 'text-amber-200' : 'text-zinc-100 group-hover:text-amber-300'
                      }`}
                    >
                      {formatChordName(opt, section.root, section.scaleId)}
                    </span>
                    <span className="text-[11px] font-mono text-amber-400">{opt.romanNumeral}</span>
                  </div>
                  <div className="text-[10px] text-zinc-400 truncate mt-0.5">{opt.vibeLabel}</div>
                  {opt.isBorrowed && (
                    <span className="inline-block mt-1 text-[9px] px-1 py-0.2 rounded bg-purple-500/20 text-purple-300">
                      Color / Borrowed
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Chord Flavor Modifier (change quality of current bar's chord in 1 click) */}
          {activeBarChord && (
            <div className="mt-3 pt-2.5 border-t border-zinc-800">
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                  Chord Flavor ({formatChordName(activeBarChord, section.root, section.scaleId)})
                </span>
                <span className="text-[9px] text-zinc-500">Swap color while keeping root</span>
              </div>
              <div className="flex flex-wrap gap-1">
                {CHORD_FLAVORS.map((f) => {
                  const isActiveFlavor = activeBarChord.quality === f.quality;
                  return (
                    <button
                      key={f.quality}
                      onClick={() => {
                        setBarChord(editingBar, {
                          root: activeBarChord.root,
                          quality: f.quality,
                          romanNumeral: activeBarChord.romanNumeral,
                          tensionLevel:
                            f.quality === 'dim' || f.quality === 'aug' || f.quality === 'dom7'
                              ? 'high'
                              : f.quality === 'sus2' || f.quality === 'sus4'
                                ? 'medium'
                                : activeBarChord.tensionLevel,
                          vibeLabel: f.hint,
                        });
                        audition({ root: activeBarChord.root, quality: f.quality });
                      }}
                      title={f.hint}
                      className={`px-2 py-0.5 rounded border text-[10px] font-mono font-semibold transition cursor-pointer ${
                        isActiveFlavor
                          ? 'bg-amber-500/25 border-amber-400 text-amber-200'
                          : 'bg-zinc-950 hover:bg-zinc-800 border-zinc-800 text-zinc-300 hover:text-amber-200'
                      }`}
                    >
                      {f.label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Auto-Fill Stems from Chord Progression */}
          <div className="mt-3 pt-2.5 border-t border-zinc-800">
            <div className="flex flex-wrap items-center justify-between gap-1.5 mb-2">
              <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                Auto-Fill Stems
              </span>
              <div className="flex items-center gap-0.5 bg-zinc-950 border border-zinc-800 rounded p-0.5">
                {GROOVE_STYLES.map((g) => (
                  <button
                    key={g.id}
                    onClick={() => setGrooveStyle(g.id)}
                    title={g.hint}
                    className={`px-1.5 py-0.5 rounded text-[9px] font-semibold transition cursor-pointer ${
                      grooveStyle === g.id
                        ? 'bg-cyan-500/25 text-cyan-200'
                        : 'text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    {g.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {getSectionStemIds(section).map((stemId) => {
                const stem = section.stems[stemId];
                if (!stem) return null;
                const coaching = getStemCoachingTip(stem);
                const isSelectedStem = activeStemId === stemId;
                return (
                  <button
                    key={stemId}
                    onClick={() => autoFillStemFromChords(stemId, grooveStyle)}
                    className={`flex items-center gap-1.5 px-2 py-1 rounded border text-[10px] font-medium transition cursor-pointer ${
                      isSelectedStem
                        ? 'bg-cyan-500/15 hover:bg-cyan-500/25 border-cyan-500/50 text-cyan-200'
                        : 'bg-zinc-950 hover:bg-zinc-800 border-zinc-800 text-cyan-300'
                    }`}
                    title={`Generate a ${grooveStyle} starter pattern for ${stem.name} matching your current chord progression`}
                  >
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{ backgroundColor: stem.color }}
                    />
                    <Wand2 className="w-3 h-3 shrink-0" />
                    {stem.id.startsWith('custom_stem:') ? `Fill ${stem.shortLabel}` : coaching.autoLabel}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Final-Bar Cadence / Turnaround Helper Popover */}
      {showCadenceHelper && (
        <div
          className="absolute top-14 right-4 z-40 w-80 bg-zinc-900 border border-rose-500/50 rounded-xl shadow-2xl p-3"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-center justify-between mb-2">
            <div>
              <h4 className="text-xs font-bold text-rose-200">
                Final-Bar Turnaround Helper (Bar {lastBarIdx + 1})
              </h4>
              <p className="text-[10px] text-zinc-400">
                Try options below to hear how Bar {lastBarIdx + 1} pulls into Bar 1:
              </p>
            </div>
            <button
              onClick={() => setShowCadenceHelper(false)}
              className="text-[10px] font-semibold text-zinc-950 bg-rose-400 hover:bg-rose-300 px-2 py-0.5 rounded cursor-pointer"
            >
              Done
            </button>
          </div>

          <div className="space-y-1.5">
            {cadenceOptions.map((opt, idx) => {
              const isCurrent =
                lastBarChord &&
                lastBarChord.root === opt.root &&
                lastBarChord.quality === opt.quality;
              return (
                <button
                  key={`${opt.romanNumeral}_${idx}`}
                  onClick={() => applyChord(lastBarIdx, opt)}
                  className={`w-full flex items-center justify-between p-2 rounded-lg border transition cursor-pointer ${
                    isCurrent
                      ? 'bg-rose-500/20 border-rose-400 ring-1 ring-rose-400/50'
                      : 'bg-zinc-950 hover:bg-zinc-800 border-zinc-800 hover:border-rose-400/60'
                  }`}
                >
                  <div className="text-left">
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-bold text-zinc-100">
                        {formatChordName(opt, section.root, section.scaleId)}
                      </span>
                      <span className="text-xs font-mono text-amber-300">{opt.romanNumeral}</span>
                    </div>
                    <div className="text-[10px] text-zinc-400">{opt.vibeLabel}</div>
                  </div>
                  <Volume2 className="w-3.5 h-3.5 text-zinc-500" />
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
