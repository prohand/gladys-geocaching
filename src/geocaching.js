// -----------------------------------------------------------------------------
// Geocaching API client (cloud): OAuth 2.0 with PKCE, then the v1 REST API.
//
// Same endpoints as the Home Assistant integration (geocachingapi library):
//   - https://www.geocaching.com/oauth/authorize.aspx   (user consent)
//   - https://oauth.geocaching.com/token                (code / refresh)
//   - https://api.groundspeak.com/v1/users/me           (profile counters)
//   - https://api.groundspeak.com/v1/geocaches          (tracked geocaches)
//   - https://api.groundspeak.com/v1/trackables         (tracked trackables)
// Reference: https://api.groundspeak.com/documentation
//
// Pure functions + a `fetch` passed in: the tests never touch the network.
// -----------------------------------------------------------------------------

import { createHash, randomBytes } from 'node:crypto';

export const AUTHORIZE_URL = 'https://www.geocaching.com/oauth/authorize.aspx';
export const TOKEN_URL = 'https://oauth.geocaching.com/token';
export const API_URL = 'https://api.groundspeak.com/v1';

const REQUEST_TIMEOUT_MS = 15_000;

// Fields requested from the API: only what the integration shows.
const USER_FIELDS = [
  'referenceCode',
  'username',
  'findCount',
  'hideCount',
  'favoritePoints',
  'souvenirCount',
  'awardedFavoritePoints',
];
const GEOCACHE_FIELDS = [
  'referenceCode',
  'name',
  'favoritePoints',
  'placedDate',
  'url',
  'owner',
  'userData',
];
const TRACKABLE_FIELDS = [
  'referenceCode',
  'name',
  'url',
  'holder',
  'kilometersTraveled',
  'currentGeocacheCode',
  'currentGeocacheName',
  'isMissing',
];

/** An error of the Geocaching API, with its HTTP status. */
export class GeocachingApiError extends Error {
  /**
   * @param {number} status HTTP status
   * @param {string} message short reason, never a response body
   * @param {'api' | 'token'} [source] the REST API or the OAuth token endpoint
   */
  constructor(status, message, source = 'api') {
    super(message);
    this.name = 'GeocachingApiError';
    this.status = status;
    this.source = source;
  }

  /**
   * The tokens are refused for good: the user must connect again. Only the
   * token endpoint (invalid_grant...) or a 401 of the API says so — a 400 or
   * a 403 of the API is about the request, not the account link.
   */
  get isAuthError() {
    return this.source === 'token' ? [400, 401].includes(this.status) : this.status === 401;
  }
}

// --- OAuth 2.0 + PKCE ---------------------------------------------------------

/** A fresh PKCE pair (RFC 7636, S256): the Geocaching API requires PKCE. */
export function createPkce() {
  const verifier = randomBytes(48).toString('base64url'); // 64 characters
  const challenge = createHash('sha256').update(verifier).digest('base64url');
  return { verifier, challenge };
}

export function buildAuthorizeUrl({ clientId, redirectUri, state, codeChallenge }) {
  const params = new URLSearchParams({
    client_id: clientId,
    response_type: 'code',
    scope: '*',
    redirect_uri: redirectUri,
    state,
    code_challenge: codeChallenge,
    code_challenge_method: 'S256',
  });
  return `${AUTHORIZE_URL}?${params}`;
}

async function readError(response) {
  // Never echo a body that could carry a token: keep a short reason only.
  try {
    const body = await response.json();
    const reason = body?.error_description ?? body?.error ?? body?.errorMessage ?? body?.message;
    return typeof reason === 'string' ? reason.slice(0, 200) : `HTTP ${response.status}`;
  } catch {
    return `HTTP ${response.status}`;
  }
}

async function tokenRequest(fetchImpl, params, now) {
  const response = await fetchImpl(TOKEN_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      Accept: 'application/json',
    },
    body: new URLSearchParams(params).toString(),
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
  if (!response.ok) {
    throw new GeocachingApiError(
      response.status,
      `Token request refused: ${await readError(response)}`,
      'token',
    );
  }
  const body = await response.json();
  if (!body?.access_token) {
    throw new GeocachingApiError(502, 'Token response without an access token', 'token');
  }
  return {
    accessToken: body.access_token,
    // A refresh may not return a new refresh token: the caller keeps the old one.
    refreshToken: body.refresh_token ?? null,
    expiresAt: now() + Number(body.expires_in ?? 3600) * 1000,
  };
}

/** Exchange the authorization code for the tokens. */
export function exchangeCode(
  { clientId, clientSecret, code, codeVerifier, redirectUri },
  { fetch: fetchImpl = globalThis.fetch, now = Date.now } = {},
) {
  return tokenRequest(
    fetchImpl,
    {
      client_id: clientId,
      client_secret: clientSecret,
      grant_type: 'authorization_code',
      redirect_uri: redirectUri,
      code,
      code_verifier: codeVerifier,
    },
    now,
  );
}

