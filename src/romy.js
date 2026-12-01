// -----------------------------------------------------------------------------
// ROMY local HTTP client.
//
// ROMY robots expose a plain HTTP interface on the home network (the "ROMY
// robot interface protocol", the one the Home Assistant integration uses
// through the `romy` Python library): `GET http://<robot>:<port>/<command>`,
// answering JSON. Facts this client relies on:
//   - the interface listens on 8080, 10009 or 80 depending on the firmware:
//     `ishttpinterfacelocked` answers 400 when the interface is open and 403
//     when it is locked, which tells both the port and the lock state;
//   - a locked interface is opened with `set/unlock_http?pass=<8 characters>`,
//     the password printed as a QR code under the dust bin of the robot;
//   - the robot may lock it again (reboot, firmware update): a 403 on any
//     command triggers one unlock and one retry.
//
// The password travels in a URL query: never log a URL, only command names.
// -----------------------------------------------------------------------------

export const ROMY_PORTS = [8080, 10009, 80];

export const PASSWORD_LENGTH = 8;

const DEFAULT_TIMEOUT_MS = 3000;

// Robot states published on the `state` feature. The numbers are stored in
// the Gladys history and in the users' scenes: never renumber them.
export const ROBOT_STATES = {
  IDLE: 0,
  CLEANING: 1,
  RETURNING: 2,
  DOCKED: 3,
  PAUSED: 4,
  ERROR: 5,
};

// Stable string keys of the states, used by the scene triggers and actions.
export const ROBOT_STATE_KEYS = {
  [ROBOT_STATES.IDLE]: 'idle',
  [ROBOT_STATES.CLEANING]: 'cleaning',
  [ROBOT_STATES.RETURNING]: 'returning',
  [ROBOT_STATES.DOCKED]: 'docked',
  [ROBOT_STATES.PAUSED]: 'paused',
  [ROBOT_STATES.ERROR]: 'error',
};

// Suction modes: the index is the robot's `cleaning_parameter_set`, in the
// order the Home Assistant integration uses (its fan speed list).
export const SUCTION_MODES = [
  'default',
  'normal',
  'silent',
  'intensive',
  'super_silent',
  'high',
  'auto',
];

// `mode` values of `get/status`. Genuine ROMY firmwares report words close to
// the Home Assistant vacuum activities; RobEye-based firmwares report
// `ready` / `cleaning` / `go_home` plus a few fault words.
const MODE_TO_STATE = {
  cleaning: ROBOT_STATES.CLEANING,
  exploring: ROBOT_STATES.CLEANING,
  go_home: ROBOT_STATES.RETURNING,
  returning: ROBOT_STATES.RETURNING,
  docking: ROBOT_STATES.RETURNING,
  target_point: ROBOT_STATES.RETURNING,
  docked: ROBOT_STATES.DOCKED,
  charging: ROBOT_STATES.DOCKED,
  paused: ROBOT_STATES.PAUSED,
  pause: ROBOT_STATES.PAUSED,
  error: ROBOT_STATES.ERROR,
  not_ready: ROBOT_STATES.ERROR,
  recovery: ROBOT_STATES.ERROR,
  lifted: ROBOT_STATES.ERROR,
};

const NOT_CHARGING = new Set([
  '',
  'none',
  'not_charging',
  'discharging',
  'unknown',
  'false',
  'off',
]);

/** Error of the ROMY client; `code` says what went wrong, never a URL. */
export class RomyError extends Error {
  /**
   * @param {'NO_HOST' | 'UNREACHABLE' | 'LOCKED' | 'HTTP' | 'INVALID_RESPONSE'} code
   * @param {string} message
   */
  constructor(code, message) {
    super(message);
    this.name = 'RomyError';
    this.code = code;
  }
}

/**
 * Split what the user typed ("192.168.1.50", "romy.local:8080",
 * "http://192.168.1.50/") into a host and an optional forced port.
 */
