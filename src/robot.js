// -----------------------------------------------------------------------------
// The ROMY robot, as the integration sees it.
//
// One controller per configured robot. It owns the local HTTP client, reads
// the robot on its own timer (not Gladys' onPoll: the scene triggers must
// fire even before the user adds the device), publishes the changed states,
// fires the scene triggers on the transitions it observes, and runs the
// commands coming from Gladys (device features, scene actions, widget).
// -----------------------------------------------------------------------------

import { createLogger } from '@gladysassistant/integration-sdk';
import { ROBOT_STATES, ROBOT_STATE_KEYS, RomyClient, RomyError } from './romy.js';
import { buildDiscoveredDevices, vacuumStates } from './devices/index.js';

const logger = createLogger({ name: 'romy' });

// Scene trigger keys, as declared in the manifest `scene_triggers`: forever.
export const SCENE_TRIGGERS = {
  STATE_CHANGED: 'state_changed',
  CLEANING_FINISHED: 'cleaning_finished',
  BATTERY_LOW: 'battery_low',
  ALERT: 'robot_alert',
  UNREACHABLE: 'robot_unreachable',
};

// Values of the `alert` filter of the `robot_alert` trigger.
export const ALERTS = {
  ERROR: 'error',
  DUSTBIN_MISSING: 'dustbin_missing',
  WATER_TANK_EMPTY: 'water_tank_empty',
};

// The lifetime counters only move during a run: read them every 10 minutes,
// and on every read while the robot works or just stopped.
const STATISTICS_INTERVAL_MS = 10 * 60 * 1000;

// A command changes the robot state within a few seconds: read it back soon
// instead of waiting for the next regular read.
export const COMMAND_REFRESH_DELAY_MS = 3000;

const STATES_HEARTBEAT_MS = 30 * 60 * 1000;

// Connection status shown in the Configuration screen, per error code.
const CONNECTION_MESSAGES = {
  NO_HOST: {
    en: 'Enter the IP address of your ROMY in the configuration.',
    fr: 'Saisissez l’adresse IP de votre ROMY dans la configuration.',
    de: 'Geben Sie die IP-Adresse Ihres ROMY in der Konfiguration ein.',
    es: 'Introduzca la dirección IP de su ROMY en la configuración.',
  },
  LOCKED: {
    en: 'The local interface of the robot is locked: check its 8-character password.',
    fr: 'L’interface locale du robot est verrouillée : vérifiez son mot de passe de 8 caractères.',
    de: 'Die lokale Schnittstelle des Roboters ist gesperrt: Prüfen Sie das 8-stellige Passwort.',
    es: 'La interfaz local del robot está bloqueada: compruebe su contraseña de 8 caracteres.',
  },
  UNREACHABLE: {
    en: 'The robot does not answer on the local network: check its IP address and that it is on.',
    fr: 'Le robot ne répond pas sur le réseau local : vérifiez son adresse IP et qu’il est allumé.',
    de: 'Der Roboter antwortet nicht im lokalen Netz: Prüfen Sie seine IP-Adresse und ob er an ist.',
    es: 'El robot no responde en la red local: compruebe su dirección IP y que esté encendido.',
  },
};

/** Connection status message for an error of the client. */
export function connectionMessage(err) {
  return CONNECTION_MESSAGES[err?.code] ?? CONNECTION_MESSAGES.UNREACHABLE;
}

const STOPPED_AFTER_RUN = new Set([ROBOT_STATES.RETURNING, ROBOT_STATES.DOCKED, ROBOT_STATES.IDLE]);

export class RomyRobot {
  /**
   * @param {object} gladys the SDK client
   * @param {object} [options]
   * @param {(config: object) => RomyClient} [options.createClient] injected in the tests
   * @param {() => void} [options.onChange] called when what the widget shows changed
   */
  constructor(gladys, { createClient, onChange } = {}) {
    this.gladys = gladys;
    this.createClient =
      createClient ??
      ((config) => new RomyClient({ host: config.host, password: config.password }));
    this.onChange = onChange ?? (() => {});
    this.config = null;
    this.client = null;
    this.info = null;
    this.snapshot = null;
    this.reachable = null;
    this.lastError = null;
    this.cleaningSince = null;
    this.statisticsReadAt = 0;
    this.timer = null;
    this.refreshing = null;
  }

