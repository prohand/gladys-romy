import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateWidgetContent } from '@gladysassistant/integration-sdk';
import { ROMY_STATUS_WIDGET, WIDGETS, refreshWidgets } from '../src/widgets.js';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { setup } from './support/setup.js';

const contentOf = async (gladys, language = 'en') => {
  const ack = await gladys.fake.widgetGet(ROMY_STATUS_WIDGET, { settings: {}, language });
  assert.equal(ack.success, true);
  return ack.data.content;
};

test('the content is rendered exactly as sent, with the battery as a live tile', async (t) => {
  const { gladys, device, cleanup } = await setup();
  t.after(cleanup);
  const content = await contentOf(gladys);
  // [] = nothing the core would drop, truncate or trim to the content budget.
  assert.deepEqual(validateWidgetContent(content), []);
  const featureIds = device().features.map((feature) => feature.external_id);
  const tiles = content.components.filter((c) => c.device_feature);
  assert.equal(tiles.length, 1);
  assert.ok(featureIds.includes(tiles[0].device_feature), 'a feature the integration publishes');
  const status = content.components.find((c) => c.type === 'status');
  assert.deepEqual(
    status.items.map((item) => item.label.en),
    ['State', 'Suction mode', 'Charging', 'Dust bin', 'Water tank', 'Connection'],
  );
  assert.equal(status.items[0].value.fr, 'Sur sa base');
});

test('the unreachable and unconfigured contents are valid too', async (t) => {
  const { gladys, romy, robot, cleanup } = await setup();
  t.after(cleanup);
  romy.online = false;
  await robot.refresh();
  const content = await contentOf(gladys);
  assert.deepEqual(validateWidgetContent(content), []);
  const status = content.components.find((c) => c.type === 'status');
  assert.deepEqual(
    status.items.map((item) => [item.label.en, item.color]),
    [['Connection', 'danger']],
  );

  const empty = await setup({ config: { host: '' } });
  t.after(empty.cleanup);
  const notConfigured = await contentOf(empty.gladys);
  assert.deepEqual(validateWidgetContent(notConfigured), []);
  assert.equal(notConfigured.components[0].type, 'text');
});

test('the buttons start, stop and dock the robot, with a toast in every language', async (t) => {
  const { gladys, romy, cleanup } = await setup();
  t.after(cleanup);
  const buttons = (await contentOf(gladys)).components.filter((c) => c.type === 'button');
  assert.deepEqual(
    buttons.map((b) => b.action.key),
    ['start', 'stop', 'dock', 'suction'],
  );
  for (const key of ['start', 'stop', 'dock']) {
    const ack = await gladys.fake.widgetAction(ROMY_STATUS_WIDGET, key, {});
    assert.equal(ack.success, true);
    for (const lang of ['en', 'fr', 'de', 'es']) {
      assert.ok(ack.data.message[lang]?.length <= 200, `${key}: toast.${lang}`);
    }
  }
  assert.deepEqual(romy.commands(), [
    'set/clean_start_or_continue?cleaning_parameter_set=1',
    'set/stop',
    'set/go_home',
  ]);
});

test('the suction button opens a form pre-filled with the current mode', async (t) => {
  const { gladys, romy, cleanup } = await setup();
  t.after(cleanup);
  const suction = (await contentOf(gladys)).components.find(
    (c) => c.type === 'button' && c.action.key === 'suction',
  );
  assert.equal(suction.action.fields[0].default, 'normal');
  const ack = await gladys.fake.widgetAction(
    ROMY_STATUS_WIDGET,
    'suction',
    {},
    {
      values: { suction_mode: 'high' },
    },
  );
  assert.equal(ack.data.message.en, 'Suction mode: High');
  assert.deepEqual(romy.commands(), ['set/switch_cleaning_parameter_set?cleaning_parameter_set=5']);

  // An older core relays the tap without the form.
  const withoutForm = await gladys.fake.widgetAction(ROMY_STATUS_WIDGET, 'suction', {});
  assert.equal(withoutForm.success, false);
});

test('an unknown widget action fails, so the user sees the error', async (t) => {
  const { gladys, cleanup } = await setup();
  t.after(cleanup);
  const ack = await gladys.fake.widgetAction(ROMY_STATUS_WIDGET, 'unknown', {});
  assert.equal(ack.success, false);
  assert.match(ack.error, /Unknown widget action/);
});

test('a visible change of the robot nudges the widget', async (t) => {
  const { gladys, romy, robot, cleanup } = await setup();
  t.after(cleanup);
  const before = gladys.fake.widgetRefreshes.length;
  await robot.refresh();
  assert.equal(gladys.fake.widgetRefreshes.length, before, 'nothing changed');
  romy.status = { ...romy.status, battery_level: 79 };
  await robot.refresh();
  assert.equal(gladys.fake.widgetRefreshes.length, before + 1);
});

test('refreshWidgets nudges every widget', () => {
  const fresh = createFakeGladys();
  refreshWidgets(fresh);
  assert.deepEqual(fresh.fake.widgetRefreshes, Object.keys(WIDGETS));
});
