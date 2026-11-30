// -----------------------------------------------------------------------------
// Integration configuration.
//
// The configuration is filled in by the user in Gladys, from the `config_schema`
// declared in `gladys-assistant-integration.json`. The SDK fetches it
// (`gladys.getConfig()`) and notifies every change (`gladys.onConfigUpdated()`).
//
// The OAuth tokens live in the same configuration, under keys that are NOT in
// the config_schema (see TOKEN_KEYS): free internal storage, never shown in
// the UI, never sent through the front.
// -----------------------------------------------------------------------------

// Defaults: they MUST stay consistent with the `default` values declared in the
// `config_schema` of the manifest (test/manifest.test.js checks it).
export const DEFAULT_CONFIG = {
  client_id: '',
  client_secret: '',
  tracked_geocaches: '',
  tracked_trackables: '',
  // Seconds between two refreshes. Geocaching data moves slowly and the API
  // counts calls per user: Home Assistant refreshes once an hour too.
  poll_frequency: 3600,
};

// Bounds of the refresh interval, as declared in the manifest.
export const MIN_POLL_FREQUENCY = 900;
export const MAX_POLL_FREQUENCY = 86400;

// The API serves at most 50 geocaches or trackables per request.
export const MAX_TRACKED_ITEMS = 50;

// Config keys written by the integration itself (setConfig), outside the schema.
export const TOKEN_KEYS = {
  ACCESS_TOKEN: 'access_token',
  REFRESH_TOKEN: 'refresh_token',
  EXPIRES_AT: 'token_expires_at',
  REDIRECT_URI: 'token_redirect_uri',
};

const GEOCACHE_CODE = /^GC[0-9A-Z]{1,8}$/;
const TRACKABLE_CODE = /^TB[0-9A-Z]{1,8}$/;

/**
 * Split a user-typed list of reference codes ("GC1A2B3, gc4d5e6") into
 * unique, upper-case codes of the expected kind. Anything else is ignored:
 * a typo must not make the whole API request fail.
 */
export function parseCodes(raw, pattern) {
  const codes = String(raw ?? '')
    .split(/[\s,;]+/)
    .map((code) => code.trim().toUpperCase())
    .filter((code) => pattern.test(code));
  return [...new Set(codes)].slice(0, MAX_TRACKED_ITEMS);
}

export const parseGeocacheCodes = (raw) => parseCodes(raw, GEOCACHE_CODE);
export const parseTrackableCodes = (raw) => parseCodes(raw, TRACKABLE_CODE);
export const isGeocacheCode = (code) => GEOCACHE_CODE.test(String(code ?? '').toUpperCase());
export const isTrackableCode = (code) => TRACKABLE_CODE.test(String(code ?? '').toUpperCase());

function clampPollFrequency(value) {
  const seconds = Number(value);
  if (!Number.isFinite(seconds)) {
    return DEFAULT_CONFIG.poll_frequency;
  }
  return Math.min(MAX_POLL_FREQUENCY, Math.max(MIN_POLL_FREQUENCY, seconds));
}

/**
 * Merge the user config with the defaults.
 * @param {Record<string, unknown>} raw config returned by the SDK
 */
export function normalizeConfig(raw = {}) {
  return {
    ...DEFAULT_CONFIG,
    ...raw,
    client_id: String(raw.client_id ?? DEFAULT_CONFIG.client_id).trim(),
    client_secret: String(raw.client_secret ?? DEFAULT_CONFIG.client_secret).trim(),
    tracked_geocaches: String(raw.tracked_geocaches ?? DEFAULT_CONFIG.tracked_geocaches),
    tracked_trackables: String(raw.tracked_trackables ?? DEFAULT_CONFIG.tracked_trackables),
    // Config may arrive as strings from a form.
    poll_frequency: clampPollFrequency(raw.poll_frequency ?? DEFAULT_CONFIG.poll_frequency),
  };
}
