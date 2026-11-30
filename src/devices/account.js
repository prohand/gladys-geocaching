// -----------------------------------------------------------------------------
// Device type: GEOCACHING ACCOUNT
// The counters of the connected player, like the Home Assistant sensors:
// finds, hides, favorite points to give, souvenirs, favorite points received.
// -----------------------------------------------------------------------------

import { DEVICE_FEATURE_CATEGORIES, DEVICE_FEATURE_TYPES } from '@gladysassistant/integration-sdk';

export const ACCOUNT_DEVICE_TYPE = 'account';

// Feature key -> snapshot field and display name. Keys are forever.
export const ACCOUNT_FEATURES = [
  { key: 'find-count', field: 'findCount', name: 'Finds' },
  { key: 'hide-count', field: 'hideCount', name: 'Hides' },
  { key: 'favorite-points', field: 'favoritePoints', name: 'Favorite points' },
  { key: 'souvenir-count', field: 'souvenirCount', name: 'Souvenirs' },
  {
    key: 'awarded-favorite-points',
    field: 'awardedFavoritePoints',
    name: 'Favorite points received',
  },
];

// Upper bound of the counters: far above any real account.
const COUNTER_MAX = 10_000_000;

/** The ids of the account device: keyed on the player reference code (PR...). */
export function accountIds(gladys, user) {
  return gladys.externalIds(ACCOUNT_DEVICE_TYPE, user.referenceCode);
}

export const account = {
  key: ACCOUNT_DEVICE_TYPE,

  buildDevices(gladys, snapshot) {
    if (!snapshot?.user?.referenceCode) {
      return [];
    }
    const ids = accountIds(gladys, snapshot.user);
    return [
      {
        name: `Geocaching ${snapshot.user.username || snapshot.user.referenceCode}`,
        external_id: ids.device,
        features: ACCOUNT_FEATURES.map(({ key, name }) => ({
          name,
          external_id: ids.feature(key),
          category: DEVICE_FEATURE_CATEGORIES.COUNTER_SENSOR,
          type: DEVICE_FEATURE_TYPES.SENSOR.INTEGER,
          min: 0,
          max: COUNTER_MAX,
          read_only: true,
          has_feedback: false,
          keep_history: true,
        })),
      },
    ];
  },

  buildStates(gladys, snapshot) {
    if (!snapshot?.user?.referenceCode) {
      return [];
    }
    const ids = accountIds(gladys, snapshot.user);
    return ACCOUNT_FEATURES.map(({ key, field }) => ({
      device_feature_external_id: ids.feature(key),
      state: snapshot.user[field],
    }));
  },
};
