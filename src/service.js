// -----------------------------------------------------------------------------
// The Geocaching account service: OAuth connection, periodic refresh, device
// states and scene events. index.js only wires it to the SDK handlers.
//
// One refresh reads the whole account (profile + tracked geocaches + tracked
// trackables, at most 3 API calls) on its own timer: Gladys polls at most
// once a minute, far too often for a service counted per call, and the scene
// triggers must fire even before the user creates any device.
// -----------------------------------------------------------------------------

import { randomUUID } from 'node:crypto';
import { createLogger } from '@gladysassistant/integration-sdk';
import {
  TOKEN_KEYS,
  isGeocacheCode,
  isTrackableCode,
  normalizeConfig,
  parseGeocacheCodes,
  parseTrackableCodes,
} from './config.js';
import {
  GeocachingApiError,
  buildAuthorizeUrl,
  createPkce,
  exchangeCode,
  fetchGeocaches,
  fetchTrackables,
  fetchUser,
  refreshAccessToken,
} from './geocaching.js';
import { buildDeviceStates, buildDiscoveredDevices } from './devices/index.js';
import { TRIGGERS, diffSnapshots } from './events.js';

// Refresh the access token (valid one hour) a little before it expires.
const TOKEN_MARGIN_MS = 2 * 60 * 1000;
// A refresh this recent is not repeated when the timer restarts.
const RECENT_REFRESH_MS = 5 * 60 * 1000;
// A "Connect" click not completed within this delay is forgotten.
const AUTHORIZATION_TTL_MS = 15 * 60 * 1000;

export const MESSAGES = {
  NOT_CONFIGURED: {
    en: 'Enter the client ID and secret of your Geocaching API application.',
    fr: "Saisissez l'identifiant client et le secret de votre application API Geocaching.",
    de: 'Geben Sie die Client-ID und das Secret Ihrer Geocaching-API-Anwendung ein.',
    es: 'Introduzca el ID de cliente y el secreto de su aplicación de la API de Geocaching.',
  },
  NOT_CONNECTED: {
    en: 'Click "Connect" to link your Geocaching account.',
    fr: 'Cliquez sur « Connecter » pour lier votre compte Geocaching.',
    de: 'Klicken Sie auf „Verbinden“, um Ihr Geocaching-Konto zu verknüpfen.',
    es: 'Haga clic en «Conectar» para vincular su cuenta de Geocaching.',
  },
  RECONNECT: {
    en: 'Geocaching refused the connection: click "Connect" again.',
    fr: 'Geocaching a refusé la connexion : cliquez à nouveau sur « Connecter ».',
    de: 'Geocaching hat die Verbindung abgelehnt: Klicken Sie erneut auf „Verbinden“.',
    es: 'Geocaching rechazó la conexión: haga clic de nuevo en «Conectar».',
  },
  UNREACHABLE: {
    en: 'Geocaching is unreachable for now, retrying at the next refresh.',
    fr: 'Geocaching est injoignable pour le moment, nouvel essai au prochain rafraîchissement.',
    de: 'Geocaching ist derzeit nicht erreichbar, neuer Versuch bei der nächsten Aktualisierung.',
    es: 'Geocaching no está disponible por ahora, se reintentará en la próxima actualización.',
  },
};

/** Raised when the integration cannot call the API yet (setup incomplete). */
export class NotConnectedError extends Error {
  constructor(message) {
    super(message.en);
    this.name = 'NotConnectedError';
    this.localized = message;
  }
}

function tokensFromConfig(config) {
  if (!config[TOKEN_KEYS.REFRESH_TOKEN] && !config[TOKEN_KEYS.ACCESS_TOKEN]) {
    return null;
  }
  return {
    accessToken: config[TOKEN_KEYS.ACCESS_TOKEN] || null,
    refreshToken: config[TOKEN_KEYS.REFRESH_TOKEN] || null,
    expiresAt: Number(config[TOKEN_KEYS.EXPIRES_AT]) || 0,
    redirectUri: config[TOKEN_KEYS.REDIRECT_URI] || null,
  };
}