/** Get a new access token. Geocaching wants the original redirect_uri here too. */
export function refreshAccessToken(
  { clientId, clientSecret, refreshToken, redirectUri },
  { fetch: fetchImpl = globalThis.fetch, now = Date.now } = {},
) {
  return tokenRequest(
    fetchImpl,
    {
      client_id: clientId,
      client_secret: clientSecret,
      grant_type: 'refresh_token',
      redirect_uri: redirectUri,
      refresh_token: refreshToken,
    },
    now,
  );
}

// --- REST API -----------------------------------------------------------------

/**
 * GET an API path with the access token. A 429 is reported like any error:
 * the next refresh retries, well after the one-minute rate window.
 */
export async function apiGet(path, accessToken, { fetch: fetchImpl = globalThis.fetch } = {}) {
  const response = await fetchImpl(`${API_URL}${path}`, {
    headers: { Authorization: `bearer ${accessToken}`, Accept: 'application/json' },
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
  if (!response.ok) {
    throw new GeocachingApiError(response.status, `Geocaching API: ${await readError(response)}`);
  }
  // 204: nothing matched (e.g. only unknown reference codes).
  if (response.status === 204) {
    return null;
  }
  return response.json();
}

const toInt = (value) => (Number.isFinite(Number(value)) ? Math.round(Number(value)) : 0);
const toText = (value) => (typeof value === 'string' ? value : '');

/** Keep the user counters, under stable names. */
export function parseUser(raw) {
  return {
    referenceCode: toText(raw?.referenceCode),
    username: toText(raw?.username),
    findCount: toInt(raw?.findCount),
    hideCount: toInt(raw?.hideCount),
    favoritePoints: toInt(raw?.favoritePoints),
    souvenirCount: toInt(raw?.souvenirCount),
    awardedFavoritePoints: toInt(raw?.awardedFavoritePoints),
  };
}

// "2024-05-12T12:00:00" -> "2024-05-12": the API dates carry no useful time.
const toDate = (value) =>
  typeof value === 'string' && value.length >= 10 ? value.slice(0, 10) : null;

export function parseGeocache(raw) {
  return {
    referenceCode: toText(raw?.referenceCode).toUpperCase(),
    name: toText(raw?.name),
    favoritePoints: toInt(raw?.favoritePoints),
    placedDate: toDate(raw?.placedDate),
    url: toText(raw?.url),
    owner: toText(raw?.owner?.username),
    foundDate: toDate(raw?.userData?.foundDate),
  };
}

export function parseTrackable(raw) {
  const kilometers = Number(raw?.kilometersTraveled);
  return {
    referenceCode: toText(raw?.referenceCode).toUpperCase(),
    name: toText(raw?.name),
    url: toText(raw?.url),
    holder: toText(raw?.holder?.username),
    kilometersTraveled: Number.isFinite(kilometers) ? Math.round(kilometers * 10) / 10 : 0,
    geocacheCode: toText(raw?.currentGeocacheCode).toUpperCase(),
    geocacheName: toText(raw?.currentGeocacheName),
    missing: raw?.isMissing === true,
  };
}

/**
 * Where a trackable is, in one short neutral text: the geocache it sits in, or
 * the player holding it. Used as a device state, a trigger variable and in the
 * widget.
 */
export function trackableLocation(trackable) {
  if (trackable.geocacheCode) {
    return [trackable.geocacheCode, trackable.geocacheName].filter(Boolean).join(' ');
  }
  if (trackable.holder) {
    return `@${trackable.holder}`;
  }
  return '';
}

export async function fetchUser(accessToken, options) {
  return parseUser(await apiGet(`/users/me?fields=${USER_FIELDS.join(',')}`, accessToken, options));
}

export async function fetchGeocaches(codes, accessToken, options) {
  if (codes.length === 0) {
    return [];
  }
  const query = new URLSearchParams({
    referenceCodes: codes.join(','),
    lite: 'true',
    fields: GEOCACHE_FIELDS.join(','),
  });
  const list = await apiGet(`/geocaches?${query}`, accessToken, options);
  return (Array.isArray(list) ? list : []).map(parseGeocache);
}

export async function fetchTrackables(codes, accessToken, options) {
  if (codes.length === 0) {
    return [];
  }
  const query = new URLSearchParams({
    referenceCodes: codes.join(','),
    take: String(codes.length),
    fields: TRACKABLE_FIELDS.join(','),
  });
  const list = await apiGet(`/trackables?${query}`, accessToken, options);
  return (Array.isArray(list) ? list : []).map(parseTrackable);
}
