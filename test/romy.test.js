import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  ROBOT_STATES,
  RomyClient,
  RomyError,
  isCharging,
  parseHost,
  parseSnapshot,
  robotStateOf,
} from '../src/romy.js';
import { PASSWORD, createFakeRomy } from './support/fake-romy.js';

const clientFor = (robot, options = {}) =>
  new RomyClient({ host: '192.168.1.50', fetch: robot.fetch, ...options });

test('parseHost accepts an IP, a host name, a port and a pasted URL', () => {
  assert.deepEqual(parseHost('192.168.1.50'), { host: '192.168.1.50', port: undefined });
  assert.deepEqual(parseHost(' romy.local:10009 '), { host: 'romy.local', port: 10009 });
  assert.deepEqual(parseHost('http://192.168.1.50:8080/'), { host: '192.168.1.50', port: 8080 });
  assert.deepEqual(parseHost(undefined), { host: '', port: undefined });
});

test('the client finds the port of the local interface and reads the identity', async () => {
  const robot = createFakeRomy({ port: 10009 });
  const info = await clientFor(robot).connect();
  assert.deepEqual(info, {
    uniqueId: 'romy-00112233',
    name: 'ROMY',
    userName: 'Kitchen ROMY',
    model: 'L6 Performance',
    firmware: '1.0.0',
    port: 10009,
  });
});

test('a forced port is the only one tried', async () => {
  const robot = createFakeRomy({ port: 80 });
  await assert.rejects(clientFor(robot, { host: '192.168.1.50:8080' }).connect(), {
    code: 'UNREACHABLE',
  });
  assert.ok(robot.calls.every((call) => call === 'ishttpinterfacelocked'));
});

test('a locked interface is unlocked with the password', async () => {
  const robot = createFakeRomy({ locked: true });
  const info = await clientFor(robot, { password: PASSWORD }).connect();
  assert.equal(info.uniqueId, 'romy-00112233');
  assert.equal(robot.locked, false);
});

test('a locked interface without the right password is reported as LOCKED', async () => {
  await assert.rejects(clientFor(createFakeRomy({ locked: true })).connect(), { code: 'LOCKED' });
  await assert.rejects(
    clientFor(createFakeRomy({ locked: true }), { password: 'wrongpwd' }).connect(),
    (err) => {
      assert.equal(err.code, 'LOCKED');
      assert.ok(!err.message.includes('wrongpwd'), 'the password never reaches a message');
      return true;
    },
  );
});

test('a robot that locks again is unlocked once and the command retried', async () => {
  const robot = createFakeRomy();
  const client = clientFor(robot, { password: PASSWORD });
  await client.connect();
  robot.locked = true;
  await client.stop();
  // Refused (403), unlocked, then accepted.
  assert.deepEqual(robot.commands(), ['set/stop', 'set/stop']);
  assert.ok(robot.calls.some((call) => call.startsWith('set/unlock_http')));
  assert.equal(robot.locked, false);
});

test('a network failure names the command, never the password', async () => {
  const robot = createFakeRomy({ locked: true });
  const client = clientFor(robot, { password: PASSWORD });
  robot.fetch = async () => {
    throw new TypeError('fetch failed');
  };
  client.fetch = robot.fetch;
  client.port = 8080;
  await assert.rejects(client.unlock(), (err) => {
    assert.ok(err instanceof RomyError);
    assert.equal(err.code, 'UNREACHABLE');
    assert.match(err.message, /set\/unlock_http/);
    assert.ok(!err.message.includes(PASSWORD));
    return true;
  });
});

test('an empty address is refused before any request', async () => {
  const robot = createFakeRomy();
  await assert.rejects(new RomyClient({ host: '', fetch: robot.fetch }).connect(), {
    code: 'NO_HOST',
  });
  assert.equal(robot.calls.length, 0);
});

test('the snapshot gathers status, suction, contacts and statistics', async () => {
  const robot = createFakeRomy();
  const snapshot = await clientFor(robot).getSnapshot();
  assert.deepEqual(snapshot, {
    mode: 'ready',
    state: ROBOT_STATES.DOCKED,
    battery: 80,
    charging: true,
    suction: 1,
    rssi: -52,
    dustbinPresent: true,
    docked: true,
    waterTankPresent: true,
    waterTankEmpty: false,
    totalDistance: 1500,
    totalCleaningTime: 42.5,
    totalArea: 830,
    totalRuns: 57,
  });
});

test('the statistics can be skipped', async () => {
  const robot = createFakeRomy();
  const snapshot = await clientFor(robot).getSnapshot({ withStatistics: false });
  assert.equal(snapshot.totalRuns, undefined);
  assert.ok(!robot.calls.includes('get/statistics'));
});

test('a secondary reading that fails leaves its fields empty', async () => {
  const robot = createFakeRomy();
  const fetch = robot.fetch;
  robot.fetch = async (url) =>
    url.includes('get/sensor_values') ? { status: 500, text: async () => '' } : fetch(url);
  const snapshot = await clientFor(robot).getSnapshot();
  assert.equal(snapshot.battery, 80);
  assert.equal(snapshot.dustbinPresent, undefined);
});

test('the commands send the requests of the protocol', async () => {
  const robot = createFakeRomy();
  const client = clientFor(robot);
  await client.start(5);
  await client.stop();
  await client.returnToDock();
  await client.setSuction(2);
  assert.deepEqual(robot.commands(), [
    'set/clean_start_or_continue?cleaning_parameter_set=5',
    'set/stop',
    'set/go_home',
    'set/switch_cleaning_parameter_set?cleaning_parameter_set=2',
  ]);
  await assert.rejects(client.setSuction(9), /Unknown suction mode/);
});

test('robot modes map to the published states', () => {
  const cases = [
    [{ mode: 'cleaning' }, ROBOT_STATES.CLEANING],
    [{ mode: 'go_home' }, ROBOT_STATES.RETURNING],
    [{ mode: 'returning' }, ROBOT_STATES.RETURNING],
    [{ mode: 'docked' }, ROBOT_STATES.DOCKED],
    [{ mode: 'paused' }, ROBOT_STATES.PAUSED],
    [{ mode: 'lifted' }, ROBOT_STATES.ERROR],
    [{ mode: 'error' }, ROBOT_STATES.ERROR],
    [{ mode: 'ready', charging: 'charging' }, ROBOT_STATES.DOCKED],
    [{ mode: 'ready', charging: 'not_charging' }, ROBOT_STATES.IDLE],
    [{ mode: 'idle' }, ROBOT_STATES.IDLE],
    [{ mode: 'something_new' }, ROBOT_STATES.IDLE],
  ];
  for (const [status, expected] of cases) {
    assert.equal(robotStateOf(status), expected, JSON.stringify(status));
  }
  assert.equal(robotStateOf({ mode: 'ready' }, true), ROBOT_STATES.DOCKED, 'dock contact');
});

test('isCharging reads the charging field of every firmware', () => {
  assert.equal(isCharging('charging'), true);
  assert.equal(isCharging(true), true);
  assert.equal(isCharging('not_charging'), false);
  assert.equal(isCharging(undefined), false);
});

test('a status without content is refused', () => {
  assert.throws(() => parseSnapshot({ status: null }), { code: 'INVALID_RESPONSE' });
});
