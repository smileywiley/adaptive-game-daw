import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Drum, Music2, X } from 'lucide-react';
import { useDawStore } from '../store/useDawStore';
import {
  hydrateCustomInstrumentsFromStorage,
  subscribeCustomInstruments,
} from '../audio/customInstruments';
import { subscribeCustomDrumKits } from '../audio/customDrumKits';
import { findMissingCustomInstruments } from '../audio/missingInstruments';

export const MissingInstrumentsBanner: React.FC = () => {
  const project = useDawStore((s) => s.project);
  const setInstrumentModalOpen = useDawStore((s) => s.setInstrumentModalOpen);
  const setDrumKitBuilderOpen = useDawStore((s) => s.setDrumKitBuilderOpen);

  const [hydrated, setHydrated] = useState(false);
  const [registryTick, setRegistryTick] = useState(0);
  const [dismissedSignature, setDismissedSignature] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    void hydrateCustomInstrumentsFromStorage().finally(() => {
      if (mounted) {
        setHydrated(true);
        setRegistryTick((t) => t + 1);
      }
    });
    const unsubInst = subscribeCustomInstruments(() => setRegistryTick((t) => t + 1));
    const unsubKits = subscribeCustomDrumKits(() => setRegistryTick((t) => t + 1));
    return () => {
      mounted = false;
      unsubInst();
      unsubKits();
    };
  }, []);

  const warnings = useMemo(() => {
    if (!hydrated) return [];
    // Include registryTick in dependency evaluation
    void registryTick;
    return findMissingCustomInstruments(project);
  }, [hydrated, project, registryTick]);

  const signature = useMemo(
    () =>
      warnings
        .map((w) => `${w.sectionId}:${w.stemId}:${w.instrumentId}`)
        .sort()
        .join('|'),
    [warnings],
  );

  if (warnings.length === 0 || dismissedSignature === signature) return null;

  const uniqueStems = Array.from(new Set(warnings.map((w) => w.stemName)));
  const hasMissingSoundFont = warnings.some((w) => w.kind === 'soundfont' || w.kind === 'kit_sample');
  const hasMissingKit = warnings.some((w) => w.kind === 'drum_kit' || w.kind === 'kit_sample');

  return (
    <div className="bg-amber-500/15 border-b border-amber-500/40 px-3 py-1.5 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-100 shrink-0">
      <div className="flex items-center gap-2 min-w-0">
        <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
        <span className="truncate">
          <strong>Missing custom {hasMissingKit && !hasMissingSoundFont ? 'drum kit' : 'SoundFont / sample'}</strong>{' '}
          on <span className="font-semibold text-amber-200">{uniqueStems.join(', ')}</span>{' '}
          <span className="text-amber-200/75">
            (playing with built-in fallback until re-imported or swapped)
          </span>
        </span>
      </div>

      <div className="flex items-center gap-1.5 shrink-0">
        {hasMissingSoundFont && (
          <button
            onClick={() => setInstrumentModalOpen(true)}
            className="flex items-center gap-1 px-2 py-0.5 rounded bg-amber-500/25 hover:bg-amber-500/35 border border-amber-400/50 text-amber-100 text-[11px] font-semibold cursor-pointer transition"
          >
            <Music2 className="w-3 h-3" />
            Import .sf2/.sfz
          </button>
        )}
        {hasMissingKit && (
          <button
            onClick={() => setDrumKitBuilderOpen(true)}
            className="flex items-center gap-1 px-2 py-0.5 rounded bg-amber-500/25 hover:bg-amber-500/35 border border-amber-400/50 text-amber-100 text-[11px] font-semibold cursor-pointer transition"
          >
            <Drum className="w-3 h-3" />
            Kit Builder
          </button>
        )}
        <button
          onClick={() => setDismissedSignature(signature)}
          className="p-1 rounded hover:bg-amber-500/20 text-amber-200/80 hover:text-white cursor-pointer"
          title="Dismiss warning"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};
