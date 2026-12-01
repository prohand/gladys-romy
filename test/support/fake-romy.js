// A ROMY robot in memory, answering the local HTTP protocol through an
// injected `fetch`: the tests never touch the network.

export const PASSWORD = 'Ab3dE6gH';

export function createFakeRomy({
  port = 8080,
  locked = false,
  uniqueId = 'romy-00112233',
  name = 'ROMY',
  userName = 'Kitchen ROMY',
  model = 'L6 Performance',
  firmware = '1.0.0',
} = {}) {
  const robot = {
    port,
    locked,
    online: true,
    // Reproduce a firmware that locks again (reboot).
    status: { mode: 'ready', battery_level: 80, charging: 'charging' },
    cleaningParameterSet: 1,
    rssi: -52,
    gpio: { dustbin: true, dock: true, water_tank: true, water_tank_empty: false },
    statistics: {
      total_distance_driven: 128 * 1500,
      total_cleaning_time: 64 * 42.5,
      total_area_cleaned: 64 * 830,
      total_number_of_cleaning_runs: 57,
    },
    calls: [],
    // Commands only (set/...), without the unlock one.
    commands() {
      return this.calls.filter((c) => c.startsWith('set/') && !c.startsWith('set/unlock_http'));
    },
  };

  const reply = (status, body = '') => ({
    status,
    text: async () => (typeof body === 'string' ? body : JSON.stringify(body)),
  });

  const routes = {
    'get/robot_id': () => ({ unique_id: uniqueId, name, model, firmware }),
    'get/robot_name': () => ({ name: userName }),
    'get/status': () => robot.status,
    'get/cleaning_parameter_set': () => ({ cleaning_parameter_set: robot.cleaningParameterSet }),
    'get/wifi_status': () => ({ ssid: 'home', rssi: robot.rssi }),
    'get/sensor_values': () => ({
      sensor_data: [
        {
          device_type: 'gpio',
          sensor_data: Object.entries(robot.gpio).map(([device_descriptor, active]) => ({
            device_descriptor,
            payload: { data: { value: active ? 'active' : 'inactive' } },
          })),
        },
        {
          device_type: 'adc',
          sensor_data: [
            { device_descriptor: 'dustbin_sensor', payload: { data: { values: [12] } } },
          ],
        },
      ],
    }),
    'get/statistics': () => robot.statistics,
    'set/clean_start_or_continue': (query) => {
      robot.cleaningParameterSet = Number(query.get('cleaning_parameter_set'));
      robot.status = { ...robot.status, mode: 'cleaning', charging: 'not_charging' };
      return 'ok';
    },
    'set/stop': () => {
      robot.status = { ...robot.status, mode: 'ready' };
      return 'ok';
    },
    'set/go_home': () => {
      robot.status = { ...robot.status, mode: 'go_home' };
      return 'ok';
    },
    'set/switch_cleaning_parameter_set': (query) => {
      robot.cleaningParameterSet = Number(query.get('cleaning_parameter_set'));
      return 'ok';
    },
  };

  robot.fetch = async (url) => {
    const parsed = new URL(url);
    const command = parsed.pathname.slice(1);
    robot.calls.push(`${command}${parsed.search}`);
    if (!robot.online || Number(parsed.port || 80) !== robot.port) {
      throw new TypeError('fetch failed');
    }
    if (command === 'ishttpinterfacelocked') {
      return reply(robot.locked ? 403 : 400);
    }
    if (command === 'set/unlock_http') {
      if (parsed.searchParams.get('pass') !== PASSWORD) {
        return reply(400, 'wrong password');
      }
      robot.locked = false;
      return reply(200, 'ok');
    }
    if (robot.locked) {
      return reply(403);
    }
    const route = routes[command];
    return route ? reply(200, route(parsed.searchParams)) : reply(404);
  };

  return robot;
}
