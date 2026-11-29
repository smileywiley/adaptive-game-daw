import React from 'react';
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  GitBranch,
  ListOrdered,
  Play,
  Plus,
  Repeat,
  Square,
  Trash2,
  X,
  Zap,
} from 'lucide-react';
import { useDawStore } from '../store/useDawStore';
import { SectionRole, SongSection, TransitionQuantization } from '../types/daw';
import { TRANSITION_RULE_LABELS } from '../adaptive/adaptiveLogic';

const ROLE_META: Record<
  SectionRole,
  { label: string; border: string; bg: string; badge: string; icon: React.ReactNode }
> = {
  intro: {
    label: 'Intro',
    border: 'border-amber-500/60',
    bg: 'bg-amber-500/10',
    badge: 'bg-amber-500/20 text-amber-200',
    icon: <ArrowRight className="w-3.5 h-3.5 text-amber-400" />,
  },
  loop: {
    label: 'Loop',
    border: 'border-cyan-500/60',
    bg: 'bg-cyan-500/10',
    badge: 'bg-cyan-500/20 text-cyan-200',
    icon: <Repeat className="w-3.5 h-3.5 text-cyan-400" />,
  },
  outro: {
    label: 'Ending',
    border: 'border-rose-500/60',
    bg: 'bg-rose-500/10',
    badge: 'bg-rose-500/20 text-rose-200',
    icon: <Square className="w-3 h-3 text-rose-400 fill-current" />,
  },
  stinger: {
    label: 'Stinger',
    border: 'border-purple-500/60',
    bg: 'bg-purple-500/10',
    badge: 'bg-purple-500/20 text-purple-200',
    icon: <Zap className="w-3.5 h-3.5 text-purple-400" />,
  },
};