export class GeocachingService {
  /**
   * @param {import('@gladysassistant/integration-sdk').GladysIntegration} gladys
   * @param {object} [options]
   * @param {typeof fetch} [options.fetch] HTTP client (mocked in the tests)
   * @param {{ load(): Promise<any>, save(value: any): Promise<void> }} [options.store]
   * @param {() => number} [options.now]
   * @param {() => void} [options.onUpdate] called after every refresh (widgets)
   */
  constructor(gladys, { fetch, store = null, now = Date.now, onUpdate } = {}) {
    this.gladys = gladys;
    this.http = { fetch: fetch ?? ((...args) => globalThis.fetch(...args)), now };
    this.store = store;
    this.now = now;
    this.onUpdate = onUpdate;
    this.logger = createLogger({ name: 'geocaching' });
    this.config = normalizeConfig();
    this.tokens = null;
    // Latest data read, and the data the scene events are computed against
    // (they differ after a refresh run by a scene action, see refresh()).
    this.snapshot = null;
    this.baseline = null;
    this.pendingAuthorization = null;
    this.authFailed = false;
    this.lastError = null;
    this.lastRefreshAt = 0;
    this.publishedDevices = null;
    this.inflight = null;
    this.timer = null;
  }

  /** Read the snapshot persisted before the last restart. */
  async init() {
    if (this.store) {
      this.baseline = (await this.store.load()) ?? null;
      this.snapshot = this.baseline;
    }
  }

  /**
   * Take a new configuration into account. Resolves what changed, so the
   * caller decides whether a refresh or a new timer is needed.
   */
  applyConfig(raw = {}) {
    const previous = this.config;
    this.config = normalizeConfig(raw);
    const stored = tokensFromConfig(this.config);
    // setConfig echoes our own tokens back: keep the newest pair.
    if (stored && (!this.tokens || stored.expiresAt >= this.tokens.expiresAt)) {
      this.tokens = stored;
    }
    return {
      pollChanged: previous.poll_frequency !== this.config.poll_frequency,
      trackedChanged:
        previous.tracked_geocaches !== this.config.tracked_geocaches ||
        previous.tracked_trackables !== this.config.tracked_trackables,
      credentialsChanged:
        previous.client_id !== this.config.client_id ||
        previous.client_secret !== this.config.client_secret,
    };
  }

  isConfigured() {
    return Boolean(this.config.client_id && this.config.client_secret);
  }

  isConnected() {
    return Boolean(this.tokens?.refreshToken || this.tokens?.accessToken) && !this.authFailed;
  }

  // --- OAuth ------------------------------------------------------------------

  /** Handler of onOAuthAuthorizeUrl: the Geocaching consent page. */
  authorizeUrl(redirectUri) {
    if (!this.isConfigured()) {
      throw new NotConnectedError(MESSAGES.NOT_CONFIGURED);
    }
    const { verifier, challenge } = createPkce();
    const state = randomUUID();
    this.pendingAuthorization = { state, verifier, redirectUri, createdAt: this.now() };
    // Not a secret, and the user must register it in the Geocaching app.
    this.logger.info(`Authorization requested, redirect URI: ${redirectUri}`);
    return buildAuthorizeUrl({
      clientId: this.config.client_id,
      redirectUri,
      state,
      codeChallenge: challenge,
    });
  }

  /** Handler of onOAuthCallback: exchange the code, store the tokens, refresh. */
  async handleCallback({ code, state, redirectUri }) {
    const pending = this.pendingAuthorization;
    if (
      !pending ||
      pending.state !== state ||
      this.now() - pending.createdAt > AUTHORIZATION_TTL_MS
    ) {
      throw new Error('Invalid or expired authorization state, click "Connect" again');
    }
    this.pendingAuthorization = null;
    const tokens = await exchangeCode(
      {
        clientId: this.config.client_id,
        clientSecret: this.config.client_secret,
        code,
        codeVerifier: pending.verifier,
        redirectUri: redirectUri ?? pending.redirectUri,
      },
      this.http,
    );
    await this.saveTokens({ ...tokens, redirectUri: redirectUri ?? pending.redirectUri });
    this.authFailed = false;
    this.logger.info('Geocaching account connected');
    return this.refresh();
  }

