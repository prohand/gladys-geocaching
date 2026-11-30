import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateWidgetContent } from '@gladysassistant/integration-sdk';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { ACCOUNT_WIDGET, WIDGETS, refreshWidgets, relativeTime } from '../src/widgets.js';
import { MESSAGES } from '../src/service.js';
import { NOW, createConnectedService } from './helpers.js';

const widget = WIDGETS[ACCOUNT_WIDGET];
const getContent = (service, language = 'en') =>
  widget.get(service, { settings: {}, language, units: 'metric' });

test('the account content is rendered exactly as sent', async () => {
  const { service } = createConnectedService();
  await service.refresh();
  const content = await getContent(service);
  // [] = nothing the core would drop, truncate or trim to the content budget.
  assert.deepEqual(validateWidgetContent(content), []);
  const tiles = content.components.filter((component) => component.type === 'value');
  assert.deepEqual(
    tiles.map((tile) => tile.value),
    [120, 3, 9, 14, 25],
  );
});

test('every state of the widget stays valid', async () => {
  const unconfigured = createConnectedService({ config: {} }).service;
  const unlinked = createConnectedService({
    config: { client_id: 'c', client_secret: 's' },
  }).service;
  const waiting = createConnectedService().service;
  for (const service of [unconfigured, unlinked, waiting]) {
    assert.deepEqual(validateWidgetContent(await getContent(service)), []);
  }
  assert.deepEqual((await getContent(unconfigured)).components[0].text, MESSAGES.NOT_CONFIGURED);
  assert.deepEqual((await getContent(unlinked)).components[0].text, MESSAGES.NOT_CONNECTED);
});

test('a missing trackable and a failed refresh show up in the status list', async () => {
  const { service, cloud } = createConnectedService();
  cloud.data.trackables[0].isMissing = true;
  await service.refresh();
  cloud.fail.api = 503;
  await service.refresh().catch(() => {});
  const content = await getContent(service);
  assert.deepEqual(validateWidgetContent(content), []);
  const { items } = content.components.find((component) => component.type === 'status');
  assert.ok(
    items.some((item) => item.color === 'danger'),
    'missing trackable',
  );
  assert.ok(
    items.some((item) => item.color === 'warning'),
    'failed refresh',
  );
});

test('long names and many trackables still fit the status list', async () => {
  const { service, cloud } = createConnectedService();
  const codes = Array.from({ length: 12 }, (_, i) => `TB${i + 10}`);
  cloud.data.trackables = codes.map((code) => ({
    referenceCode: code,
    name: 'A very long trackable name that goes on and on and on',
    currentGeocacheCode: 'GC12345',
    currentGeocacheName: 'An equally long geocache name, really long',
  }));
  service.applyConfig({ ...service.config, tracked_trackables: codes.join(',') });
  await service.refresh();
  assert.deepEqual(validateWidgetContent(await getContent(service)), []);
});

test('the refresh button refreshes and answers a short toast', async () => {
  const { service, cloud } = createConnectedService();
  await service.refresh();
  const button = (await getContent(service)).components.find((c) => c.type === 'button');
  const message = await widget.action(service, {
    actionKey: button.action.key,
    params: button.action.params ?? {},
    settings: {},
  });
  assert.ok(message.en && message.en.length <= 200);
  assert.equal(cloud.apiRequests().length, 6);
});

test('an unknown widget action fails, so the user sees the error', async () => {
  const { service } = createConnectedService();
  await assert.rejects(
    widget.action(service, { actionKey: 'unknown', params: {}, settings: {} }),
    /Unknown widget action/,
  );
});

test('relativeTime speaks the language of the viewer', () => {
  const tenMinutesAgo = new Date(NOW - 10 * 60_000).toISOString();
  assert.equal(relativeTime(tenMinutesAgo, 'en', NOW), '10 minutes ago');
  assert.equal(relativeTime(tenMinutesAgo, 'fr', NOW), 'il y a 10 minutes');
  assert.equal(
    relativeTime(new Date(NOW - 3 * 3_600_000).toISOString(), 'de', NOW),
    'vor 3 Stunden',
  );
  assert.equal(relativeTime(tenMinutesAgo, 'not a language!', NOW), '10 minutes ago');
});

test('refreshWidgets nudges every widget', () => {
  const fresh = createFakeGladys();
  refreshWidgets(fresh);
  assert.deepEqual(fresh.fake.widgetRefreshes, Object.keys(WIDGETS));
});
