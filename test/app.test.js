import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ROBOT_STATES } from '../src/romy.js';
import { FEATURE, RUN } from '../src/devices/index.js';
import { ALERTS, SCENE_TRIGGERS } from '../src/robot.js';
import { PASSWORD } from './support/fake-romy.js';
import { keysOf, manifest, setup } from './support/setup.js';

// Every event the integration fired only carries keys its trigger declares
// (the core drops the others) and only primitives.
function assertEventsDeclared(gladys) {
  for (const { key, data } of gladys.fake.sceneEvents) {
    const trigger = manifest.scene_triggers.find((entry) => entry.key === key);
    assert.ok(trigger, `trigger ${key} is not declared`);
    const declared = [...keysOf(trigger.fields), ...keysOf(trigger.variables)];
    for (const [name, value] of Object.entries(data)) {
      assert.ok(declared.includes(name), `${key}: data.${name} is not declared`);
      assert.ok(
        value === null || typeof value !== 'object',
        `${key}: data.${name} not a primitive`,
      );
    }
    for (const field of trigger.fields ?? []) {
      if (field.options && data[field.key] !== undefined) {
        assert.ok(
          field.options.some((option) => option.value === data[field.key]),
          `${key}: ${field.key} "${data[field.key]}" is not one of the filter options`,
        );
      }
    }
  }
}

const eventsOf = (gladys, key) =>
  gladys.fake.sceneEvents.filter((event) => event.key === key).map((event) => event.data);

test('on connection the robot is published, reported connected and its states sent', async (t) => {
  const { gladys, device, cleanup } = await setup();
  t.after(cleanup);
  assert.equal(gladys.fake.discoveredDevices.length, 1);
  assert.equal(device().name, 'Kitchen ROMY');
  assert.equal(device().external_id, 'ext:test-integration:vacuum:romy-00112233');
  assert.deepEqual(gladys.fake.connectionStatus, { connected: true });
  const id = device().external_id;
  assert.equal(gladys.fake.lastState(`${id}:${FEATURE.BATTERY}`), 80);
  assert.equal(gladys.fake.lastState(`${id}:${FEATURE.STATE}`), ROBOT_STATES.DOCKED);
  assert.equal(gladys.fake.lastState(`${id}:${FEATURE.RUN}`), RUN.STOP);
  assert.equal(gladys.fake.lastState(`${id}:${FEATURE.SUCTION}`), 1);
  assert.equal(gladys.fake.lastState(`${id}:${FEATURE.TOTAL_RUNS}`), 57);
  assert.equal(gladys.fake.sceneEvents.length, 0, 'the first read fires nothing');
});

test('without an address the integration says what to do', async (t) => {
  const { gladys, cleanup } = await setup({ config: { host: '' } });
  t.after(cleanup);
  assert.equal(gladys.fake.discoveredDevices.length, 0);
  assert.equal(gladys.fake.connectionStatus.connected, false);
  assert.match(gladys.fake.connectionStatus.message.en, /IP address/);
  for (const lang of ['fr', 'de', 'es']) {
    assert.ok(gladys.fake.connectionStatus.message[lang], `message.${lang}`);
  }
});

test('a locked robot asks for its password, then connects once it is given', async (t) => {
  const { gladys, cleanup } = await setup({ robot: { locked: true } });
  t.after(cleanup);
  assert.equal(gladys.fake.connectionStatus.connected, false);
  assert.match(gladys.fake.connectionStatus.message.en, /8-character password/);

  await gladys.fake.configUpdated({ host: '192.168.1.50', password: PASSWORD });
  assert.deepEqual(gladys.fake.connectionStatus, { connected: true });
  assert.equal(gladys.fake.discoveredDevices.length, 1);
});

test('the user starts, stops, docks the robot and changes its suction from Gladys', async (t) => {
  const { gladys, romy, device, feature, cleanup } = await setup();
  t.after(cleanup);
  const ack = (key, value) => gladys.fake.setValue(device(), feature(key), value);

  assert.deepEqual(await ack(FEATURE.RUN, RUN.CLEAN), { success: true });
  assert.deepEqual(await ack(FEATURE.RUN, RUN.STOP), { success: true });
  assert.deepEqual(await ack(FEATURE.DOCK, 1), { success: true });
  assert.deepEqual(await ack(FEATURE.DOCK, 0), { success: true }, 'nothing to do');
  assert.deepEqual(await ack(FEATURE.SUCTION, 5), { success: true });
  assert.deepEqual(romy.commands(), [
    'set/clean_start_or_continue?cleaning_parameter_set=1',
    'set/stop',
    'set/go_home',
    'set/switch_cleaning_parameter_set?cleaning_parameter_set=5',
  ]);
  assert.equal(gladys.fake.lastState(feature(FEATURE.SUCTION).external_id), 5, 'reflected at once');

  const readOnly = await ack(FEATURE.BATTERY, 10);
  assert.equal(readOnly.success, false);
  const unknown = await gladys.fake.setValue(
    device(),
    { ...feature(FEATURE.RUN), external_id: 'ext:test-integration:vacuum:other:run' },
    1,
  );
  assert.equal(unknown.success, false);
});

test('a failed command is reported to Gladys', async (t) => {
  const { gladys, romy, device, feature, cleanup } = await setup();
  t.after(cleanup);
  romy.online = false;
  const ack = await gladys.fake.setValue(device(), feature(FEATURE.RUN), RUN.CLEAN);
  assert.equal(ack.success, false);
});

