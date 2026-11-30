// -----------------------------------------------------------------------------
// Scene actions (manifest `scene_actions`).
//
// Each handler receives the RESOLVED fields and resolves the declared
// `outputs` (scalars only), readable by the following actions of the scene.
// Throwing fails this action only: the scene logs it and continues.
//
// No scene event is ever fired as a consequence of these actions: `refresh`
// reads the account WITHOUT comparing it to the previous snapshot, so a scene
// "on new finds -> refresh" cannot loop through the integration.
// -----------------------------------------------------------------------------

import { createLogger } from '@gladysassistant/integration-sdk';
import { trackableLocation } from './geocaching.js';

const logger = createLogger({ name: 'scenes' });

export const SCENE_ACTIONS = {
  /** Read the account now; outputs its counters. */
  async refresh(service) {
    logger.info('Scene action refresh');
    const { user } = await service.refresh({ fireEvents: false });
    return {
      username: user.username,
      find_count: user.findCount,
      hide_count: user.hideCount,
      favorite_points: user.favoritePoints,
      souvenir_count: user.souvenirCount,
      awarded_favorite_points: user.awardedFavoritePoints,
    };
  },

  /** Look up any geocache by its code (GC...). */
  async get_geocache(service, { fields }) {
    logger.info(`Scene action get_geocache <- ${fields.code}`);
    const cache = await service.getGeocache(fields.code);
    return {
      code: cache.referenceCode,
      name: cache.name,
      owner: cache.owner,
      favorite_points: cache.favoritePoints,
      found: Boolean(cache.foundDate),
      found_date: cache.foundDate ?? '',
      url: cache.url,
    };
  },

  /** Look up any trackable by its public code (TB...). */
  async get_trackable(service, { fields }) {
    logger.info(`Scene action get_trackable <- ${fields.code}`);
    const item = await service.getTrackable(fields.code);
    return {
      code: item.referenceCode,
      name: item.name,
      location: trackableLocation(item),
      geocache_code: item.geocacheCode,
      holder: item.holder,
      kilometers_traveled: item.kilometersTraveled,
      missing: item.missing,
      url: item.url,
    };
  },
};
