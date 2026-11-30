// Test helpers: a fake Geocaching cloud (no network) and ready-made fixtures.

import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { GeocachingService } from '../src/service.js';
import { createMemoryStore } from '../src/store.js';

export const NOW = Date.parse('2026-11-30T12:00:00Z');

export const USER = {
  referenceCode: 'PR1A2B3',
  username: 'cacher42',
  findCount: 120,
  hideCount: 3,
  favoritePoints: 9,
  souvenirCount: 14,
  awardedFavoritePoints: 25,
};

export const GEOCACHES = [
  {
    referenceCode: 'GC1A2B3',
    name: 'The old oak',
    favoritePoints: 42,
    placedDate: '2015-04-01T00:00:00',
    url: 'https://coord.info/GC1A2B3',
    owner: { username: 'hider' },
    userData: { foundDate: null },
  },
  {
    referenceCode: 'GC4D5E6',
    name: 'Bridge view',
    favoritePoints: 7,
    placedDate: '2019-08-10T00:00:00',
    url: 'https://coord.info/GC4D5E6',
    owner: { username: 'other' },
    userData: { foundDate: '2024-05-12T12:00:00' },
  },
];

export const TRACKABLES = [
  {
    referenceCode: 'TB1A2B3',
    name: 'Rubber duck',
    url: 'https://coord.info/TB1A2B3',
    holder: null,
    kilometersTraveled: 1234.56,
    currentGeocacheCode: 'GC9Z8Y7',
    currentGeocacheName: 'Harbour',
    isMissing: false,
  },
];

const json = (status, body) => ({
  ok: status >= 200 && status < 300,
  status,
  json: async () => body,
});

/**
 * A fake Geocaching cloud. `cloud.data` is what the API serves (edit it to
 * simulate a change), `cloud.requests` every request received, `cloud.fail`
 * forces an HTTP status on the next requests of a kind ('api' | 'token').
 */
export function createFakeCloud() {
  const cloud = {
    data: {
      user: { ...USER },
      geocaches: structuredClone(GEOCACHES),
      trackables: structuredClone(TRACKABLES),
    },
    requests: [],
    fail: {},
    issued: 0,
    validToken: 'access-1',
  };
  cloud.fetch = async (url, init = {}) => {
    const parsed = new URL(url);
    const request = {
      url: parsed,
      method: init.method ?? 'GET',
      headers: init.headers ?? {},
      body: init.body ? new URLSearchParams(init.body) : null,
    };
    cloud.requests.push(request);
    if (parsed.hostname === 'oauth.geocaching.com') {
      if (cloud.fail.token) {
        return json(cloud.fail.token, { error: 'invalid_grant' });
      }
      cloud.issued += 1;
      cloud.validToken = `access-${cloud.issued + 1}`;
      return json(200, {
        access_token: cloud.validToken,
        refresh_token: `refresh-${cloud.issued + 1}`,
        expires_in: 3599,
        token_type: 'bearer',
      });
    }
    if (cloud.fail.api) {
      return json(cloud.fail.api, { message: 'failure' });
    }
    if (request.headers.Authorization !== `bearer ${cloud.validToken}`) {
      return json(401, { message: 'Unauthorized' });
    }
    const codes = (parsed.searchParams.get('referenceCodes') ?? '').split(',');
    if (parsed.pathname === '/v1/users/me') {
      return json(200, cloud.data.user);
    }
    if (parsed.pathname === '/v1/geocaches') {
      return json(
        200,
        cloud.data.geocaches.filter((cache) => codes.includes(cache.referenceCode)),
      );
    }
    if (parsed.pathname === '/v1/trackables') {
      return json(
        200,
        cloud.data.trackables.filter((item) => codes.includes(item.referenceCode)),
      );
    }
    return json(404, { message: 'Not found' });
  };
  cloud.apiRequests = () => cloud.requests.filter((r) => r.url.hostname === 'api.groundspeak.com');
  return cloud;
}

export const CONNECTED_CONFIG = {
  client_id: 'client',
  client_secret: 'secret',
  tracked_geocaches: 'GC1A2B3, gc4d5e6',
  tracked_trackables: 'TB1A2B3',
  access_token: 'access-1',
  refresh_token: 'refresh-1',
  token_expires_at: NOW + 3_600_000,
  token_redirect_uri: 'https://gladys.local/oauth/callback',
};

/** A service connected to a fake cloud and a fake Gladys. */
export function createConnectedService({ config = CONNECTED_CONFIG, store, onUpdate } = {}) {
  const gladys = createFakeGladys({ config });
  const cloud = createFakeCloud();
  let now = NOW;
  const service = new GeocachingService(gladys, {
    fetch: cloud.fetch,
    store: store ?? createMemoryStore(),
    now: () => now,
    onUpdate,
  });
  service.applyConfig(config);
  return {
    gladys,
    cloud,
    service,
    advance(ms) {
      now += ms;
    },
  };
}