test('state changes fire state_changed, and the end of a run cleaning_finished', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-12-01T10:00:00Z') });
  const { gladys, romy, robot, cleanup } = await setup();
  t.after(cleanup);

  romy.status = { mode: 'cleaning', battery_level: 78, charging: 'not_charging' };
  romy.gpio.dock = false;
  await robot.refresh();
  assert.deepEqual(eventsOf(gladys, SCENE_TRIGGERS.STATE_CHANGED), [
    { state: 'cleaning', previous_state: 'docked', battery: 78 },
  ]);
  assert.equal(
    gladys.fake.lastState(`${robot.gladys.fake.discoveredDevices[0].external_id}:run`),
    1,
  );

  await robot.refresh();
  assert.equal(eventsOf(gladys, SCENE_TRIGGERS.STATE_CHANGED).length, 1, 'no change, no event');

  t.mock.timers.tick(42 * 60 * 1000);
  romy.status = { mode: 'go_home', battery_level: 40, charging: 'not_charging' };
  await robot.refresh();
  assert.deepEqual(eventsOf(gladys, SCENE_TRIGGERS.CLEANING_FINISHED), [
    { duration_minutes: 42, battery: 40 },
  ]);
  assert.deepEqual(eventsOf(gladys, SCENE_TRIGGERS.STATE_CHANGED).at(-1), {
    state: 'returning',
    previous_state: 'cleaning',
    battery: 40,
  });
  assertEventsDeclared(gladys);
});

test('a run already going when the integration starts finishes without a duration', async (t) => {
  const { gladys, romy, robot, cleanup } = await setup({ connect: false });
  t.after(cleanup);
  romy.status = { mode: 'cleaning', battery_level: 60, charging: 'not_charging' };
  romy.gpio.dock = false;
  await gladys.connect();
  romy.status = { mode: 'ready', battery_level: 55, charging: 'not_charging' };
  await robot.refresh();
  assert.deepEqual(eventsOf(gladys, SCENE_TRIGGERS.CLEANING_FINISHED), [
    { duration_minutes: null, battery: 55 },
  ]);
});

test('battery_low fires once when the battery crosses the threshold', async (t) => {
  const { gladys, romy, robot, cleanup } = await setup({ config: { battery_low_threshold: 20 } });
  t.after(cleanup);
  for (const level of [25, 19, 15, 30, 18]) {
    romy.status = { ...romy.status, battery_level: level };
    await robot.refresh();
  }
  assert.deepEqual(eventsOf(gladys, SCENE_TRIGGERS.BATTERY_LOW), [
    { battery: 19 },
    { battery: 18 },
  ]);
  assertEventsDeclared(gladys);
});

test('robot_alert fires on a fault, a removed dust bin and an empty water tank', async (t) => {
  const { gladys, romy, robot, cleanup } = await setup();
  t.after(cleanup);
  romy.gpio.dustbin = false;
  await robot.refresh();
  romy.gpio.water_tank_empty = true;
  await robot.refresh();
  romy.status = { ...romy.status, mode: 'lifted', charging: 'not_charging' };
  romy.gpio.dock = false;
  await robot.refresh();
  await robot.refresh();
  assert.deepEqual(
    eventsOf(gladys, SCENE_TRIGGERS.ALERT).map((data) => data.alert),
    [ALERTS.DUSTBIN_MISSING, ALERTS.WATER_TANK_EMPTY, ALERTS.ERROR],
  );
  assert.equal(eventsOf(gladys, SCENE_TRIGGERS.ALERT).at(-1).mode, 'lifted');
  assertEventsDeclared(gladys);
});

test('a robot that stops answering fires robot_unreachable once, and recovers', async (t) => {
  const { gladys, romy, robot, cleanup } = await setup();
  t.after(cleanup);
  romy.online = false;
  await robot.refresh();
  await robot.refresh();
  assert.deepEqual(eventsOf(gladys, SCENE_TRIGGERS.UNREACHABLE), [{ reason: 'UNREACHABLE' }]);
  assert.equal(gladys.fake.connectionStatus.connected, false);
  assert.equal(
    gladys.fake.connectionStatuses.filter((status) => !status.connected).length,
    1,
    'the status is reported on a change only',
  );

  romy.online = true;
  await robot.refresh();
  assert.deepEqual(gladys.fake.connectionStatus, { connected: true });
  assert.equal(eventsOf(gladys, SCENE_TRIGGERS.STATE_CHANGED).length, 0, 'same state as before');
  assertEventsDeclared(gladys);
});

test('the robot is read again at the configured pace', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { romy, cleanup } = await setup({ config: { poll_frequency: 30 } });
  t.after(cleanup);
  const reads = () => romy.calls.filter((call) => call === 'get/status').length;
  assert.equal(reads(), 1);
  t.mock.timers.tick(29_000);
  assert.equal(reads(), 1);
  t.mock.timers.tick(1_000);
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(reads(), 2);
});

test('a scan reads the robot and publishes it', async (t) => {
  const { gladys, romy, robot, cleanup } = await setup({ robot: { port: 80 } });
  t.after(cleanup);
  romy.online = false;
  robot.info = null;
  await gladys.fake.scanRequest();
  assert.equal(gladys.fake.discoveredDevices.length, 0, 'nothing answered');
  romy.online = true;
  await gladys.fake.scanRequest();
  assert.equal(gladys.fake.discoveredDevices.length, 1);
});

test('the test_connection action says which robot answered', async (t) => {
  const { gladys, romy, cleanup } = await setup();
  t.after(cleanup);
  const ack = await gladys.fake.action('test_connection', {});
  assert.equal(ack.success, true);
  assert.match(ack.data.message.en, /Kitchen ROMY \(1\.0\.0\) answered: Docked, battery 80 %/);
  for (const lang of ['fr', 'de', 'es']) {
    assert.ok(ack.data.message[lang], `message.${lang}`);
  }
  romy.online = false;
  const failed = await gladys.fake.action('test_connection', {});
  assert.equal(failed.success, false);
  assert.match(failed.error, /does not answer/);
});
