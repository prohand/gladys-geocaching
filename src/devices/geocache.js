// -----------------------------------------------------------------------------
// Device type: TRACKED GEOCACHE
// One device per geocache code listed in the configuration (GC...): its
// favorite points, and the day the connected player found it.
// -----------------------------------------------------------------------------

import { DEVICE_FEATURE_CATEGORIES, DEVICE_FEATURE_TYPES } from '@gladysassistant/integration-sdk';

export const GEOCACHE_DEVICE_TYPE = 'geocache';

export const GEOCACHE_FEATURE = {
  FAVORITE_POINTS: 'favorite-points',
  FOUND_DATE: 'found-date',
};

/** The ids of a geocache device: keyed on its reference code (GC...). */
export function geocacheIds(gladys, code) {
  return gladys.externalIds(GEOCACHE_DEVICE_TYPE, code);
}

export const geocache = {
  key: GEOCACHE_DEVICE_TYPE,

  buildDevices(gladys, snapshot) {
    return (snapshot?.geocaches ?? []).map((cache) => {
      const ids = geocacheIds(gladys, cache.referenceCode);
      return {
        name: [cache.referenceCode, cache.name].filter(Boolean).join(' '),
        external_id: ids.device,
        features: [
          {
            name: 'Favorite points',
            external_id: ids.feature(GEOCACHE_FEATURE.FAVORITE_POINTS),
            category: DEVICE_FEATURE_CATEGORIES.COUNTER_SENSOR,
            type: DEVICE_FEATURE_TYPES.SENSOR.INTEGER,
            min: 0,
            max: 1_000_000,
            read_only: true,
            has_feedback: false,
            keep_history: true,
          },
          {
            // Text: "2024-05-12", the day the player logged it found.
            name: 'Found on',
            external_id: ids.feature(GEOCACHE_FEATURE.FOUND_DATE),
            category: DEVICE_FEATURE_CATEGORIES.TEXT,
            type: DEVICE_FEATURE_TYPES.TEXT.TEXT,
            min: 0,
            max: 0,
            read_only: true,
            has_feedback: false,
            keep_history: false,
          },
        ],
      };
    });
  },

  buildStates(gladys, snapshot) {
    return (snapshot?.geocaches ?? []).flatMap((cache) => {
      const ids = geocacheIds(gladys, cache.referenceCode);
      const states = [
        {
          device_feature_external_id: ids.feature(GEOCACHE_FEATURE.FAVORITE_POINTS),
          state: cache.favoritePoints,
        },
      ];
      // Not found yet: no state at all rather than a made-up text.
      if (cache.foundDate) {
        states.push({
          device_feature_external_id: ids.feature(GEOCACHE_FEATURE.FOUND_DATE),
          text: cache.foundDate,
        });
      }
      return states;
    });
  },
};