  async saveTokens(tokens) {
    this.tokens = { ...tokens, refreshToken: tokens.refreshToken ?? this.tokens?.refreshToken };
    await this.gladys.setConfig({
      [TOKEN_KEYS.ACCESS_TOKEN]: this.tokens.accessToken,
      [TOKEN_KEYS.REFRESH_TOKEN]: this.tokens.refreshToken ?? '',
      [TOKEN_KEYS.EXPIRES_AT]: this.tokens.expiresAt,
      [TOKEN_KEYS.REDIRECT_URI]: this.tokens.redirectUri ?? '',
    });
  }

  async renewAccessToken() {
    if (!this.tokens?.refreshToken) {
      throw new GeocachingApiError(401, 'No refresh token');
    }
    const renewed = await refreshAccessToken(
      {
        clientId: this.config.client_id,
        clientSecret: this.config.client_secret,
        refreshToken: this.tokens.refreshToken,
        redirectUri: this.tokens.redirectUri,
      },
      this.http,
    );
    await this.saveTokens({ ...renewed, redirectUri: this.tokens.redirectUri });
    return this.tokens.accessToken;
  }

  async accessToken() {
    if (!this.isConfigured()) {
      throw new NotConnectedError(MESSAGES.NOT_CONFIGURED);
    }
    if (!this.isConnected()) {
      throw new NotConnectedError(this.authFailed ? MESSAGES.RECONNECT : MESSAGES.NOT_CONNECTED);
    }
    if (this.tokens.accessToken && this.tokens.expiresAt - TOKEN_MARGIN_MS > this.now()) {
      return this.tokens.accessToken;
    }
    return this.renewAccessToken();
  }

  /**
   * Run an API call with a valid access token; a 401 (token revoked early)
   * gets one retry with a renewed token. A refused renewal means the user
   * must connect again: flagged once, with a scene event.
   */
  async callApi(call) {
    try {
      try {
        return await call(await this.accessToken());
      } catch (err) {
        if (
          !(err instanceof GeocachingApiError) ||
          err.status !== 401 ||
          !this.tokens?.refreshToken
        ) {
          throw err;
        }
        return await call(await this.renewAccessToken());
      }
    } catch (err) {
      if (err instanceof GeocachingApiError && err.isAuthError && !this.authFailed) {
        await this.markDisconnected(err);
      }
      throw err;
    }
  }

  async markDisconnected(err) {
    this.authFailed = true;
    this.logger.warn(`Geocaching refused the tokens: ${err.message}`);
    await this.setStatus(false, MESSAGES.RECONNECT);
    await this.fire([
      { key: TRIGGERS.ACCOUNT_DISCONNECTED, data: { reason: err.message.slice(0, 200) } },
    ]);
    this.onUpdate?.();
  }

  // --- Refresh ----------------------------------------------------------------

  /**
   * Read the whole account now. Concurrent calls share the same request.
   *
   * `fireEvents: false` (scene actions) leaves the scene events to the next
   * refresh: a scene never fires an event through its own action, so
   * "on new finds -> refresh" cannot loop. The transition is not lost: the
   * events are computed against the last baseline, not the last read.
   */
  refresh({ fireEvents = true } = {}) {
    if (!this.inflight) {
      this.inflight = this.doRefresh({ fireEvents }).finally(() => {
        this.inflight = null;
      });
    }
    return this.inflight;
  }

