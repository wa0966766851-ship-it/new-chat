import packed from './legacyCorrections.packed.json';
import {unpackReviewedKits} from './packedReviewedKits';

// Keep original JSON files as reviewable migration evidence and type sources.
// The runtime loads one lossless gzip instead of duplicated historical kits.
type Sources = {
  legacyBuiltinDescriptions: typeof import('./legacyBuiltinDescriptions.json');
  legacyBuiltinSignatures: typeof import('./legacyBuiltinSignatures.json');
  legacyCorruptedReyDefinitions: typeof import('./legacyCorruptedReyDefinitions.json');
  legacyCorruptedReyDesktop: typeof import('./legacyCorruptedReyDesktop.json');
  legacyDimensionalDragon: typeof import('./legacyDimensionalDragon.json');
  legacyDimensionalDragonWrappers: typeof import('./legacyDimensionalDragonWrappers.json');
  legacyJiuqingDefinitions: typeof import('./legacyJiuqingDefinitions.json');
  legacyReyDescriptions: typeof import('./legacyReyDescriptions.json');
  legacySoulKitFingerprints: typeof import('./legacySoulKitFingerprints.json');
};
export const {
  legacyBuiltinDescriptions,legacyBuiltinSignatures,legacyCorruptedReyDefinitions,
  legacyCorruptedReyDesktop,legacyDimensionalDragon,legacyDimensionalDragonWrappers,
  legacyJiuqingDefinitions,legacyReyDescriptions,legacySoulKitFingerprints,
} = unpackReviewedKits<Sources>(packed);