  /**
   * Apply a (new) configuration: a changed address or password starts from
   * a new client; the robot is read at once, then on the configured pace.
   */
  async configure(config) {
    const previous = this.config;
    this.config = config;
    if (!previous || previous.host !== config.host || previous.password !== config.password) {
      this.client = config.host ? this.createClient(config) : null;
      this.info = null;
      this.snapshot = null;
      this.reachable = null;
      this.cleaningSince = null;
      this.statisticsReadAt = 0;
    }
    await this.refresh();
    this.schedule(config.poll_frequency * 1000);
  }

  /** Stop the regular reads (disconnection, shutdown). */
  stop() {
    clearTimeout(this.timer);
    this.timer = null;
  }

  // Next read in `delayMs`, then at the configured pace.
  schedule(delayMs) {
    this.stop();
    this.timer = setTimeout(async () => {
      this.timer = null;
      await this.refresh();
      if (this.timer === null && this.config) {
        this.schedule(this.config.poll_frequency * 1000);
      }
    }, delayMs);
  }

  /** Read the robot now. Never rejects: a failure becomes the status. */
  refresh() {
    if (!this.refreshing) {
      this.refreshing = this.read().finally(() => {
        this.refreshing = null;
      });
    }
    return this.refreshing;
  }

  async read() {
    if (!this.client) {
      await this.setReachable(false, new RomyError('NO_HOST', 'No robot address configured'));
      return;
    }
    try {
      if (!this.info) {
        this.info = await this.client.connect();
        logger.info(`Connected to ${this.info.name} ${this.info.model} (${this.info.firmware})`);
        await this.gladys.publishDiscoveredDevices(buildDiscoveredDevices(this.gladys, this.info));
      }
      const now = Date.now();
      const previous = this.snapshot;
      const withStatistics =
        now - this.statisticsReadAt >= STATISTICS_INTERVAL_MS ||
        previous?.state === ROBOT_STATES.CLEANING ||
        previous?.state === ROBOT_STATES.RETURNING;
      const read = await this.client.getSnapshot({ withStatistics });
      if (withStatistics) {
        this.statisticsReadAt = now;
      }
      // Counters not read this time keep their last value.
      const snapshot = { ...pickStatistics(previous), ...dropUndefined(read) };
      this.snapshot = snapshot;
      await this.gladys.publishChangedStates(vacuumStates(this.gladys, this.info, snapshot), {
        heartbeat: STATES_HEARTBEAT_MS,
      });
      await this.setReachable(true);
      await this.fireTransitions(previous, snapshot, now);
      if (hasVisibleChange(previous, snapshot)) {
        this.onChange();
      }
    } catch (err) {
      logger.warn(`Reading the robot failed: ${err.message}`);
      await this.setReachable(false, err);
    }
  }

  // Report the connection status on a change only, and fire the trigger when
  // a robot that answered stops answering.
  async setReachable(reachable, err = null) {
    const was = this.reachable;
    this.reachable = reachable;
    this.lastError = err;
    const changed = was !== reachable || (!reachable && this.reportedCode !== err?.code);
    if (!changed) {
      return;
    }
    this.reportedCode = err?.code;
    try {
      await this.gladys.setConnectionStatus(
        reachable,
        reachable ? undefined : connectionMessage(err),
      );
    } catch (statusErr) {
      logger.warn(`Could not report the connection status: ${statusErr.message}`);
    }
    if (was === true && !reachable) {
      await this.fire(SCENE_TRIGGERS.UNREACHABLE, { reason: err?.code ?? 'UNREACHABLE' });
    }
    this.onChange();
  }

  async fire(key, data) {
    try {
      await this.gladys.publishSceneEvent(key, data);
    } catch (err) {
      logger.warn(`Scene event ${key} refused: ${err.message}`);
    }
  }