export function parseHost(raw) {
  const text = String(raw ?? '')
    .trim()
    .replace(/^https?:\/\//i, '')
    .replace(/\/.*$/, '');
  const match = text.match(/^(.*):(\d{1,5})$/);
  if (match && !match[1].includes(':')) {
    return { host: match[1], port: Number(match[2]) };
  }
  return { host: text, port: undefined };
}

/** Whether the `charging` value of `get/status` means "on the charger". */
export function isCharging(value) {
  if (typeof value === 'boolean') {
    return value;
  }
  if (typeof value === 'string') {
    return !NOT_CHARGING.has(value.trim().toLowerCase());
  }
  return false;
}

/**
 * Robot state (ROBOT_STATES) from the `get/status` answer, refined with the
 * dock contact when the robot reports one.
 */
export function robotStateOf(status, docked) {
  const mode = String(status?.mode ?? '')
    .trim()
    .toLowerCase();
  const state = MODE_TO_STATE[mode];
  if (state !== undefined) {
    return state;
  }
  // `ready`, `idle`, `stop`...: a robot standing still, on its dock or not.
  if (docked === true || isCharging(status?.charging)) {
    return ROBOT_STATES.DOCKED;
  }
  return ROBOT_STATES.IDLE;
}

const round2 = (value) => Math.round(value * 100) / 100;

/** Read the GPIO contacts of `get/sensor_values` (dust bin, dock, tank). */
function parseSensorValues(sensorValues) {
  const contacts = {};
  for (const group of sensorValues?.sensor_data ?? []) {
    if (group?.device_type !== 'gpio') {
      continue;
    }
    for (const sensor of group.sensor_data ?? []) {
      const value = sensor?.payload?.data?.value;
      if (typeof sensor?.device_descriptor === 'string' && value !== undefined) {
        contacts[sensor.device_descriptor] = value === 'active';
      }
    }
  }
  return contacts;
}

/** Turn the raw statistics into hours, square metres and metres. */
function parseStatistics(statistics) {
  if (!statistics) {
    return {};
  }
  const number = (value) => (Number.isFinite(Number(value)) ? Number(value) : undefined);
  const distance = number(statistics.total_distance_driven);
  const time = number(statistics.total_cleaning_time);
  const area = number(statistics.total_area_cleaned);
  // Fixed-point formats of the protocol: distance /128, time and area /64.
  return {
    totalDistance: distance === undefined ? undefined : round2(distance / 128),
    totalCleaningTime: time === undefined ? undefined : round2(time / 64),
    totalArea: area === undefined ? undefined : round2(area / 64),
    totalRuns: number(statistics.total_number_of_cleaning_runs),
  };
}

/**
 * Build the robot snapshot the rest of the integration uses from the raw
 * answers of the robot. Only `status` is mandatory.
 */
export function parseSnapshot({ status, cleaningParameters, wifi, sensorValues, statistics }) {
  if (!status || typeof status !== 'object') {
    throw new RomyError('INVALID_RESPONSE', 'ROMY answered get/status without a status');
  }
  const contacts = parseSensorValues(sensorValues);
  const battery = Number(status.battery_level);
  const suction = Number(cleaningParameters?.cleaning_parameter_set);
  const charging = isCharging(status.charging);
  return {
    mode: String(status.mode ?? ''),
    state: robotStateOf(status, contacts.dock),
    battery: Number.isFinite(battery) ? Math.max(0, Math.min(100, Math.round(battery))) : undefined,
    charging,
    suction: Number.isInteger(suction) && SUCTION_MODES[suction] ? suction : undefined,
    rssi: Number.isFinite(Number(wifi?.rssi)) ? Number(wifi.rssi) : undefined,
    dustbinPresent: contacts.dustbin,
    docked: contacts.dock,
    waterTankPresent: contacts.water_tank,
    waterTankEmpty: contacts.water_tank_empty,
    ...parseStatistics(statistics),
  };
}

/**
 * One ROMY robot, reached over the local network.
 */
export class RomyClient {
  /**
   * @param {object} options
   * @param {string} options.host IP address or host name, optionally `:port`
   * @param {string} [options.password] 8-character local interface password
   * @param {typeof fetch} [options.fetch] injected in the tests
   * @param {number} [options.timeoutMs]
   */
  constructor({ host, password = '', fetch = globalThis.fetch, timeoutMs = DEFAULT_TIMEOUT_MS }) {
    const parsed = parseHost(host);
    this.host = parsed.host;
    this.forcedPort = parsed.port;
    this.port = parsed.port;
    this.password = String(password ?? '').trim();
    this.fetch = fetch;
    this.timeoutMs = timeoutMs;
    this.info = null;
  }

  // One raw GET. Resolves `{ status, body }`, rejects on a network failure.
  async request(command, port = this.port) {
    let response;
    try {
      response = await this.fetch(`http://${this.host}:${port}/${command}`, {
        signal: AbortSignal.timeout(this.timeoutMs),
      });
    } catch (err) {
      // The command name only: an unlock command carries the password.
      const name = command.split('?')[0];
      const reason = err?.name === 'TimeoutError' ? 'timed out' : 'failed';
      throw new RomyError('UNREACHABLE', `ROMY ${this.host}:${port} ${name} ${reason}`);
    }
    return { status: response.status, body: await response.text() };
  }

  // Find the port of the local interface, and whether it is locked.
  async detectPort() {
    const ports = this.forcedPort ? [this.forcedPort] : ROMY_PORTS;
    for (const port of ports) {
      let status;
      try {
        ({ status } = await this.request('ishttpinterfacelocked', port));
      } catch {
        continue;
      }
      if (status === 400 || status === 403) {
        this.port = port;
        return { locked: status === 403 };
      }
    }
    throw new RomyError('UNREACHABLE', `No ROMY answers on ${this.host}`);
  }

  async unlock() {
    if (this.password.length !== PASSWORD_LENGTH) {
      throw new RomyError(
        'LOCKED',
        'The local interface of the robot is locked: enter its 8-character password',
      );
    }
    const { status } = await this.request(
      `set/unlock_http?pass=${encodeURIComponent(this.password)}`,
    );
    if (status !== 200) {
      throw new RomyError('LOCKED', 'The robot refused the password of its local interface');
    }
  }

  /**
   * Run a command and parse its JSON answer. A 403 (interface locked again)
   * triggers one unlock and one retry.
   */
  async query(command, { retryUnlock = true } = {}) {
    if (!this.port) {
      await this.connect();
    }
    const { status, body } = await this.request(command);
    if (status === 403 && retryUnlock) {
      await this.unlock();
      return this.query(command, { retryUnlock: false });
    }
    if (status !== 200) {
      throw new RomyError('HTTP', `ROMY answered ${status} to ${command.split('?')[0]}`);
    }
    if (body.trim() === '') {
      return {};
    }
    try {
      return JSON.parse(body);
    } catch {
      // Commands like `set/stop` may answer plain text.
      return { text: body };
    }
  }

  /**
   * Reach the robot: find its port, unlock it when needed and read its
   * identity. Resolves `{ uniqueId, name, userName, model, firmware, port }`.
   */
  async connect() {
    if (!this.host) {
      throw new RomyError('NO_HOST', 'No robot address configured');
    }
    const { locked } = await this.detectPort();
    if (locked) {
      await this.unlock();
    }
    const id = await this.query('get/robot_id');
    if (!id?.unique_id) {
      throw new RomyError('INVALID_RESPONSE', 'ROMY answered get/robot_id without a unique_id');
    }
    let userName = '';
    try {
      userName = (await this.query('get/robot_name'))?.name ?? '';
    } catch {
      // The name given in the app is a nicety: the robot works without it.
    }
    this.info = {
      uniqueId: String(id.unique_id),
      name: String(id.name ?? 'ROMY'),
      userName: String(userName).trim(),
      model: String(id.model ?? ''),
      firmware: String(id.firmware ?? ''),
      port: this.port,
    };
    return this.info;
  }

  // A secondary reading: its failure leaves the field empty, never the poll.
  async optional(command) {
    try {
      return await this.query(command);
    } catch (err) {
      if (err instanceof RomyError && err.code === 'UNREACHABLE') {
        throw err;
      }
      return undefined;
    }
  }

  /**
   * Read everything the integration shows. `withStatistics: false` skips the
   * lifetime counters, which only move at the end of a run.
   */
  async getSnapshot({ withStatistics = true } = {}) {
    const status = await this.query('get/status');
    const cleaningParameters = await this.optional('get/cleaning_parameter_set');
    const wifi = await this.optional('get/wifi_status');
    const sensorValues = await this.optional('get/sensor_values');
    const statistics = withStatistics ? await this.optional('get/statistics') : undefined;
    return parseSnapshot({ status, cleaningParameters, wifi, sensorValues, statistics });
  }

  /** Start a cleaning run, or continue the paused one. */
  async start(suction) {
    const set = validSuction(suction) ?? 0;
    await this.query(`set/clean_start_or_continue?cleaning_parameter_set=${set}`);
  }

  async stop() {
    await this.query('set/stop');
  }

  async returnToDock() {
    await this.query('set/go_home');
  }

  async setSuction(suction) {
    const set = validSuction(suction);
    if (set === undefined) {
      throw new RomyError('INVALID_RESPONSE', `Unknown suction mode ${suction}`);
    }
    await this.query(`set/switch_cleaning_parameter_set?cleaning_parameter_set=${set}`);
  }
}

function validSuction(suction) {
  const value = Number(suction);
  return Number.isInteger(value) && value >= 0 && value < SUCTION_MODES.length ? value : undefined;
}