  async doRefresh({ fireEvents }) {
    let next;
    try {
      const user = await this.callApi((token) => fetchUser(token, this.http));
      const geocaches = await this.callApi((token) =>
        fetchGeocaches(parseGeocacheCodes(this.config.tracked_geocaches), token, this.http),
      );
      const trackables = await this.callApi((token) =>
        fetchTrackables(parseTrackableCodes(this.config.tracked_trackables), token, this.http),
      );
      next = { user, geocaches, trackables, updatedAt: new Date(this.now()).toISOString() };
    } catch (err) {
      await this.reportFailure(err);
      throw err;
    }

    const events = fireEvents ? diffSnapshots(this.gladys, this.baseline, next) : [];
    this.snapshot = next;
    this.lastRefreshAt = this.now();
    this.lastError = null;
    if (fireEvents || !this.baseline) {
      this.baseline = next;
      if (this.store) {
        await this.store
          .save(next)
          .catch((err) => this.logger.warn(`Could not save the snapshot: ${err.message}`));
      }
    }
    await this.publishDevices();
    await this.publishStates();
    await this.fire(events);
    await this.setStatus(true);
    this.onUpdate?.();
    this.logger.info(
      `Refreshed ${next.user.username}: ${next.user.findCount} finds, ` +
        `${next.geocaches.length} geocache(s), ${next.trackables.length} trackable(s)`,
    );
    return next;
  }

  async reportFailure(err) {
    this.lastError = err;
    if (err instanceof NotConnectedError) {
      await this.setStatus(false, err.localized);
    } else if (!(err instanceof GeocachingApiError && err.isAuthError)) {
      // Auth errors were already reported by markDisconnected.
      this.logger.warn(`Refresh failed: ${err.message}`);
      await this.setStatus(false, MESSAGES.UNREACHABLE);
    }
    this.onUpdate?.();
  }

  async setStatus(connected, message) {
    try {
      await this.gladys.setConnectionStatus(connected, message);
    } catch (err) {
      this.logger.debug(`Connection status not sent: ${err.message}`);
    }
  }

  /** Publish the discovery list, only when it changed (new code, renamed cache...). */
  async publishDevices({ force = false } = {}) {
    const devices = buildDiscoveredDevices(this.gladys, this.snapshot);
    const signature = JSON.stringify(devices);
    if (!force && signature === this.publishedDevices) {
      return;
    }
    await this.gladys.publishDiscoveredDevices(devices);
    this.publishedDevices = signature;
  }

  /** Publish the states that changed since the last publication. */
  async publishStates() {
    const states = buildDeviceStates(this.gladys, this.snapshot);
    if (states.length > 0) {
      await this.gladys.publishChangedStates(states);
    }
  }

  async fire(events) {
    for (const { key, data } of events) {
      try {
        await this.gladys.publishSceneEvent(key, data);
      } catch (err) {
        this.logger.warn(`Scene event ${key} not sent: ${err.message}`);
      }
    }
  }

  // --- Timer ------------------------------------------------------------------

  /**
   * Refresh now, then every `poll_frequency` seconds. A Gladys reconnection
   * right after a refresh does not read the account again: the API counts
   * calls, and the data has not moved.
   */
  start() {
    this.stop();
    const run = () =>
      this.refresh().catch(() => {
        // Already reported (connection status + log): retry at the next tick.
      });
    this.timer = setInterval(run, this.config.poll_frequency * 1000);
    if (this.lastRefreshAt && this.now() - this.lastRefreshAt < RECENT_REFRESH_MS) {
      return this.publishStates().catch(() => {});
    }
    return run();
  }

  stop() {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  // --- On-demand lookups (scene actions) ---------------------------------------

  async getGeocache(rawCode) {
    const code = String(rawCode ?? '')
      .trim()
      .toUpperCase();
    if (!isGeocacheCode(code)) {
      throw new Error(`Invalid geocache code: "${rawCode}" (expected GC...)`);
    }
    const [cache] = await this.callApi((token) => fetchGeocaches([code], token, this.http));
    if (!cache) {
      throw new Error(`Geocache ${code} not found`);
    }
    return cache;
  }

  async getTrackable(rawCode) {
    const code = String(rawCode ?? '')
      .trim()
      .toUpperCase();
    if (!isTrackableCode(code)) {
      throw new Error(`Invalid trackable code: "${rawCode}" (expected TB...)`);
    }
    const [item] = await this.callApi((token) => fetchTrackables([code], token, this.http));
    if (!item) {
      throw new Error(`Trackable ${code} not found`);
    }
    return item;
  }
}