  // One event per transition, never on the first read (nothing changed yet).
  async fireTransitions(previous, next, now) {
    if (next.state === ROBOT_STATES.CLEANING && previous?.state !== ROBOT_STATES.CLEANING) {
      // Unknown when the integration starts on a robot already cleaning.
      this.cleaningSince = previous ? now : null;
    }
    if (!previous) {
      return;
    }
    const battery = next.battery ?? null;
    if (previous.state !== next.state) {
      await this.fire(SCENE_TRIGGERS.STATE_CHANGED, {
        state: ROBOT_STATE_KEYS[next.state],
        previous_state: ROBOT_STATE_KEYS[previous.state],
        battery,
      });
      if (previous.state === ROBOT_STATES.CLEANING && STOPPED_AFTER_RUN.has(next.state)) {
        const minutes = this.cleaningSince === null ? null : (now - this.cleaningSince) / 60000;
        await this.fire(SCENE_TRIGGERS.CLEANING_FINISHED, {
          duration_minutes: minutes === null ? null : Math.round(minutes),
          battery,
        });
        this.cleaningSince = null;
      }
    }
    const threshold = this.config.battery_low_threshold;
    if (
      threshold > 0 &&
      Number.isFinite(previous.battery) &&
      Number.isFinite(next.battery) &&
      previous.battery >= threshold &&
      next.battery < threshold
    ) {
      await this.fire(SCENE_TRIGGERS.BATTERY_LOW, { battery: next.battery });
    }
    if (previous.state !== ROBOT_STATES.ERROR && next.state === ROBOT_STATES.ERROR) {
      await this.fire(SCENE_TRIGGERS.ALERT, { alert: ALERTS.ERROR, mode: next.mode });
    }
    if (previous.dustbinPresent === true && next.dustbinPresent === false) {
      await this.fire(SCENE_TRIGGERS.ALERT, { alert: ALERTS.DUSTBIN_MISSING, mode: next.mode });
    }
    if (previous.waterTankEmpty === false && next.waterTankEmpty === true) {
      await this.fire(SCENE_TRIGGERS.ALERT, { alert: ALERTS.WATER_TANK_EMPTY, mode: next.mode });
    }
  }

  /**
   * Run a command on the robot: `start` (optional suction mode), `stop`,
   * `dock` or `suction` (mode index). Rejects when the robot refuses or
   * does not answer, so the caller reports the failure.
   */
  async run(command, value) {
    if (!this.client) {
      throw new RomyError('NO_HOST', 'No robot address configured');
    }
    logger.info(`Command ${command}${value === undefined ? '' : ` ${value}`}`);
    switch (command) {
      case 'start':
        if (value !== undefined) {
          await this.applySuction(value);
        }
        await this.client.start(value ?? this.snapshot?.suction ?? 0);
        break;
      case 'stop':
        await this.client.stop();
        break;
      case 'dock':
        await this.client.returnToDock();
        break;
      case 'suction':
        await this.applySuction(value);
        break;
      default:
        throw new Error(`Unknown command ${command}`);
    }
    if (this.config) {
      this.schedule(COMMAND_REFRESH_DELAY_MS);
    }
  }

  async applySuction(value) {
    await this.client.setSuction(value);
    if (this.snapshot && this.info) {
      this.snapshot = { ...this.snapshot, suction: Number(value) };
      await this.gladys.publishChangedStates(vacuumStates(this.gladys, this.info, this.snapshot));
      this.onChange();
    }
  }
}

const STATISTIC_KEYS = ['totalCleaningTime', 'totalArea', 'totalDistance', 'totalRuns'];

function pickStatistics(snapshot) {
  return Object.fromEntries(
    STATISTIC_KEYS.filter((key) => snapshot?.[key] !== undefined).map((key) => [
      key,
      snapshot[key],
    ]),
  );
}

function dropUndefined(object) {
  return Object.fromEntries(Object.entries(object).filter(([, value]) => value !== undefined));
}

const VISIBLE_KEYS = [
  'state',
  'battery',
  'charging',
  'suction',
  'dustbinPresent',
  'waterTankPresent',
  'waterTankEmpty',
];

function hasVisibleChange(previous, next) {
  return !previous || VISIBLE_KEYS.some((key) => previous[key] !== next[key]);
}
