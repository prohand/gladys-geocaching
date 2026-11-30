import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { MESSAGES, NotConnectedError } from '../src/service.js';
import { TRIGGERS } from '../src/events.js';
import { createMemoryStore } from '../src/store.js';
import { CONNECTED_CONFIG, createConnectedService } from './helpers.js';

const manifest = JSON.parse(
  await readFile(new URL('../gladys-assistant-integration.json', import.meta.url), 'utf8'),
);
const keysOf = (list) => (list ?? []).map((entry) => entry.key);

test('a refresh publishes the devices, their states and the connection status', async () => {
  let updates = 0;
  const { gladys, service, cloud } = createConnectedService({ onUpdate: () => (updates += 1) });
  const snapshot = await service.refresh();

  assert.equal(snapshot.user.findCount, 120);
  assert.equal(cloud.apiRequests().length, 3, 'profile + geocaches + trackables');
  assert.equal(gladys.fake.discoveredDevices.length, 4);
  assert.equal(gladys.fake.lastState('ext:test-integration:account:PR1A2B3:find-count'), 120);
  assert.deepEqual(gladys.fake.connectionStatus, { connected: true });
  assert.equal(updates, 1, 'the widget is nudged');
  assert.deepEqual(gladys.fake.sceneEvents, [], 'the first snapshot fires nothing');
});

test('an unchanged account publishes nothing again', async () => {
  const { gladys, service } = createConnectedService();
  await service.refresh();
  const states = gladys.fake.states.length;
  const discoveries = gladys.fake.requests.filter((r) => r.path === '/discovered_device').length;
  assert.equal(discoveries, 1);
  await service.refresh();
  assert.equal(gladys.fake.states.length, states, 'no unchanged state is re-sent');
  assert.equal(
    gladys.fake.requests.filter((r) => r.path === '/discovered_device').length,
    discoveries,
    'the same devices are not re-published',
  );
});

test('the changes between two refreshes fire one scene event each', async () => {
  const { gladys, service, cloud } = createConnectedService();
  await service.refresh();

  cloud.data.user.findCount = 123;
  cloud.data.user.awardedFavoritePoints = 26;
  cloud.data.geocaches[0].userData.foundDate = '2026-11-30T10:00:00';
  cloud.data.trackables[0].currentGeocacheCode = null;
  cloud.data.trackables[0].currentGeocacheName = null;
  cloud.data.trackables[0].holder = { username: 'bob' };
  await service.refresh();

  const events = Object.fromEntries(gladys.fake.sceneEvents.map(({ key, data }) => [key, data]));
  assert.deepEqual(Object.keys(events).sort(), [
    TRIGGERS.FAVORITE_POINTS_RECEIVED,
    TRIGGERS.GEOCACHE_FOUND,
    TRIGGERS.NEW_FINDS,
    TRIGGERS.TRACKABLE_MOVED,
  ]);
  assert.deepEqual(events.new_finds, { username: 'cacher42', find_count: 123, new_finds: 3 });
  assert.equal(events.favorite_points_received.new_points, 1);
  assert.equal(events.geocache_found.device, 'ext:test-integration:geocache:GC1A2B3');
  assert.equal(events.geocache_found.found_date, '2026-11-30');
  assert.equal(events.trackable_moved.location, '@bob');
  assert.equal(events.trackable_moved.device, 'ext:test-integration:trackable:TB1A2B3');

  // Once: the next refresh compares against the new data.
  await service.refresh();
  assert.equal(gladys.fake.sceneEvents.length, 4);
});

test('scene event data only carries keys the trigger declares, as primitives', async () => {
  const { gladys, service, cloud } = createConnectedService();
  await service.refresh();
  cloud.data.user.findCount += 1;
  cloud.data.user.awardedFavoritePoints += 1;
  cloud.data.geocaches[0].userData.foundDate = '2026-11-30T10:00:00';
  cloud.data.trackables[0].currentGeocacheCode = 'GC1111';
  await service.refresh();
  cloud.fail.api = 401;
  cloud.fail.token = 400;
  await service.refresh().catch(() => {});

  const fired = new Set();
  for (const { key, data } of gladys.fake.sceneEvents) {
    fired.add(key);
    const trigger = manifest.scene_triggers.find((entry) => entry.key === key);
    assert.ok(trigger, `${key} is declared`);
    const declared = [...keysOf(trigger.fields), ...keysOf(trigger.variables)];
    for (const [name, value] of Object.entries(data)) {
      assert.ok(declared.includes(name), `${key}.${name} is not declared, the core drops it`);
      assert.ok(value === null || typeof value !== 'object', `${key}.${name} is a primitive`);
    }
    for (const variable of trigger.variables ?? []) {
      assert.ok(variable.key in data, `${key} exposes ${variable.key}`);
    }
  }
  assert.equal(fired.size, manifest.scene_triggers.length, 'every trigger is fired');
});

