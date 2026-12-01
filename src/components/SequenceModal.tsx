import React from 'react';
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  HelpCircle,
  ListOrdered,
  Play,
  Plus,
  Repeat,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import { useDawStore } from '../store/useDawStore';
import { SectionRole } from '../types/daw';

const ROLE_STYLES: Record<SectionRole, { border: string; bg: string }> = {
  intro: { border: 'border-amber-500/60', bg: 'bg-amber-500/10' },
  loop: { border: 'border-cyan-500/60', bg: 'bg-cyan-500/10' },
  outro: { border: 'border-rose-500/60', bg: 'bg-rose-500/10' },
  stinger: { border: 'border-purple-500/60', bg: 'bg-purple-500/10' },
};

export const SequenceModal: React.FC = () => {
  const isOpen = useDawStore((s) => s.sequenceModalOpen);
  const project = useDawStore((s) => s.project);
  const isPlaying = useDawStore((s) => s.isPlaying);
  const sequencePlayIndex = useDawStore((s) => s.sequencePlayIndex);

  const setSequenceModalOpen = useDawStore((s) => s.setSequenceModalOpen);
  const setSongSequence = useDawStore((s) => s.setSongSequence);
  const setLoopSequence = useDawStore((s) => s.setLoopSequence);
  const startSequencePlayback = useDawStore((s) => s.startSequencePlayback);
  const stopPlayback = useDawStore((s) => s.stopPlayback);
  const openHelpModal = useDawStore((s) => s.openHelpModal);

  if (!isOpen) return null;

  const sectionMap = new Map(project.sections.map((s) => [s.id, s]));
  const playableSections = project.sections.filter((s) => s.role !== 'stinger');
  const sequenceIds = (project.songSequence ?? []).filter((id) => sectionMap.has(id));
  const totalSeqBars = sequenceIds.reduce(
    (sum, id) => sum + (sectionMap.get(id)?.bars ?? 0),
    0,
  );
  const isSequencePlaying = isPlaying && sequencePlayIndex !== null;

  const moveStep = (fromIdx: number, toIdx: number) => {
    if (toIdx < 0 || toIdx >= sequenceIds.length) return;
    const next = [...sequenceIds];
    const [item] = next.splice(fromIdx, 1);
    next.splice(toIdx, 0, item);
    setSongSequence(next);
  };

  const removeStep = (idx: number) => {
    const next = sequenceIds.filter((_, i) => i !== idx);
    setSongSequence(next);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={() => setSequenceModalOpen(false)}
    >
      <div
        className="bg-zinc-900 border border-zinc-700 rounded-xl shadow-2xl max-w-3xl w-full max-h-[85vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-zinc-800 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <ListOrdered className="w-5 h-5 text-amber-400" />
            <div>
              <h2 className="text-base font-bold text-zinc-100">
                Song Sequence (Playlist)
                {sequenceIds.length > 0 && (
                  <span className="ml-2 font-mono font-normal text-xs text-zinc-400">
                    {sequenceIds.length} steps · {totalSeqBars} bars
                  </span>
                )}
              </h2>
              <p className="text-xs text-zinc-400">
                Chain any state as many times as you want (e.g. Exploration → Alert → Exploration → Combat).
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <label className="flex items-center gap-1.5 text-xs text-zinc-300 cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(project.loopSequence)}
                onChange={(e) => setLoopSequence(e.target.checked)}
                className="accent-amber-500"
              />
              Loop
            </label>

            {isSequencePlaying ? (
              <button
                onClick={() => stopPlayback()}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-rose-500/20 hover:bg-rose-500/30 border border-rose-500/50 text-rose-200 text-xs font-semibold cursor-pointer transition"
              >
                <Square className="w-3.5 h-3.5 fill-current" />
                Stop
              </button>
            ) : (
              <button
                disabled={sequenceIds.length === 0}
                onClick={() => void startSequencePlayback(0)}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-emerald-500 hover:bg-emerald-400 disabled:opacity-35 disabled:cursor-not-allowed text-zinc-950 text-xs font-semibold cursor-pointer transition"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                Play Sequence
              </button>
            )}

            {sequenceIds.length > 0 && (
              <button
                onClick={() => {
                  if (isSequencePlaying) stopPlayback();
                  setSongSequence([]);
                }}
                className="p-1.5 rounded-md bg-zinc-950 hover:bg-rose-950/60 border border-zinc-800 text-zinc-400 hover:text-rose-300 cursor-pointer transition"
                title="Clear sequence"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}

            <button
              onClick={() => openHelpModal('adaptive')}
              className="p-1.5 rounded-lg text-amber-300 hover:text-amber-200 hover:bg-zinc-800 cursor-pointer"
              title="Open Adaptive Music & Sequence Guide"
            >
              <HelpCircle className="w-4 h-4" />
            </button>

            <button
              onClick={() => setSequenceModalOpen(false)}
              className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800 cursor-pointer"
              title="Close"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-auto p-5 space-y-4 bg-zinc-950/70">
          {/* Ordered Sequence Chain */}
          <div className="rounded-xl border border-zinc-800 bg-zinc-900/70 p-4 min-h-[120px] flex items-center">
            {sequenceIds.length > 0 ? (
              <div className="flex flex-wrap items-center gap-2">
                {sequenceIds.map((secId, idx) => {
                  const sec = sectionMap.get(secId);
                  if (!sec) return null;
                  const role: SectionRole = sec.role ?? 'loop';
                  const style = ROLE_STYLES[role];
                  const isCurrentStep = isSequencePlaying && sequencePlayIndex === idx;

                  return (
                    <React.Fragment key={`${secId}_${idx}`}>
                      <div
                        className={`flex items-center gap-1.5 pl-2.5 pr-1.5 py-1.5 rounded-lg border text-xs transition ${
                          isCurrentStep
                            ? 'bg-amber-500/25 border-amber-400 ring-2 ring-amber-400/50 text-amber-100'
                            : `${style.bg} ${style.border} text-zinc-100`
                        }`}
                      >
                        <button
                          onClick={() => void startSequencePlayback(idx)}
                          className="flex items-center gap-1.5 font-semibold cursor-pointer hover:underline"
                          title={`Play sequence starting from step ${idx + 1} (${sec.name})`}
                        >
                          <span className="text-[10px] font-mono text-zinc-400">{idx + 1}.</span>
                          <span>{sec.name}</span>
                          <span className="text-[10px] font-mono text-zinc-400">({sec.bars}b)</span>
                        </button>
                        <div className="flex items-center ml-1 border-l border-zinc-700/60 pl-1">
                          <button
                            disabled={idx === 0}
                            onClick={() => moveStep(idx, idx - 1)}
                            className="p-0.5 text-zinc-400 hover:text-zinc-100 disabled:opacity-25 cursor-pointer"
                            title="Move left"
                          >
                            <ChevronLeft className="w-3.5 h-3.5" />
                          </button>
                          <button
                            disabled={idx === sequenceIds.length - 1}
                            onClick={() => moveStep(idx, idx + 1)}
                            className="p-0.5 text-zinc-400 hover:text-zinc-100 disabled:opacity-25 cursor-pointer"
                            title="Move right"
                          >
                            <ChevronRight className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => removeStep(idx)}
                            className="p-0.5 text-zinc-400 hover:text-rose-300 cursor-pointer"
                            title="Remove step"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                      {idx < sequenceIds.length - 1 && (
                        <ArrowRight className="w-4 h-4 text-amber-400/70 shrink-0" />
                      )}
                    </React.Fragment>
                  );
                })}
                {project.loopSequence && (
                  <span
                    className="flex items-center gap-1 px-2 py-1 rounded-md bg-zinc-950 border border-zinc-800 text-[11px] text-amber-300"
                    title="Loops back to Step 1"
                  >
                    <Repeat className="w-3.5 h-3.5" />
                    Step 1
                  </span>
                )}
              </div>
            ) : (
              <div className="w-full text-center text-xs text-zinc-500 italic py-4">
                No steps yet — click any state below to build your song playlist.
              </div>
            )}
          </div>

          {/* 1-Click Append Buttons */}
          <div className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-3.5 space-y-2">
            <div className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
              Add Step to Sequence
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {playableSections.map((sec) => {
                const role: SectionRole = sec.role ?? 'loop';
                const style = ROLE_STYLES[role];
                return (
                  <button
                    key={sec.id}
                    onClick={() => setSongSequence([...sequenceIds, sec.id])}
                    className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-xs font-medium hover:brightness-125 cursor-pointer transition ${style.bg} ${style.border} text-zinc-100`}
                    title={`Append ${sec.name} (${sec.bars} bars) to the Song Sequence`}
                  >
                    <Plus className="w-3.5 h-3.5" />
                    {sec.name}
                    <span className="text-[10px] font-mono text-zinc-400">{sec.bars}b</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
