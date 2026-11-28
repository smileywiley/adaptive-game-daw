import React from 'react';
import { GraduationCap } from 'lucide-react';
import { LegendTier, useDawStore } from '../store/useDawStore';
import { STEM_COACHING_TIPS } from '../theory/musicTheory';

export const TheoryCoachBar: React.FC = () => {
  const activeStemId = useDawStore((s) => s.activeStemId);
  const activeStem = useDawStore((s) => s.getActiveSection().stems[s.activeStemId]);
  const highlightedLegendTier = useDawStore((s) => s.highlightedLegendTier);
  const setHighlightedLegendTier = useDawStore((s) => s.setHighlightedLegendTier);
  const coach = STEM_COACHING_TIPS[activeStemId];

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
    <div className="px-3 py-1.5 bg-zinc-950/90 border-b border-zinc-800/80 flex flex-wrap items-center justify-between gap-2 text-[11px] select-none">
      <div className="flex items-center gap-2 min-w-0">
        <span className="flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-500/15 border border-amber-500/30 text-amber-300 font-semibold shrink-0">
          <GraduationCap className="w-3.5 h-3.5" />
          Theory Coach
        </span>
        <span className="font-semibold text-zinc-200 shrink-0">{coach.title}:</span>
        <span className="text-zinc-400 truncate">{coach.tip}</span>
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
