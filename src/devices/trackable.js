// -----------------------------------------------------------------------------
// Device type: TRACKED TRACKABLE (Travel Bug, geocoin...)
// One device per trackable code listed in the configuration (TB...): the
// distance it travelled and where it is now.
// -----------------------------------------------------------------------------

import {
  DEVICE_FEATURE_CATEGORIES,
  DEVICE_FEATURE_TYPES,
  DEVICE_FEATURE_UNITS,
} from '@gladysassistant/integration-sdk';
import { trackableLocation } from '../geocaching.js';

export const TRACKABLE_DEVICE_TYPE = 'trackable';

export const TRACKABLE_FEATURE = {
  DISTANCE: 'distance',
  LOCATION: 'location',
};

/** The ids of a trackable device: keyed on its public reference code (TB...). */
export function trackableIds(gladys, code) {
  return gladys.externalIds(TRACKABLE_DEVICE_TYPE, code);
}

export const trackable = {
  key: TRACKABLE_DEVICE_TYPE,

  buildDevices(gladys, snapshot) {
    return (snapshot?.trackables ?? []).map((item) => {
      const ids = trackableIds(gladys, item.referenceCode);
      return {
        name: [item.referenceCode, item.name].filter(Boolean).join(' '),
        external_id: ids.device,
        features: [
          {
            name: 'Distance travelled',
            external_id: ids.feature(TRACKABLE_FEATURE.DISTANCE),
            category: DEVICE_FEATURE_CATEGORIES.DISTANCE_SENSOR,
            type: DEVICE_FEATURE_TYPES.SENSOR.DECIMAL,
            unit: DEVICE_FEATURE_UNITS.KM,
            min: 0,
            max: 100_000_000,
            read_only: true,
            has_feedback: false,
            keep_history: true,
          },
          {
            // Text: "GC1A2B3 Cache name" in a geocache, "@player" in hand.
            name: 'Location',
            external_id: ids.feature(TRACKABLE_FEATURE.LOCATION),
            category: DEVICE_FEATURE_CATEGORIES.TEXT,
            type: DEVICE_FEATURE_TYPES.TEXT.TEXT,
            min: 0,
            max: 0,
            read_only: true,
            has_feedback: false,
            keep_history: true,
          },
        ],
      };
    });
  },

  buildStates(gladys, snapshot) {
    return (snapshot?.trackables ?? []).flatMap((item) => {
      const ids = trackableIds(gladys, item.referenceCode);
      const states = [
        {
          device_feature_external_id: ids.feature(TRACKABLE_FEATURE.DISTANCE),
          state: item.kilometersTraveled,
        },
      ];
      const location = trackableLocation(item);
      if (location) {
        states.push({
          device_feature_external_id: ids.feature(TRACKABLE_FEATURE.LOCATION),
          text: location,
        });
      }
      return states;
    });
  },
};