test('a geocache added to the list is not reported as "found now"', async () => {
  const config = { ...CONNECTED_CONFIG, tracked_geocaches: 'GC1A2B3' };
  const { gladys, service } = createConnectedService({ config });
  await service.refresh();
  service.applyConfig({ ...config, tracked_geocaches: 'GC1A2B3, GC4D5E6' });
  await service.refresh();
  assert.deepEqual(gladys.fake.sceneEvents, []);
  assert.equal(gladys.fake.discoveredDevices.length, 4, 'the new device is published');
});

test('a restart compares against the snapshot kept in /data', async () => {
  const store = createMemoryStore();
  const first = createConnectedService({ store });
  await first.service.refresh();

  const second = createConnectedService({ store });
  await second.service.init();
  second.cloud.data.user.findCount = 121;
  await second.service.refresh();
  assert.deepEqual(
    second.gladys.fake.sceneEvents.map((event) => event.key),
    [TRIGGERS.NEW_FINDS],
  );
});

test('a refresh run by a scene action defers the events to the next refresh', async () => {
  const { gladys, service, cloud } = createConnectedService();
  await service.refresh();
  cloud.data.user.findCount = 125;
  const snapshot = await service.refresh({ fireEvents: false });
  assert.equal(snapshot.user.findCount, 125, 'the data is fresh');
  assert.deepEqual(gladys.fake.sceneEvents, [], 'no event through the action itself');
  await service.refresh();
  assert.deepEqual(gladys.fake.sceneEvents, [
    { key: TRIGGERS.NEW_FINDS, data: { username: 'cacher42', find_count: 125, new_finds: 5 } },
  ]);
});

test('concurrent refreshes share one set of API calls', async () => {
  const { service, cloud } = createConnectedService();
  await Promise.all([service.refresh(), service.refresh(), service.refresh()]);
  assert.equal(cloud.apiRequests().length, 3);
});

test('an expiring access token is renewed and stored back in the config', async () => {
  const { gladys, service, cloud, advance } = createConnectedService();
  advance(3_600_000);
  await service.refresh();
  const [tokenRequest] = cloud.requests;
  assert.equal(tokenRequest.url.hostname, 'oauth.geocaching.com');
  assert.equal(tokenRequest.body.get('grant_type'), 'refresh_token');
  assert.equal(gladys.fake.config.access_token, 'access-2');
  assert.equal(gladys.fake.config.refresh_token, 'refresh-2');
  assert.equal(gladys.fake.config.token_redirect_uri, CONNECTED_CONFIG.token_redirect_uri);
});

test('an access token revoked early gets one retry with a new token', async () => {
  const { service, cloud } = createConnectedService();
  cloud.validToken = 'something-else';
  const snapshot = await service.refresh();
  assert.equal(snapshot.user.username, 'cacher42');
  assert.equal(cloud.issued, 1, 'one renewal');
});

test('a refused refresh token asks the user to reconnect, once', async () => {
  let updates = 0;
  const { gladys, service, cloud } = createConnectedService({ onUpdate: () => (updates += 1) });
  cloud.validToken = 'revoked';
  cloud.fail.token = 400;
  await assert.rejects(service.refresh(), { status: 400 });
  assert.deepEqual(gladys.fake.connectionStatus, { connected: false, message: MESSAGES.RECONNECT });
  assert.deepEqual(
    gladys.fake.sceneEvents.map((event) => event.key),
    [TRIGGERS.ACCOUNT_DISCONNECTED],
  );
  assert.equal(service.isConnected(), false);
  assert.ok(updates > 0, 'the widget shows it');

  await assert.rejects(service.refresh(), NotConnectedError);
  assert.equal(gladys.fake.sceneEvents.length, 1, 'no second event');
});

test('a network failure is reported, and the next success clears it', async () => {
  const { gladys, service, cloud } = createConnectedService();
  cloud.fail.api = 503;
  await assert.rejects(service.refresh(), { status: 503 });
  assert.deepEqual(gladys.fake.connectionStatus, {
    connected: false,
    message: MESSAGES.UNREACHABLE,
  });
  assert.ok(service.lastError);
  delete cloud.fail.api;
  await service.refresh();
  assert.deepEqual(gladys.fake.connectionStatus, { connected: true });
  assert.equal(service.lastError, null);
});

test('without credentials or tokens, the status says what to do', async () => {
  const unconfigured = createConnectedService({ config: {} });
  await assert.rejects(unconfigured.service.refresh(), NotConnectedError);
  assert.deepEqual(unconfigured.gladys.fake.connectionStatus.message, MESSAGES.NOT_CONFIGURED);
  assert.equal(unconfigured.cloud.requests.length, 0);

  const unlinked = createConnectedService({ config: { client_id: 'c', client_secret: 's' } });
  await assert.rejects(unlinked.service.refresh(), NotConnectedError);
  assert.deepEqual(unlinked.gladys.fake.connectionStatus.message, MESSAGES.NOT_CONNECTED);
});

