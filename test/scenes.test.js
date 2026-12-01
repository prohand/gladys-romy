import { test } from 'node:test';
import assert from 'node:assert/strict';
import { keysOf, manifest, setup } from './support/setup.js';

const declaredOutputs = (key) =>
  keysOf(manifest.scene_actions.find((entry) => entry.key === key).outputs);

// Run a scene action through the fake Gladys and check its outputs are
// declared (the core drops the others).
async function run(gladys, key, fields = {}) {
  const ack = await gladys.fake.sceneAction(key, fields);
  if (ack.success) {
    for (const name of Object.keys(ack.data.outputs ?? {})) {
      assert.ok(declaredOutputs(key).includes(name), `${key}: output ${name} is not declared`);
    }
  }
  return ack;
}

test('start_cleaning starts the robot, with the chosen suction mode first', async (t) => {
  const { gladys, romy, cleanup } = await setup();
  t.after(cleanup);
  assert.deepEqual(
    (await run(gladys, 'start_cleaning', { suction_mode: 'current' })).data.outputs,
    {
      started: true,
    },
  );
  await run(gladys, 'start_cleaning', { suction_mode: 'intensive' });
  assert.deepEqual(romy.commands(), [
    'set/clean_start_or_continue?cleaning_parameter_set=1',
    'set/switch_cleaning_parameter_set?cleaning_parameter_set=3',
    'set/clean_start_or_continue?cleaning_parameter_set=3',
  ]);
});

test('stop_cleaning, return_to_dock and set_suction_mode send their command', async (t) => {
  const { gladys, romy, cleanup } = await setup();
  t.after(cleanup);
  assert.deepEqual((await run(gladys, 'stop_cleaning')).data.outputs, { stopped: true });
  assert.deepEqual((await run(gladys, 'return_to_dock')).data.outputs, { sent: true });
  assert.deepEqual(
    (await run(gladys, 'set_suction_mode', { suction_mode: 'super_silent' })).data.outputs,
    { suction_mode: 'super_silent' },
  );
  assert.deepEqual(romy.commands(), [
    'set/stop',
    'set/go_home',
    'set/switch_cleaning_parameter_set?cleaning_parameter_set=4',
  ]);
  const unknown = await run(gladys, 'set_suction_mode', { suction_mode: 'turbo' });
  assert.equal(unknown.success, false);
});

test('a command the robot does not receive fails the scene action', async (t) => {
  // Throwing fails this action only: the scene logs it and goes on.
  const { gladys, romy, cleanup } = await setup();
  t.after(cleanup);
  romy.online = false;
  assert.equal((await run(gladys, 'return_to_dock')).success, false);
});

test('get_status reads the robot, and reports an unreachable one through its outputs', async (t) => {
  const { gladys, romy, cleanup } = await setup();
  t.after(cleanup);
  assert.deepEqual((await run(gladys, 'get_status')).data.outputs, {
    reachable: true,
    state: 'docked',
    battery: 80,
    charging: true,
    suction_mode: 'normal',
  });
  romy.online = false;
  assert.deepEqual((await run(gladys, 'get_status')).data.outputs, {
    reachable: false,
    state: null,
    battery: null,
    charging: null,
    suction_mode: null,
  });
});

test('the suction options of the manifest are the modes of the code', async () => {
  const { SUCTION_MODES } = await import('../src/romy.js');
  const field = (key) =>
    manifest.scene_actions
      .find((entry) => entry.key === key)
      .fields.find((f) => f.key === 'suction_mode');
  assert.deepEqual(
    field('set_suction_mode').options.map((option) => option.value),
    SUCTION_MODES,
  );
  assert.deepEqual(
    field('start_cleaning').options.map((option) => option.value),
    ['current', ...SUCTION_MODES],
  );
});
