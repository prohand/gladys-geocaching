import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_CONFIG,
  MAX_POLL_FREQUENCY,
  MAX_TRACKED_ITEMS,
  MIN_POLL_FREQUENCY,
  normalizeConfig,
  parseGeocacheCodes,
  parseTrackableCodes,
} from '../src/config.js';

test('normalizeConfig returns the defaults when called with no argument', () => {
  assert.deepEqual(normalizeConfig(), DEFAULT_CONFIG);
});

test('normalizeConfig trims the credentials and keeps the token keys', () => {
  const config = normalizeConfig({
    client_id: ' id ',
    client_secret: ' secret\n',
    refresh_token: 'r',
  });
  assert.equal(config.client_id, 'id');
  assert.equal(config.client_secret, 'secret');
  assert.equal(config.refresh_token, 'r', 'the tokens stored off-schema survive');
});

test('normalizeConfig coerces and bounds the refresh interval', () => {
  assert.equal(normalizeConfig({ poll_frequency: '7200' }).poll_frequency, 7200);
  assert.equal(normalizeConfig({ poll_frequency: 60 }).poll_frequency, MIN_POLL_FREQUENCY);
  assert.equal(normalizeConfig({ poll_frequency: 1e9 }).poll_frequency, MAX_POLL_FREQUENCY);
  assert.equal(
    normalizeConfig({ poll_frequency: 'soon' }).poll_frequency,
    DEFAULT_CONFIG.poll_frequency,
  );
});

test('parseGeocacheCodes keeps unique upper-case GC codes, whatever the separator', () => {
  assert.deepEqual(parseGeocacheCodes('gc1a2b3, GC4D5E6;GC1A2B3\nTB12345 hello GC77'), [
    'GC1A2B3',
    'GC4D5E6',
    'GC77',
  ]);
  assert.deepEqual(parseGeocacheCodes(''), []);
  assert.deepEqual(parseGeocacheCodes(undefined), []);
});

test('parseTrackableCodes keeps the TB codes only', () => {
  assert.deepEqual(parseTrackableCodes('tb1a2b3 GC12345, TB9'), ['TB1A2B3', 'TB9']);
});

test('the tracked lists are capped to what one API request serves', () => {
  const many = Array.from({ length: 80 }, (_, i) => `GC${(i + 100).toString(36)}`).join(',');
  assert.equal(parseGeocacheCodes(many).length, MAX_TRACKED_ITEMS);
});
