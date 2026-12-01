import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEVICE_FEATURE_CATEGORIES, DEVICE_FEATURE_TYPES } from '@gladysassistant/integration-sdk';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import {
  FEATURE,
  RUN,
  buildDiscoveredDevices,
  commandFor,
  featureKeyOf,
  robotDeviceExternalId,
  vacuumStates,
} from '../src/devices/index.js';
import { ROBOT_STATES, SUCTION_MODES } from '../src/romy.js';

const gladys = createFakeGladys();
const info = {
  uniqueId: 'romy-00112233',
  name: 'ROMY',
  userName: '',
  model: 'C5',
  firmware: '2.1.0',
};

test('no robot answered yet: nothing to publish', () => {
  assert.deepEqual(buildDiscoveredDevices(gladys, null), []);
  assert.equal(robotDeviceExternalId(gladys, null), null);
});

test('Gladys accepts the discovery payload', async () => {
  // The SDK fake checks the payload like the host API: external_id prefix,
  // known category/type/unit, the NOT NULL feature columns...
  const fresh = createFakeGladys();
  await fresh.publishDiscoveredDevices(buildDiscoveredDevices(fresh, info));
  assert.equal(fresh.fake.discoveredDevices.length, 1);
});

test('the device is keyed on the unique id of the robot, never on its address', () => {
  const [device] = buildDiscoveredDevices(gladys, info);
  assert.equal(device.external_id, 'ext:test-integration:vacuum:romy-00112233');
  assert.equal(device.name, 'ROMY C5', 'product and model without a name given in the app');
  assert.deepEqual(
    buildDiscoveredDevices(gladys, { ...info, userName: 'Upstairs' })[0].name,
    'Upstairs',
  );
});

test('every feature carries the columns Gladys needs to create it', () => {
  // Gladys stores these columns NOT NULL: a missing one fails when the user
  // clicks "Add" (HTTP 422 "t_device_feature.min cannot be null").
  for (const feature of buildDiscoveredDevices(gladys, info)[0].features) {
    const where = feature.name ?? feature.external_id;
    assert.ok(typeof feature.name === 'string' && feature.name.length > 0, `${where}: name`);
    assert.ok(Number.isFinite(feature.min), `${where}: min must be a finite number`);
    assert.ok(Number.isFinite(feature.max), `${where}: max must be a finite number`);
    assert.ok(feature.min <= feature.max, `${where}: min must not exceed max`);
    assert.equal(typeof feature.read_only, 'boolean', `${where}: read_only`);
    assert.equal(typeof feature.has_feedback, 'boolean', `${where}: has_feedback`);
    for (const option of feature.supported_options ?? []) {
      assert.ok(Number.isInteger(option.value), `${where}: integer option values`);
      assert.ok(option.value >= feature.min && option.value <= feature.max, `${where}: in range`);
      assert.equal(typeof option.label, 'string');
    }
  }
});

test('the feature keys are the ones users stored', () => {
  // Renaming one orphans the history, scenes and dashboards of every user.
  const [device] = buildDiscoveredDevices(gladys, info);
  assert.deepEqual(
    device.features.map((feature) => feature.external_id.slice(device.external_id.length + 1)),
    [
      'state',
      'run',
      'suction',
      'dock',
      'battery',
      'charging',
      'total-cleaning-time',
      'total-area',
      'total-distance',
      'total-runs',
    ],
  );
});

test('the commands are vacuum features, the battery a battery feature', () => {
  const [device] = buildDiscoveredDevices(gladys, info);
  const byKey = (key) => device.features.find((f) => f.external_id.endsWith(`:${key}`));
  const vacuum = DEVICE_FEATURE_CATEGORIES.VACUUM_CLEANER;
  assert.equal(byKey(FEATURE.RUN).category, vacuum);
  assert.equal(byKey(FEATURE.RUN).type, DEVICE_FEATURE_TYPES.VACUUM_CLEANER.RUN_MODE);
  assert.equal(byKey(FEATURE.SUCTION).type, DEVICE_FEATURE_TYPES.VACUUM_CLEANER.CLEAN_MODE);
  assert.equal(byKey(FEATURE.SUCTION).supported_options.length, SUCTION_MODES.length);
  assert.equal(byKey(FEATURE.DOCK).type, DEVICE_FEATURE_TYPES.VACUUM_CLEANER.DOCK);
  assert.equal(byKey(FEATURE.STATE).read_only, true);
  assert.equal(byKey(FEATURE.BATTERY).category, DEVICE_FEATURE_CATEGORIES.BATTERY);
  assert.equal(device.should_poll, false, 'the integration reads the robot on its own timer');
});

test('vacuumStates publishes what the robot reported, and nothing else', () => {
  const states = vacuumStates(gladys, info, {
    state: ROBOT_STATES.RETURNING,
    battery: 42,
    charging: false,
    suction: 3,
  });
  const byKey = Object.fromEntries(
    states.map((s) => [s.device_feature_external_id.split(':').at(-1), s.state]),
  );
  assert.deepEqual(byKey, {
    state: 2,
    run: RUN.STOP,
    suction: 3,
    dock: 1,
    battery: 42,
    charging: 0,
  });
});

test('commandFor turns a Gladys value into a robot command', () => {
  assert.deepEqual(commandFor(FEATURE.RUN, RUN.CLEAN), { command: 'start' });
  assert.deepEqual(commandFor(FEATURE.RUN, RUN.STOP), { command: 'stop' });
  assert.deepEqual(commandFor(FEATURE.DOCK, 1), { command: 'dock' });
  assert.equal(commandFor(FEATURE.DOCK, 0), null);
  assert.deepEqual(commandFor(FEATURE.SUCTION, '6'), { command: 'suction', value: 6 });
  assert.throws(() => commandFor(FEATURE.SUCTION, 7), /Unknown suction mode/);
  assert.throws(() => commandFor(FEATURE.BATTERY, 1), /read-only/);
});

test('featureKeyOf routes a feature external_id back to its key', () => {
  const deviceId = robotDeviceExternalId(gladys, info);
  assert.equal(featureKeyOf(gladys, info, `${deviceId}:suction`), 'suction');
  assert.equal(featureKeyOf(gladys, info, 'ext:test-integration:vacuum:other:run'), null);
  assert.equal(featureKeyOf(gladys, null, `${deviceId}:run`), null);
});
