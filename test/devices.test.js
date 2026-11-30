import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEVICE_FEATURE_CATEGORIES,
  DEVICE_FEATURE_TYPES,
  DEVICE_FEATURE_UNITS,
} from '@gladysassistant/integration-sdk';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import {
  DEVICE_BLUEPRINTS,
  buildDeviceStates,
  buildDiscoveredDevices,
} from '../src/devices/index.js';
import { parseGeocache, parseTrackable, parseUser } from '../src/geocaching.js';
import { GEOCACHES, TRACKABLES, USER } from './helpers.js';

const gladys = createFakeGladys();
const snapshot = {
  user: parseUser(USER),
  geocaches: GEOCACHES.map(parseGeocache),
  trackables: TRACKABLES.map(parseTrackable),
  updatedAt: '2026-11-30T12:00:00.000Z',
};

test('every blueprint exposes the required shape', () => {
  for (const bp of DEVICE_BLUEPRINTS) {
    assert.equal(typeof bp.key, 'string');
    assert.equal(typeof bp.buildDevices, 'function');
    assert.equal(typeof bp.buildStates, 'function');
  }
});

test('one account device, one device per tracked geocache and trackable', () => {
  const devices = buildDiscoveredDevices(gladys, snapshot);
  assert.deepEqual(
    devices.map((device) => device.name),
    ['Geocaching cacher42', 'GC1A2B3 The old oak', 'GC4D5E6 Bridge view', 'TB1A2B3 Rubber duck'],
  );
});

test('no snapshot yet, no device', () => {
  assert.deepEqual(buildDiscoveredDevices(gladys, null), []);
  assert.deepEqual(buildDeviceStates(gladys, null), []);
});

test('external ids are keyed on the platform reference codes, never on a name', () => {
  const ids = buildDiscoveredDevices(gladys, snapshot).map((device) => device.external_id);
  assert.deepEqual(ids, [
    'ext:test-integration:account:PR1A2B3',
    'ext:test-integration:geocache:GC1A2B3',
    'ext:test-integration:geocache:GC4D5E6',
    'ext:test-integration:trackable:TB1A2B3',
  ]);
  const renamed = structuredClone(snapshot);
  renamed.user.username = 'new-name';
  renamed.geocaches[0].name = 'Renamed';
  assert.deepEqual(
    buildDiscoveredDevices(gladys, renamed).map((device) => device.external_id),
    ids,
  );
});

test('Gladys accepts the discovery payload', async () => {
  // The SDK fake checks the payload like the host API: external_id prefix,
  // known category/type/unit, every column Gladys needs to create a feature.
  const fresh = createFakeGladys();
  await fresh.publishDiscoveredDevices(buildDiscoveredDevices(fresh, snapshot));
  assert.equal(fresh.fake.discoveredDevices.length, 4);
});

test('every feature carries the columns Gladys needs to create it', () => {
  for (const device of buildDiscoveredDevices(gladys, snapshot)) {
    for (const feature of device.features) {
      const where = `${device.name} / ${feature.name ?? feature.external_id}`;
      assert.ok(typeof feature.name === 'string' && feature.name.length > 0, `${where}: name`);
      assert.ok(Number.isFinite(feature.min), `${where}: min must be a finite number`);
      assert.ok(Number.isFinite(feature.max), `${where}: max must be a finite number`);
      assert.ok(feature.min <= feature.max, `${where}: min must not exceed max`);
      assert.equal(typeof feature.read_only, 'boolean', `${where}: read_only`);
      assert.equal(typeof feature.has_feedback, 'boolean', `${where}: has_feedback`);
      assert.equal(feature.read_only, true, `${where}: Geocaching data is read-only`);
    }
  }
});

test('no device is polled by Gladys: the service runs its own refresh timer', () => {
  for (const device of buildDiscoveredDevices(gladys, snapshot)) {
    assert.equal(device.poll_frequency, undefined, `${device.name}: polled for nothing`);
  }
});

test('the account device carries the five Home Assistant counters', () => {
  const [accountDevice] = buildDiscoveredDevices(gladys, snapshot);
  assert.equal(accountDevice.features.length, 5);
  for (const feature of accountDevice.features) {
    assert.equal(feature.category, DEVICE_FEATURE_CATEGORIES.COUNTER_SENSOR);
    assert.equal(feature.type, DEVICE_FEATURE_TYPES.SENSOR.INTEGER);
  }
});

test('the trackable distance is in kilometers', () => {
  const trackableDevice = buildDiscoveredDevices(gladys, snapshot).at(-1);
  const distance = trackableDevice.features.find(
    (feature) => feature.category === DEVICE_FEATURE_CATEGORIES.DISTANCE_SENSOR,
  );
  assert.equal(distance.unit, DEVICE_FEATURE_UNITS.KM);
});

test('the states follow the snapshot; a geocache not found yet has no found date', async () => {
  const fresh = createFakeGladys();
  await fresh.publishStates(buildDeviceStates(fresh, snapshot));
  const id = (suffix) => `ext:test-integration:${suffix}`;
  assert.equal(fresh.fake.lastState(id('account:PR1A2B3:find-count')), 120);
  assert.equal(fresh.fake.lastState(id('account:PR1A2B3:awarded-favorite-points')), 25);
  assert.equal(fresh.fake.lastState(id('geocache:GC1A2B3:favorite-points')), 42);
  assert.equal(fresh.fake.lastState(id('geocache:GC1A2B3:found-date')), undefined);
  assert.equal(fresh.fake.lastState(id('trackable:TB1A2B3:distance')), 1234.6);
  const texts = fresh.fake.states.filter((state) => state.text !== undefined);
  assert.deepEqual(
    texts.map((state) => state.text),
    ['2024-05-12', 'GC9Z8Y7 Harbour'],
  );
});
