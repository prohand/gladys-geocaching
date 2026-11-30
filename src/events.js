// -----------------------------------------------------------------------------
// Scene triggers (manifest `scene_triggers`).
//
// An event says "this happened": it is computed by comparing two successive
// snapshots of the account, so each transition fires exactly once. The very
// first snapshot fires nothing (there is nothing to compare it with); the
// last snapshot is kept in /data so a restart does not lose a transition.
//
// `data` is flat: the declared `fields` (filters) and `variables` only.
// -----------------------------------------------------------------------------

import { trackableLocation } from './geocaching.js';
import { geocacheIds } from './devices/geocache.js';
import { trackableIds } from './devices/trackable.js';

export const TRIGGERS = {
  NEW_FINDS: 'new_finds',
  FAVORITE_POINTS_RECEIVED: 'favorite_points_received',
  GEOCACHE_FOUND: 'geocache_found',
  TRACKABLE_MOVED: 'trackable_moved',
  ACCOUNT_DISCONNECTED: 'account_disconnected',
};

// Every trigger key the code fires: each one is declared in the manifest.
export const SCENE_TRIGGER_KEYS = Object.values(TRIGGERS);

const byCode = (list) => new Map((list ?? []).map((item) => [item.referenceCode, item]));

/**
 * The scene events between two snapshots, in the publishSceneEvent format
 * (`[{ key, data }]`).
 */
export function diffSnapshots(gladys, previous, next) {
  if (!previous?.user || !next?.user) {
    return [];
  }
  const events = [];

  // Another account connected: its counters are not "new".
  if (previous.user.referenceCode === next.user.referenceCode) {
    const newFinds = next.user.findCount - previous.user.findCount;
    if (newFinds > 0) {
      events.push({
        key: TRIGGERS.NEW_FINDS,
        data: {
          username: next.user.username,
          find_count: next.user.findCount,
          new_finds: newFinds,
        },
      });
    }
    const newPoints = next.user.awardedFavoritePoints - previous.user.awardedFavoritePoints;
    if (newPoints > 0) {
      events.push({
        key: TRIGGERS.FAVORITE_POINTS_RECEIVED,
        data: {
          username: next.user.username,
          awarded_favorite_points: next.user.awardedFavoritePoints,
          new_points: newPoints,
        },
      });
    }
  }

  // A geocache added to the list since the last refresh is not "found now".
  const previousCaches = byCode(previous.geocaches);
  for (const cache of next.geocaches ?? []) {
    const before = previousCaches.get(cache.referenceCode);
    if (before && !before.foundDate && cache.foundDate) {
      events.push({
        key: TRIGGERS.GEOCACHE_FOUND,
        data: {
          device: geocacheIds(gladys, cache.referenceCode).device,
          geocache_code: cache.referenceCode,
          geocache_name: cache.name,
          found_date: cache.foundDate,
        },
      });
    }
  }

  const previousTrackables = byCode(previous.trackables);
  for (const item of next.trackables ?? []) {
    const before = previousTrackables.get(item.referenceCode);
    const location = trackableLocation(item);
    if (before && location && trackableLocation(before) !== location) {
      events.push({
        key: TRIGGERS.TRACKABLE_MOVED,
        data: {
          device: trackableIds(gladys, item.referenceCode).device,
          trackable_code: item.referenceCode,
          trackable_name: item.name,
          location,
          geocache_code: item.geocacheCode,
          geocache_name: item.geocacheName,
          holder: item.holder,
          kilometers_traveled: item.kilometersTraveled,
          missing: item.missing,
        },
      });
    }
  }

  return events;
}