export const FlowMapModal: React.FC = () => {
  const isOpen = useDawStore((s) => s.flowMapOpen);
  const project = useDawStore((s) => s.project);
  const activeSection = useDawStore((s) => s.getActiveSection());
  const isPlaying = useDawStore((s) => s.isPlaying);
  const sequencePlayIndex = useDawStore((s) => s.sequencePlayIndex);

  const setFlowMapOpen = useDawStore((s) => s.setFlowMapOpen);
  const setActiveSection = useDawStore((s) => s.setActiveSection);
  const addSection = useDawStore((s) => s.addSection);
  const setSectionFlow = useDawStore((s) => s.setSectionFlow);
  const setSectionTransitionRule = useDawStore((s) => s.setSectionTransitionRule);
  const setSongSequence = useDawStore((s) => s.setSongSequence);
  const setLoopSequence = useDawStore((s) => s.setLoopSequence);
  const startSequencePlayback = useDawStore((s) => s.startSequencePlayback);
  const requestStateTransition = useDawStore((s) => s.requestStateTransition);
  const triggerStinger = useDawStore((s) => s.triggerStinger);
  const togglePlay = useDawStore((s) => s.togglePlay);
  const pausePlayback = useDawStore((s) => s.pausePlayback);
  const stopPlayback = useDawStore((s) => s.stopPlayback);

  if (!isOpen) return null;

  const intros = project.sections.filter((s) => s.role === 'intro');
  const loops = project.sections.filter((s) => !s.role || s.role === 'loop');
  const outros = project.sections.filter((s) => s.role === 'outro');
  const stingers = project.sections.filter((s) => s.role === 'stinger');

  const mainFlowSections = [...intros, ...loops, ...outros];

  // Layout coordinates for clean left-to-right visual flowchart SVG
  const CARD_W = 236;
  const CARD_H = 128;
  const COL_GAP = 56;
  const ROW_GAP = 32;
  const PAD_X = 28;
  const PAD_Y = 28;

  const columns: SongSection[][] = [intros, loops, outros].filter((col) => col.length > 0);
  const nodePositions = new Map<string, { x: number; y: number; sec: SongSection }>();
  let maxRows = 1;

  columns.forEach((col, colIdx) => {
    maxRows = Math.max(maxRows, col.length);
    col.forEach((sec, rowIdx) => {
      nodePositions.set(sec.id, {
        x: PAD_X + colIdx * (CARD_W + COL_GAP),
        y: PAD_Y + rowIdx * (CARD_H + ROW_GAP),
        sec,
      });
    });
  });

  const canvasW = Math.max(660, PAD_X * 2 + columns.length * CARD_W + Math.max(0, columns.length - 1) * COL_GAP);
  const canvasH = Math.max(210, PAD_Y * 2 + maxRows * CARD_H + Math.max(0, maxRows - 1) * ROW_GAP);

  const handleQuickAdd = (role: SectionRole) => {
    pausePlayback();
    const defaults: Record<SectionRole, string> = {
      intro: 'Main_Intro',
      loop: 'New_State',
      outro: 'Victory_Ending',
      stinger: 'Alert_Stinger',
    };
    const name = window.prompt(`New ${ROLE_META[role].label} name:`, defaults[role]);
    if (name && name.trim()) {
      addSection(name.trim(), role);
    }
  };

  const handleRoleChange = (sec: SongSection, nextRole: SectionRole) => {
    let nextTarget = sec.nextSectionId ?? null;
    if (nextRole === 'outro') nextTarget = '__stop__';
    else if (nextRole === 'loop' && nextTarget === '__stop__') nextTarget = null;
    else if (nextRole === 'intro' && (!nextTarget || nextTarget === '__stop__')) {
      nextTarget = loops[0]?.id ?? null;
    }
    setSectionFlow(sec.id, nextRole, nextTarget);
  };

  const handleAfterChange = (sec: SongSection, val: string) => {
    const role: SectionRole = sec.role ?? 'loop';
    if (val === '__loop__') {
      setSectionFlow(sec.id, 'loop', null);
    } else if (val === '__stop__') {
      setSectionFlow(sec.id, 'outro', '__stop__');
    } else {
      setSectionFlow(sec.id, role === 'outro' ? 'intro' : role, val);
    }
  };

  const handleAuditionNode = async (sec: SongSection) => {
    if (sec.role === 'stinger') {
      await triggerStinger(sec.id);
      return;
    }
    if (isPlaying) {
      requestStateTransition(sec.id);
    } else {
      setActiveSection(sec.id);
      await togglePlay();
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-zinc-900 border border-zinc-700 rounded-xl shadow-2xl max-w-5xl w-full max-h-[88vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-zinc-800 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <GitBranch className="w-5 h-5 text-amber-400" />
            <div>
              <h2 className="text-base font-bold text-zinc-100">
                Song Flow Map — Intros, Loops, Endings &amp; Branches
              </h2>
              <p className="text-xs text-zinc-400">
                Solid arrows auto-flow when a section finishes. Dashed arrows are game-triggered branches.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              onClick={() => handleQuickAdd('intro')}
              className="flex items-center gap-1 px-2.5 py-1 rounded-md bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 text-amber-200 text-xs font-medium cursor-pointer"
            >
              <Plus className="w-3 h-3" /> Intro
            </button>
            <button
              onClick={() => handleQuickAdd('loop')}
              className="flex items-center gap-1 px-2.5 py-1 rounded-md bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/40 text-cyan-200 text-xs font-medium cursor-pointer"
            >
              <Plus className="w-3 h-3" /> Loop
            </button>
            <button
              onClick={() => handleQuickAdd('outro')}
              className="flex items-center gap-1 px-2.5 py-1 rounded-md bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/40 text-rose-200 text-xs font-medium cursor-pointer"
            >
              <Plus className="w-3 h-3" /> Ending
            </button>
            <button
              onClick={() => handleQuickAdd('stinger')}
              className="flex items-center gap-1 px-2.5 py-1 rounded-md bg-purple-500/15 hover:bg-purple-500/25 border border-purple-500/40 text-purple-200 text-xs font-medium cursor-pointer"
            >
              <Zap className="w-3 h-3" /> Stinger
            </button>
            <button
              onClick={() => setFlowMapOpen(false)}
              className="p-1.5 ml-1 rounded-lg text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Flowchart Canvas + Song Sequence */}
        <div className="flex-1 overflow-auto p-4 space-y-4 bg-zinc-950/70">
          {/* Song Sequence (Ordered Arrangement — reuse any state multiple times) */}
          {(() => {
            const sectionMap = new Map(project.sections.map((s) => [s.id, s]));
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
              <div className="rounded-xl border border-zinc-800 bg-zinc-900/80 p-3 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <ListOrdered className="w-4 h-4 text-amber-400" />
                    <div>
                      <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-200">
                        Song Sequence (Playlist)
                        {sequenceIds.length > 0 && (
                          <span className="ml-2 font-mono font-normal text-[10px] text-zinc-400">
                            {sequenceIds.length} steps · {totalSeqBars} bars
                          </span>
                        )}
                      </h3>
                      <p className="text-[10px] text-zinc-400">
                        Chain any state as many times as you want (e.g. Exploration → Alert → Exploration → Combat).
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <label className="flex items-center gap-1.5 text-[11px] text-zinc-300 cursor-pointer">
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
                        className="flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-rose-500/20 hover:bg-rose-500/30 border border-rose-500/50 text-rose-200 text-xs font-semibold cursor-pointer transition"
                      >
                        <Square className="w-3 h-3 fill-current" />
                        Stop
                      </button>
                    ) : (
                      <button
                        disabled={sequenceIds.length === 0}
                        onClick={() => void startSequencePlayback(0)}
                        className="flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-emerald-500 hover:bg-emerald-400 disabled:opacity-35 disabled:cursor-not-allowed text-zinc-950 text-xs font-semibold cursor-pointer transition"
                      >
                        <Play className="w-3 h-3 fill-current" />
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
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Ordered Sequence Chain */}
                {sequenceIds.length > 0 ? (
                  <div className="flex flex-wrap items-center gap-1.5">
                    {sequenceIds.map((secId, idx) => {
                      const sec = sectionMap.get(secId);
                      if (!sec) return null;
                      const role: SectionRole = sec.role ?? 'loop';
                      const meta = ROLE_META[role];
                      const isCurrentStep = isSequencePlaying && sequencePlayIndex === idx;

                      return (
                        <React.Fragment key={`${secId}_${idx}`}>
                          <div
                            className={`flex items-center gap-1 pl-2 pr-1 py-1 rounded-lg border text-xs transition ${
                              isCurrentStep
                                ? 'bg-amber-500/25 border-amber-400 ring-2 ring-amber-400/50 text-amber-100'
                                : `${meta.bg} ${meta.border} text-zinc-100`
                            }`}
                          >
                            <button
                              onClick={() => void startSequencePlayback(idx)}
                              className="flex items-center gap-1.5 font-semibold cursor-pointer hover:underline"
                              title={`Play sequence starting from step ${idx + 1} (${sec.name})`}
                            >
                              <span className="text-[10px] font-mono text-zinc-400">{idx + 1}.</span>
                              <span>{sec.name}</span>
                            </button>
                            <div className="flex items-center ml-1 border-l border-zinc-700/60 pl-1">
                              <button
                                disabled={idx === 0}
                                onClick={() => moveStep(idx, idx - 1)}
                                className="p-0.5 text-zinc-400 hover:text-zinc-100 disabled:opacity-25 cursor-pointer"
                                title="Move left"
                              >
                                <ChevronLeft className="w-3 h-3" />
                              </button>
                              <button
                                disabled={idx === sequenceIds.length - 1}
                                onClick={() => moveStep(idx, idx + 1)}
                                className="p-0.5 text-zinc-400 hover:text-zinc-100 disabled:opacity-25 cursor-pointer"
                                title="Move right"
                              >
                                <ChevronRight className="w-3 h-3" />
                              </button>
                              <button
                                onClick={() => removeStep(idx)}
                                className="p-0.5 text-zinc-400 hover:text-rose-300 cursor-pointer"
                                title="Remove step"
                              >
                                <X className="w-3 h-3" />
                              </button>
                            </div>
                          </div>
                          {idx < sequenceIds.length - 1 && (
                            <ArrowRight className="w-3.5 h-3.5 text-amber-400/70 shrink-0" />
                          )}
                        </React.Fragment>
                      );
                    })}
                    {project.loopSequence && (
                      <span
                        className="flex items-center gap-1 px-1.5 py-0.5 rounded bg-zinc-950 border border-zinc-800 text-[10px] text-amber-300"
                        title="Loops back to Step 1"
                      >
                        <Repeat className="w-3 h-3" />
                        Step 1
                      </span>
                    )}
                  </div>
                ) : (
                  <div className="text-[11px] text-zinc-500 italic">
                    No steps yet — click any state below to add it to your song sequence.
                  </div>
                )}

                {/* 1-Click Append Buttons for every non-stinger state */}
                <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-zinc-800/80">
                  <span className="text-[10px] uppercase tracking-wider text-zinc-500 mr-1">
                    Add Step:
                  </span>
                  {mainFlowSections.map((sec) => {
                    const role: SectionRole = sec.role ?? 'loop';
                    const meta = ROLE_META[role];
                    return (
                      <button
                        key={sec.id}
                        onClick={() => setSongSequence([...sequenceIds, sec.id])}
                        className={`flex items-center gap-1 px-2 py-0.5 rounded-md border text-[11px] font-medium hover:brightness-125 cursor-pointer transition ${meta.bg} ${meta.border} text-zinc-100`}
                        title={`Append ${sec.name} to the Song Sequence`}
                      >
                        <Plus className="w-3 h-3" />
                        {sec.name}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })()}

          <div className="relative rounded-xl border border-zinc-800 bg-zinc-950 overflow-auto">
            <div style={{ width: canvasW, height: canvasH }} className="relative">
              {/* SVG Arrows Layer */}
              <svg
                width={canvasW}
                height={canvasH}
                className="absolute inset-0 pointer-events-none"
              >
                <defs>
                  <marker
                    id="arrow-auto"
                    markerUnits="userSpaceOnUse"
                    markerWidth="10"
                    markerHeight="10"
                    refX="0"
                    refY="5"
                    orient="auto"
                  >
                    <path d="M0,1 L9,5 L0,9 Z" fill="#f59e0b" />
                  </marker>
                  <marker
                    id="arrow-branch"
                    markerUnits="userSpaceOnUse"
                    markerWidth="10"
                    markerHeight="10"
                    refX="0"
                    refY="5"
                    orient="auto"
                  >
                    <path d="M0,1.5 L8,5 L0,8.5 Z" fill="#22d3ee" />
                  </marker>
                </defs>

                {/* Solid Auto-Flow Arrows (nextSectionId) */}
                {mainFlowSections.map((sec) => {
                  if (!sec.nextSectionId || sec.nextSectionId === '__stop__') return null;
                  const from = nodePositions.get(sec.id);
                  const to = nodePositions.get(sec.nextSectionId);
                  if (!from || !to) return null;

                  const ARROW_LEN = 9;
                  const sameCol = from.x === to.x;
                  const rightToLeft = !sameCol && from.x > to.x;
                  const x1 = rightToLeft ? from.x : from.x + CARD_W;
                  const y1 = from.y + CARD_H / 2;
                  const x2 = sameCol
                    ? to.x + CARD_W + ARROW_LEN
                    : rightToLeft
                      ? to.x + CARD_W + ARROW_LEN
                      : to.x - ARROW_LEN;
                  const y2 = to.y + CARD_H / 2;

                  const d = sameCol
                    ? `M ${x1} ${y1} C ${x1 + 38} ${y1}, ${x2 + 32} ${y2}, ${x2} ${y2}`
                    : `M ${x1} ${y1} C ${(x1 + x2) / 2} ${y1}, ${(x1 + x2) / 2} ${y2}, ${x2} ${y2}`;

                  return (
                    <path
                      key={`auto_${sec.id}_${to.sec.id}`}
                      d={d}
                      fill="none"
                      stroke="#f59e0b"
                      strokeWidth="2.2"
                      markerEnd="url(#arrow-auto)"
                    />
                  );
                })}

                {/* Dashed Game-Triggered Branch Connectors between Loop States */}
                {loops.length > 1 &&
                  loops.slice(0, -1).map((loopSec, idx) => {
                    const nextLoop = loops[idx + 1];
                    const from = nodePositions.get(loopSec.id);
                    const to = nodePositions.get(nextLoop.id);
                    if (!from || !to) return null;
                    const x = from.x + CARD_W / 2;
                    const y1 = from.y + CARD_H;
                    const y2 = to.y;
                    return (
                      <line
                        key={`branch_${loopSec.id}_${nextLoop.id}`}
                        x1={x}
                        y1={y1}
                        x2={x}
                        y2={y2 - 9}
                        stroke="#22d3ee"
                        strokeOpacity="0.45"
                        strokeWidth="1.5"
                        strokeDasharray="4 4"
                        markerEnd="url(#arrow-branch)"
                      />
                    );
                  })}
              </svg>

              {/* Interactive Section Nodes */}
              {mainFlowSections.map((sec) => {
                const pos = nodePositions.get(sec.id);
                if (!pos) return null;
                const role: SectionRole = sec.role ?? 'loop';
                const meta = ROLE_META[role];
                const isActive = sec.id === activeSection.id;
                const afterVal =
                  role === 'outro' || sec.nextSectionId === '__stop__'
                    ? '__stop__'
                    : sec.nextSectionId ?? '__loop__';

                return (
                  <div
                    key={sec.id}
                    style={{ left: pos.x, top: pos.y, width: CARD_W, height: CARD_H }}
                    onClick={() => setActiveSection(sec.id)}
                    className={`absolute rounded-xl border p-2.5 flex flex-col justify-between cursor-pointer transition ${
                      meta.border
                    } ${meta.bg} ${
                      isActive
                        ? 'ring-2 ring-amber-400 shadow-lg shadow-amber-500/15'
                        : 'hover:brightness-110'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <div className="flex items-center gap-1.5 min-w-0">
                        {meta.icon}
                        <span className="text-xs font-bold text-zinc-100 truncate">{sec.name}</span>
                      </div>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          void handleAuditionNode(sec);
                        }}
                        className="p-1 rounded bg-zinc-900/90 hover:bg-zinc-800 text-amber-300 cursor-pointer shrink-0"
                        title="Play / transition to this section now"
                      >
                        <Play className="w-3 h-3" />
                      </button>
                    </div>

                    <div
                      className="flex items-center justify-between gap-1 text-[10px] min-w-0"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <select
                        value={role}
                        onChange={(e) => handleRoleChange(sec, e.target.value as SectionRole)}
                        className={`shrink-0 rounded px-1.5 py-0.5 font-semibold focus:outline-none cursor-pointer ${meta.badge}`}
                      >
                        <option value="intro" className="bg-zinc-900 text-amber-200">
                          Intro
                        </option>
                        <option value="loop" className="bg-zinc-900 text-cyan-200">
                          Loop
                        </option>
                        <option value="outro" className="bg-zinc-900 text-rose-200">
                          Ending
                        </option>
                      </select>
                      <div className="flex items-center gap-1 font-mono text-zinc-400 min-w-0">
                        <span className="shrink-0">{sec.bars}b·</span>
                        <select
                          value={sec.transitionQuantization ?? 'next_bar'}
                          onChange={(e) =>
                            setSectionTransitionRule(
                              sec.id,
                              e.target.value as TransitionQuantization,
                              Boolean(sec.useTransitionFill),
                              Boolean(sec.keepBeatPosition),
                            )
                          }
                          title="Enter on: quantization boundary when switching into this state"
                          className="min-w-0 max-w-[106px] truncate bg-zinc-950/80 border border-zinc-800 hover:border-zinc-600 rounded px-1 py-0.5 text-[9px] text-zinc-200 focus:outline-none cursor-pointer"
                        >
                          {(Object.keys(TRANSITION_RULE_LABELS) as TransitionQuantization[]).map(
                            (q) => (
                              <option key={q} value={q} className="bg-zinc-900 text-zinc-100">
                                {TRANSITION_RULE_LABELS[q].label}
                              </option>
                            ),
                          )}
                        </select>
                      </div>
                    </div>

                    {/* After -> Target Picker */}
                    <div
                      className="flex items-center gap-1 text-[10px] bg-zinc-950/80 border border-zinc-800 rounded px-1.5 py-1"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <span className="text-zinc-500 shrink-0">After:</span>
                      <select
                        value={afterVal}
                        onChange={(e) => handleAfterChange(sec, e.target.value)}
                        className="flex-1 bg-transparent text-amber-200 font-medium focus:outline-none cursor-pointer truncate"
                      >
                        <option value="__loop__" className="bg-zinc-900">
                          ↻ Loop Self
                        </option>
                        {project.sections
                          .filter((other) => other.id !== sec.id && other.role !== 'stinger')
                          .map((other) => (
                            <option key={other.id} value={other.id} className="bg-zinc-900">
                              → {other.name}
                            </option>
                          ))}
                        <option value="__stop__" className="bg-zinc-900">
                          ■ Stop
                        </option>
                      </select>
                    </div>

                    {/* Clickable Transition Flags */}
                    <div
                      className="flex items-center gap-1 text-[9px] font-mono"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        onClick={() =>
                          setSectionTransitionRule(
                            sec.id,
                            sec.transitionQuantization ?? 'next_bar',
                            !sec.useTransitionFill,
                            Boolean(sec.keepBeatPosition),
                          )
                        }
                        className={`px-1.5 py-0.5 rounded border cursor-pointer transition ${
                          sec.useTransitionFill
                            ? 'bg-amber-500/25 border-amber-400/60 text-amber-200 font-semibold'
                            : 'bg-zinc-950/70 border-zinc-800 text-zinc-500 hover:text-amber-200 hover:border-amber-500/40'
                        }`}
                        title="Toggle 1-bar drum fill bridge before transitioning into this state"
                      >
                        Fill Bridge
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setSectionTransitionRule(
                            sec.id,
                            sec.transitionQuantization ?? 'next_bar',
                            Boolean(sec.useTransitionFill),
                            !sec.keepBeatPosition,
                          )
                        }
                        className={`px-1.5 py-0.5 rounded border cursor-pointer transition ${
                          sec.keepBeatPosition
                            ? 'bg-cyan-500/25 border-cyan-400/60 text-cyan-200 font-semibold'
                            : 'bg-zinc-950/70 border-zinc-800 text-zinc-500 hover:text-cyan-200 hover:border-cyan-500/40'
                        }`}
                        title="Toggle phase-locked beat position when switching into this state"
                      >
                        Keep Beat
                      </button>
                      {isActive && (
                        <span
                          className={`ml-auto font-bold ${isPlaying ? 'text-emerald-300' : 'text-amber-300'}`}
                          title={isPlaying ? 'Currently Playing' : 'Currently Editing'}
                        >
                          ●
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* One-Shot Stingers Strip */}
          {stingers.length > 0 && (
            <div className="p-3 rounded-xl border border-purple-500/30 bg-purple-950/15 space-y-2">
              <div className="flex items-center gap-1.5 text-xs font-bold text-purple-200">
                <Zap className="w-3.5 h-3.5 text-purple-400" />
                One-Shot Stingers (Overlay on top of any active state)
              </div>
              <div className="flex flex-wrap gap-2">
                {stingers.map((st) => (
                  <div
                    key={st.id}
                    onClick={() => setActiveSection(st.id)}
                    className={`px-3 py-2 rounded-lg border flex items-center gap-2 cursor-pointer transition ${
                      st.id === activeSection.id
                        ? 'bg-purple-500/25 border-purple-400 text-purple-100'
                        : 'bg-zinc-950 border-purple-500/30 text-purple-200 hover:border-purple-400'
                    }`}
                  >
                    <span className="text-xs font-semibold">{st.name}</span>
                    <span className="text-[10px] font-mono opacity-60">{st.bars}b</span>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        void triggerStinger(st.id);
                      }}
                      className="p-1 rounded bg-purple-500/30 hover:bg-purple-500/50 text-purple-100 cursor-pointer"
                      title="Fire stinger now"
                    >
                      <Play className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
