import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { SCENE_ACTIONS } from '../src/scenes.js';
import { ACTIONS } from '../src/actions.js';
import { MESSAGES } from '../src/service.js';
import { createConnectedService } from './helpers.js';

const manifest = JSON.parse(
  await readFile(new URL('../gladys-assistant-integration.json', import.meta.url), 'utf8'),
);
const keysOf = (list) => (list ?? []).map((entry) => entry.key);
const outputsOf = (key) =>
  keysOf(manifest.scene_actions.find((action) => action.key === key).outputs);

// The outputs match the declaration exactly: an undeclared key is dropped by
// the core, a declared one missing would read empty in the scene.
function assertDeclaredOutputs(key, outputs) {
  assert.deepEqual(Object.keys(outputs).sort(), outputsOf(key).sort());
  for (const [name, value] of Object.entries(outputs)) {
    assert.ok(['string', 'number', 'boolean'].includes(typeof value), `${key}.${name} is a scalar`);
  }
}

test('refresh reads the account and returns its counters', async () => {
  const { service } = createConnectedService();
  const outputs = await SCENE_ACTIONS.refresh(service, { fields: {} });
  assertDeclaredOutputs('refresh', outputs);
  assert.equal(outputs.find_count, 120);
  assert.equal(outputs.username, 'cacher42');
});

test('refresh never fires a scene event itself, so a scene cannot loop', async () => {
  const { gladys, service, cloud } = createConnectedService();
  await service.refresh();
  cloud.data.user.findCount += 2;
  await SCENE_ACTIONS.refresh(service, { fields: {} });
  assert.deepEqual(gladys.fake.sceneEvents, []);
});

test('get_geocache returns the geocache outputs', async () => {
  const { service } = createConnectedService();
  const outputs = await SCENE_ACTIONS.get_geocache(service, { fields: { code: 'GC4D5E6' } });
  assertDeclaredOutputs('get_geocache', outputs);
  assert.equal(outputs.found, true);
  assert.equal(outputs.found_date, '2024-05-12');

  const notFound = await SCENE_ACTIONS.get_geocache(service, { fields: { code: 'GC1A2B3' } });
  assert.equal(notFound.found, false);
  assert.equal(notFound.found_date, '');
});

test('get_trackable returns the trackable outputs', async () => {
  const { service } = createConnectedService();
  const outputs = await SCENE_ACTIONS.get_trackable(service, { fields: { code: 'tb1a2b3' } });
  assertDeclaredOutputs('get_trackable', outputs);
  assert.equal(outputs.location, 'GC9Z8Y7 Harbour');
  assert.equal(outputs.missing, false);
});

test('a scene action with a bad code fails that action only', async () => {
  const { service } = createConnectedService();
  await assert.rejects(SCENE_ACTIONS.get_geocache(service, { fields: { code: 'nope' } }));
});

test('test_connection answers in four languages', async () => {
  const { service } = createConnectedService();
  const message = await ACTIONS.test_connection(service, { fields: {} });
  assert.deepEqual(Object.keys(message).sort(), ['de', 'en', 'es', 'fr']);
  assert.match(message.en, /cacher42/);
  assert.match(message.fr, /120 \/ 3/);
});

test('test_connection explains a setup that is not finished', async () => {
  const { service } = createConnectedService({ config: {} });
  assert.deepEqual(await ACTIONS.test_connection(service, { fields: {} }), MESSAGES.NOT_CONFIGURED);
});
