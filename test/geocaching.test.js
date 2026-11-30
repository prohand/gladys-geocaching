import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import {
  AUTHORIZE_URL,
  GeocachingApiError,
  buildAuthorizeUrl,
  createPkce,
  exchangeCode,
  fetchGeocaches,
  fetchTrackables,
  fetchUser,
  parseGeocache,
  parseTrackable,
  refreshAccessToken,
  trackableLocation,
} from '../src/geocaching.js';
import { GEOCACHES, NOW, TRACKABLES, USER, createFakeCloud } from './helpers.js';

test('createPkce builds an S256 pair the Geocaching API accepts', () => {
  const { verifier, challenge } = createPkce();
  assert.ok(verifier.length >= 43 && verifier.length <= 128, 'RFC 7636 verifier length');
  assert.match(verifier, /^[A-Za-z0-9_-]+$/);
  assert.equal(challenge, createHash('sha256').update(verifier).digest('base64url'));
  assert.notEqual(createPkce().verifier, verifier, 'a fresh pair every time');
});

test('buildAuthorizeUrl carries every parameter of the Geocaching consent page', () => {
  const url = new URL(
    buildAuthorizeUrl({
      clientId: 'client',
      redirectUri: 'https://gladys.local/cb',
      state: 'state-1',
      codeChallenge: 'challenge',
    }),
  );
  assert.equal(`${url.origin}${url.pathname}`, AUTHORIZE_URL);
  assert.equal(url.searchParams.get('client_id'), 'client');
  assert.equal(url.searchParams.get('response_type'), 'code');
  assert.equal(url.searchParams.get('scope'), '*');
  assert.equal(url.searchParams.get('redirect_uri'), 'https://gladys.local/cb');
  assert.equal(url.searchParams.get('state'), 'state-1');
  assert.equal(url.searchParams.get('code_challenge'), 'challenge');
  assert.equal(url.searchParams.get('code_challenge_method'), 'S256');
});

test('exchangeCode posts the code, the verifier and the redirect URI', async () => {
  const cloud = createFakeCloud();
  const tokens = await exchangeCode(
    {
      clientId: 'client',
      clientSecret: 'secret',
      code: 'code-1',
      codeVerifier: 'verifier',
      redirectUri: 'https://gladys.local/cb',
    },
    { fetch: cloud.fetch, now: () => NOW },
  );
  const [request] = cloud.requests;
  assert.equal(request.method, 'POST');
  assert.equal(request.body.get('grant_type'), 'authorization_code');
  assert.equal(request.body.get('code'), 'code-1');
  assert.equal(request.body.get('code_verifier'), 'verifier');
  assert.equal(request.body.get('client_secret'), 'secret');
  assert.equal(request.body.get('redirect_uri'), 'https://gladys.local/cb');
  assert.equal(tokens.accessToken, 'access-2');
  assert.equal(tokens.refreshToken, 'refresh-2');
  assert.equal(tokens.expiresAt, NOW + 3599 * 1000);
});

test('refreshAccessToken sends the original redirect URI, as Geocaching requires', async () => {
  const cloud = createFakeCloud();
  await refreshAccessToken(
    { clientId: 'c', clientSecret: 's', refreshToken: 'r', redirectUri: 'https://gladys.local/cb' },
    { fetch: cloud.fetch, now: () => NOW },
  );
  const [request] = cloud.requests;
  assert.equal(request.body.get('grant_type'), 'refresh_token');
  assert.equal(request.body.get('refresh_token'), 'r');
  assert.equal(request.body.get('redirect_uri'), 'https://gladys.local/cb');
});

test('a refused token request is an auth error, without the response body', async () => {
  const cloud = createFakeCloud();
  cloud.fail.token = 400;
  const error = await refreshAccessToken(
    { clientId: 'c', clientSecret: 's', refreshToken: 'r', redirectUri: 'u' },
    { fetch: cloud.fetch },
  ).catch((err) => err);
  assert.ok(error instanceof GeocachingApiError);
  assert.equal(error.status, 400);
  assert.equal(error.isAuthError, true);
  assert.match(error.message, /invalid_grant/);
});

test('fetchUser reads the profile counters with the bearer token', async () => {
  const cloud = createFakeCloud();
  const user = await fetchUser('access-1', { fetch: cloud.fetch });
  assert.deepEqual(user, USER);
  const [request] = cloud.apiRequests();
  assert.equal(request.url.pathname, '/v1/users/me');
  assert.match(request.url.searchParams.get('fields'), /findCount/);
  assert.match(request.url.searchParams.get('fields'), /awardedFavoritePoints/);
});

test('fetchGeocaches and fetchTrackables ask for the listed codes only', async () => {
  const cloud = createFakeCloud();
  const caches = await fetchGeocaches(['GC4D5E6'], 'access-1', { fetch: cloud.fetch });
  assert.deepEqual(
    caches.map((cache) => cache.referenceCode),
    ['GC4D5E6'],
  );
  const items = await fetchTrackables(['TB1A2B3'], 'access-1', { fetch: cloud.fetch });
  assert.equal(items[0].name, 'Rubber duck');
  assert.equal(cloud.apiRequests()[1].url.searchParams.get('take'), '1');
});

test('nothing to track, nothing requested', async () => {
  const cloud = createFakeCloud();
  assert.deepEqual(await fetchGeocaches([], 'access-1', { fetch: cloud.fetch }), []);
  assert.deepEqual(await fetchTrackables([], 'access-1', { fetch: cloud.fetch }), []);
  assert.equal(cloud.requests.length, 0);
});

test('a rate limit is reported with its status', async () => {
  const cloud = createFakeCloud();
  cloud.fail.api = 429;
  const error = await fetchUser('access-1', { fetch: cloud.fetch }).catch((err) => err);
  assert.equal(error.status, 429);
  assert.equal(error.isAuthError, false);
});

test('parseGeocache keeps the dates as days, and the found date of the player', () => {
  assert.deepEqual(parseGeocache(GEOCACHES[1]), {
    referenceCode: 'GC4D5E6',
    name: 'Bridge view',
    favoritePoints: 7,
    placedDate: '2019-08-10',
    url: 'https://coord.info/GC4D5E6',
    owner: 'other',
    foundDate: '2024-05-12',
  });
  assert.equal(parseGeocache(GEOCACHES[0]).foundDate, null);
  assert.equal(parseGeocache({}).favoritePoints, 0, 'a missing counter reads 0');
});

test('trackableLocation says where a trackable is', () => {
  const inCache = parseTrackable(TRACKABLES[0]);
  assert.equal(inCache.kilometersTraveled, 1234.6);
  assert.equal(trackableLocation(inCache), 'GC9Z8Y7 Harbour');
  const inHand = parseTrackable({
    ...TRACKABLES[0],
    currentGeocacheCode: null,
    holder: { username: 'bob' },
  });
  assert.equal(trackableLocation(inHand), '@bob');
  assert.equal(trackableLocation(parseTrackable({})), '');
});

test('only a refused token or an API 401 means the account link is broken', () => {
  assert.equal(new GeocachingApiError(400, 'x', 'token').isAuthError, true);
  assert.equal(new GeocachingApiError(401, 'x').isAuthError, true);
  assert.equal(new GeocachingApiError(400, 'x').isAuthError, false, 'a bad API request');
  assert.equal(new GeocachingApiError(403, 'x').isAuthError, false, 'a membership limit');
  assert.equal(new GeocachingApiError(503, 'x', 'token').isAuthError, false);
});
