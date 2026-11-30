// The SDK wiring of src/app.js, driven like Gladys drives it: through the
// SDK's fake Gladys (connect, OAuth, actions, scenes, widgets, config).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { registerHandlers } from '../src/app.js';
import { ACCOUNT_WIDGET } from '../src/widgets.js';
import { CONNECTED_CONFIG, createConnectedService } from './helpers.js';

const flush = () => new Promise((resolve) => setImmediate(resolve));

async function connectedApp(t, options) {
  t.mock.timers.enable({ apis: ['setInterval'] });
  const app = createConnectedService(options);
  registerHandlers(app.gladys, app.service);
  await app.gladys.connect();
  await app.service.inflight?.catch(() => {});
  t.after(() => app.service.stop());
  return app;
}

test('on connection: reads the config, refreshes, publishes and reports connected', async (t) => {
  const { gladys } = await connectedApp(t);
  assert.equal(gladys.fake.discoveredDevices.length, 4);
  assert.equal(gladys.fake.lastState('ext:test-integration:account:PR1A2B3:hide-count'), 3);
  assert.deepEqual(gladys.fake.connectionStatus, { connected: true });
  assert.ok(gladys.fake.widgetRefreshes.includes(ACCOUNT_WIDGET));
});

test('the Connect button: consent URL, then callback, then data', async (t) => {
  const { gladys, cloud } = await connectedApp(t, {
    config: { client_id: 'client', client_secret: 'secret' },
  });
  const ack = await gladys.fake.oauthAuthorizeUrl('account', 'https://gladys.local/cb');
  assert.equal(ack.success, true);
  const url = new URL(ack.data.authorize_url);
  assert.equal(url.hostname, 'www.geocaching.com');

  const callback = await gladys.fake.oauthCallback('account', {
    code: 'code-1',
    state: url.searchParams.get('state'),
    redirectUri: 'https://gladys.local/cb',
  });
  assert.equal(callback.success, true);
  assert.equal(cloud.issued, 1);
  assert.deepEqual(gladys.fake.connectionStatus, { connected: true });
  assert.equal(gladys.fake.discoveredDevices.length, 1, 'the account, nothing tracked yet');
});

test('the test_connection button answers under the button', async (t) => {
  const { gladys } = await connectedApp(t);
  const ack = await gladys.fake.action('test_connection', {});
  assert.equal(ack.success, true);
  assert.match(ack.data.message.en, /cacher42/);
  assert.match(ack.data.message.de, /cacher42/);
});

test('scene actions run through onSceneAction', async (t) => {
  const { gladys } = await connectedApp(t);
  const ack = await gladys.fake.sceneAction('get_geocache', { code: 'GC4D5E6' });
  assert.equal(ack.success, true);
  assert.equal(ack.data.outputs.found_date, '2024-05-12');
  const failed = await gladys.fake.sceneAction('get_trackable', { code: 'nope' });
  assert.equal(failed.success, false);
});

test('the widget is served and its button handled', async (t) => {
  const { gladys } = await connectedApp(t);
  const content = await gladys.fake.widgetGet(ACCOUNT_WIDGET, { settings: {}, language: 'fr' });
  assert.equal(content.success, true);
  assert.ok(JSON.stringify(content.data).includes('cacher42'));
  const action = await gladys.fake.widgetAction(ACCOUNT_WIDGET, 'refresh', {}, { settings: {} });
  assert.equal(action.success, true);
});

test('a new tracked code in the config refreshes and publishes its device', async (t) => {
  const { gladys } = await connectedApp(t);
  await gladys.fake.configUpdated({ ...CONNECTED_CONFIG, tracked_trackables: '' });
  await flush();
  await flush();
  assert.equal(gladys.fake.discoveredDevices.length, 3, 'the trackable left the list');
});

test('a created device receives the last values right away', async (t) => {
  const { gladys } = await connectedApp(t);
  const statesBefore = gladys.fake.states.length;
  const [device] = gladys.fake.discoveredDevices;
  await gladys.fake.deviceCreated(device);
  assert.ok(gladys.fake.states.length > statesBefore, 'the forgotten states are sent again');
});

test('a scan re-publishes the devices', async (t) => {
  const { gladys } = await connectedApp(t);
  await gladys.fake.scanRequest();
  assert.equal(gladys.fake.discoveredDevices.length, 4);
});