test('the OAuth flow: consent URL with PKCE, then code exchange and first refresh', async () => {
  const { gladys, service, cloud } = createConnectedService({
    config: { client_id: 'client', client_secret: 'secret', tracked_geocaches: 'GC1A2B3' },
  });
  const url = new URL(service.authorizeUrl('https://gladys.local/cb'));
  const state = url.searchParams.get('state');
  assert.equal(url.searchParams.get('code_challenge_method'), 'S256');

  await assert.rejects(
    service.handleCallback({ code: 'c', state: 'forged', redirectUri: 'https://gladys.local/cb' }),
    /state/,
  );
  const snapshot = await service.handleCallback({
    code: 'code-1',
    state,
    redirectUri: 'https://gladys.local/cb',
  });
  assert.equal(snapshot.user.username, 'cacher42');
  const [exchange] = cloud.requests;
  assert.equal(exchange.body.get('grant_type'), 'authorization_code');
  assert.ok(exchange.body.get('code_verifier').length >= 43);
  assert.equal(gladys.fake.config.refresh_token, 'refresh-2');
  assert.equal(gladys.fake.config.token_redirect_uri, 'https://gladys.local/cb');
  assert.deepEqual(gladys.fake.connectionStatus, { connected: true });

  // The state is single-use.
  await assert.rejects(service.handleCallback({ code: 'x', state }), /state/);
});

test('the consent URL needs the client credentials first', () => {
  const { service } = createConnectedService({ config: {} });
  assert.throws(() => service.authorizeUrl('https://gladys.local/cb'), NotConnectedError);
});

test('reconnecting after a refusal clears the disconnected state', async () => {
  const { service, cloud } = createConnectedService();
  cloud.validToken = 'revoked';
  cloud.fail.token = 400;
  await service.refresh().catch(() => {});
  delete cloud.fail.token;
  const url = new URL(service.authorizeUrl('https://gladys.local/cb'));
  await service.handleCallback({
    code: 'code',
    state: url.searchParams.get('state'),
    redirectUri: 'https://gladys.local/cb',
  });
  assert.equal(service.isConnected(), true);
});

test('applyConfig reports what changed, and keeps the newest tokens', async () => {
  const { service, advance } = createConnectedService();
  assert.deepEqual(service.applyConfig({ ...CONNECTED_CONFIG, poll_frequency: 7200 }), {
    pollChanged: true,
    trackedChanged: false,
    credentialsChanged: false,
  });
  advance(3_600_000);
  await service.refresh(); // renews the token
  // An older copy of the config must not bring the expired token back.
  service.applyConfig(CONNECTED_CONFIG);
  assert.equal(service.tokens.accessToken, 'access-2');
});

test('the timer refreshes at the configured interval', async (t) => {
  t.mock.timers.enable({ apis: ['setInterval'] });
  const { service, cloud } = createConnectedService();
  await service.start();
  assert.equal(cloud.apiRequests().length, 3, 'refreshed on start');
  t.mock.timers.tick(3600 * 1000); // the default interval, one hour
  await new Promise((resolve) => setImmediate(resolve));
  await service.inflight;
  assert.equal(cloud.apiRequests().length, 6, 'refreshed after one interval');
  service.stop();
});

test('a quick Gladys reconnection does not read the account again', async (t) => {
  t.mock.timers.enable({ apis: ['setInterval'] });
  const { service, cloud, advance } = createConnectedService();
  await service.start();
  service.stop();
  advance(60_000);
  await service.start();
  assert.equal(cloud.apiRequests().length, 3);
  service.stop();
});

test('look up any geocache or trackable by its code', async () => {
  const { service } = createConnectedService();
  assert.equal((await service.getGeocache(' gc4d5e6 ')).foundDate, '2024-05-12');
  assert.equal((await service.getTrackable('TB1A2B3')).name, 'Rubber duck');
  await assert.rejects(service.getGeocache('hello'), /Invalid geocache code/);
  await assert.rejects(service.getGeocache('GC0000'), /not found/);
  await assert.rejects(service.getTrackable('GC1A2B3'), /Invalid trackable code/);
});

test('an API refusal that is not about the tokens keeps the account connected', async () => {
  const { gladys, service, cloud } = createConnectedService();
  cloud.fail.api = 403;
  await assert.rejects(service.refresh(), { status: 403 });
  assert.equal(service.isConnected(), true);
  assert.deepEqual(gladys.fake.sceneEvents, []);
  assert.deepEqual(gladys.fake.connectionStatus.message, MESSAGES.UNREACHABLE);
});
