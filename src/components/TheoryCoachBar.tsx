import React from 'react';
import { AlertTriangle, GraduationCap, HelpCircle, Sparkles } from 'lucide-react';
import { LegendTier, useDawStore } from '../store/useDawStore';
import { getStemCoachingTip, isPitchInScale } from '../theory/musicTheory';
import { getStemRole } from '../types/daw';

export const TheoryCoachBar: React.FC = () => {
  const activeStemId = useDawStore((s) => s.activeStemId);
  const section = useDawStore((s) => s.getActiveSection());
  const activeStem = section.stems[activeStemId];
  const highlightedLegendTier = useDawStore((s) => s.highlightedLegendTier);
  const setHighlightedLegendTier = useDawStore((s) => s.setHighlightedLegendTier);
  const snapOffKeyNotes = useDawStore((s) => s.snapOffKeyNotes);
  const shiftNotesPitch = useDawStore((s) => s.shiftNotesPitch);
  const openHelpModal = useDawStore((s) => s.openHelpModal);
  const coach = getStemCoachingTip(activeStem);

  // Live Mix Health checks
  const offKeyCount = !activeStem.isDrum
    ? activeStem.notes.filter((n) => !isPitchInScale(n.midi, section.root, section.scaleId)).length
    : 0;

  const bassHasNotes = (section.stems['03_Bass']?.notes.length ?? 0) > 0;
  const activeRole = getStemRole(activeStem);
  const padMuddyWithBass =
    (activeRole === 'pad' || activeRole === 'voices') &&
    bassHasNotes &&
    activeStem.notes.some((n) => n.midi < 48);

  const legendItems: {
    tier: LegendTier;
    label: string;
    swatchClass: string;
    activeClass: string;
  }[] = [
    {
      tier: 'chord',
      label: 'Gold (R/3/5) = Chord Anchor',
      swatchClass: 'bg-amber-400/90',
      activeClass: 'bg-amber-500/20 border-amber-400/70 text-amber-200',
    },
    {
      tier: 'scale',
      label: 'Teal = Safe Scale Note',
      swatchClass: 'bg-cyan-400/70 border border-cyan-300/60',
      activeClass: 'bg-cyan-500/20 border-cyan-400/70 text-cyan-200',
    },
    {
      tier: 'outside',
      label: 'Dim = Out of Scale',
      swatchClass: 'bg-zinc-900 border border-zinc-600',
      activeClass: 'bg-zinc-800 border-zinc-500 text-zinc-100',
    },
  ];

  return (
    <div className="hidden md:flex px-3 py-1.5 bg-zinc-950/90 border-b border-zinc-800/80 flex-wrap items-center justify-between gap-2 text-[11px] select-none">
      <div className="flex items-center gap-2 min-w-0 flex-wrap">
        <button
          onClick={() => openHelpModal('theory')}
          className="flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-amber-300 font-semibold shrink-0 cursor-pointer transition"
          title="Open Music Theory Guide (Gold vs Teal, scales, chords & guardrails)"
        >
          <GraduationCap className="w-3.5 h-3.5" />
          Theory Coach
          <HelpCircle className="w-3 h-3 opacity-75" />
        </button>

        {offKeyCount > 0 ? (
          <div className="flex items-center gap-2">
            <span className="flex items-center gap-1 text-amber-200 font-medium">
              <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              {offKeyCount} note{offKeyCount === 1 ? '' : 's'} outside the current scale.
            </span>
            <button
              onClick={() => snapOffKeyNotes(activeStemId)}
              className="flex items-center gap-1 px-2 py-0.5 rounded bg-amber-500/20 hover:bg-amber-500/35 border border-amber-400/50 text-amber-200 text-[10px] font-semibold cursor-pointer transition"
              title="Snap all out-of-scale notes in this stem to the nearest in-key note"
            >
              <Sparkles className="w-3 h-3" />
              Snap to Scale
            </button>
          </div>
        ) : padMuddyWithBass ? (
          <div className="flex items-center gap-2">
            <span className="text-cyan-200">
              Mix Tip: Some pad notes sit in the Bass octave (&lt; C3) — raising by an octave gives the Bass room.
            </span>
            <button
              onClick={() => shiftNotesPitch(activeStemId, null, 12, 'semitone')}
              className="px-2 py-0.5 rounded bg-cyan-500/20 hover:bg-cyan-500/35 border border-cyan-400/50 text-cyan-200 text-[10px] font-mono font-semibold cursor-pointer transition"
              title="Shift all notes in this stem up 1 octave"
            >
              +Oct
            </button>
          </div>
        ) : (
          <>
            <span className="font-semibold text-zinc-200 shrink-0">{coach.title}:</span>
            <span className="text-zinc-400 truncate">{coach.tip}</span>
          </>
        )}
      </div>

      {!activeStem.isDrum && (
        <div
          className="flex items-center gap-1.5 shrink-0 text-[10px]"
          onMouseLeave={() => setHighlightedLegendTier(null)}
        >
          {legendItems.map((item) => {
            const isHighlighted = highlightedLegendTier === item.tier;
            return (
              <span
                key={item.tier}
                onMouseEnter={() => setHighlightedLegendTier(item.tier)}
                onMouseLeave={() => setHighlightedLegendTier(null)}
                title="Hover to highlight matching rows on the piano roll"
                className={`flex items-center gap-1.5 px-2 py-0.5 rounded border transition cursor-pointer ${
                  isHighlighted
                    ? item.activeClass
                    : 'border-transparent text-zinc-400 hover:text-zinc-200 hover:bg-zinc-900'
                }`}
              >
                <span className={`w-2.5 h-2.5 rounded-sm inline-block ${item.swatchClass}`} />
                {item.label}
              </span>
            );
          })}
        </div>
      )}
    </div>
  );
};
