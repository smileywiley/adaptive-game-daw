import { DawProject, getSectionStemIds } from '../types/daw';
import { getCustomInstrumentById } from './customInstruments';
import { getCustomDrumKitById } from './customDrumKits';

export interface MissingInstrumentWarning {
  sectionId: string;
  sectionName: string;
  stemId: string;
  stemName: string;
  instrumentId: string;
  kind: 'soundfont' | 'drum_kit' | 'kit_sample';
}

/**
 * Scans all sections & stems in a project for custom SoundFonts (.sf2/.sfz/.wav)
 * or Custom Drum Kits that are not currently available in this browser.
 */
export function findMissingCustomInstruments(project: DawProject): MissingInstrumentWarning[] {
  const warnings: MissingInstrumentWarning[] = [];
  const seen = new Set<string>();

  for (const section of project.sections) {
    for (const stemId of getSectionStemIds(section)) {
      const stem = section.stems[stemId];
      if (!stem || !stem.instrumentId.startsWith('custom:')) continue;

      if (stem.instrumentId.startsWith('custom:kit_')) {
        const kit = getCustomDrumKitById(stem.instrumentId);
        if (!kit) {
          const key = `${section.id}:${stem.id}:${stem.instrumentId}`;
          if (!seen.has(key)) {
            seen.add(key);
            warnings.push({
              sectionId: section.id,
              sectionName: section.name,
              stemId: stem.id,
              stemName: stem.name,
              instrumentId: stem.instrumentId,
              kind: 'drum_kit',
            });
          }
        } else {
          // Kit exists, check if any individual pad references a missing SoundFont/WAV sample
          for (const pad of Object.values(kit.pads)) {
            if (
              pad.sourceType === 'custom_sample' &&
              pad.customInstrumentId &&
              !getCustomInstrumentById(pad.customInstrumentId)
            ) {
              const key = `${section.id}:${stem.id}:${pad.customInstrumentId}`;
              if (!seen.has(key)) {
                seen.add(key);
                warnings.push({
                  sectionId: section.id,
                  sectionName: section.name,
                  stemId: stem.id,
                  stemName: stem.name,
                  instrumentId: pad.customInstrumentId,
                  kind: 'kit_sample',
                });
              }
            }
          }
        }
      } else if (!getCustomInstrumentById(stem.instrumentId)) {
        const key = `${section.id}:${stem.id}:${stem.instrumentId}`;
        if (!seen.has(key)) {
          seen.add(key);
          warnings.push({
            sectionId: section.id,
            sectionName: section.name,
            stemId: stem.id,
            stemName: stem.name,
            instrumentId: stem.instrumentId,
            kind: 'soundfont',
          });
        }
      }
    }
  }

  return warnings;
}
