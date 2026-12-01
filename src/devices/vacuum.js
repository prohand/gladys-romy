// -----------------------------------------------------------------------------
// Device type: ROMY ROBOT VACUUM.
//
// One Gladys device per robot, keyed on the `unique_id` the robot reports
// (`get/robot_id`): never on its IP address or its name, which change.
//
// Feature keys are stored by Gladys (history, scenes, dashboards): never
// rename one. Every feature carries name, min, max, read_only and
// has_feedback (NOT NULL columns in Gladys).
// -----------------------------------------------------------------------------

import {
  DEVICE_FEATURE_CATEGORIES,
  DEVICE_FEATURE_TYPES,
  DEVICE_FEATURE_UNITS,
} from '@gladysassistant/integration-sdk';
import { ROBOT_STATES, SUCTION_MODES } from '../romy.js';
import { STATE_LABELS, suctionLabel } from '../labels.js';

export const DEVICE_TYPE = 'vacuum';

export const FEATURE = {
  STATE: 'state',
  RUN: 'run',
  SUCTION: 'suction',
  DOCK: 'dock',
  BATTERY: 'battery',
  CHARGING: 'charging',
  TOTAL_CLEANING_TIME: 'total-cleaning-time',
  TOTAL_AREA: 'total-area',
  TOTAL_DISTANCE: 'total-distance',
  TOTAL_RUNS: 'total-runs',
};

// Values of the `run` feature.
export const RUN = { STOP: 0, CLEAN: 1 };

// Large enough for a lifetime of cleaning, finite as Gladys requires.
const COUNTER_MAX = 10_000_000;

const VACUUM = DEVICE_FEATURE_CATEGORIES.VACUUM_CLEANER;
const VACUUM_TYPES = DEVICE_FEATURE_TYPES.VACUUM_CLEANER;

/** External ids of a robot, from its `unique_id`. */
export function vacuumIds(gladys, info) {
  return gladys.externalIds(DEVICE_TYPE, info.uniqueId);
}

/** Name proposed in the Discovery screen: the one given in the ROMY app. */
export function deviceName(info) {
  return info.userName || [info.name, info.model].filter(Boolean).join(' ') || 'ROMY';
}

function stateOptions() {
  return Object.values(ROBOT_STATES).map((value) => ({ value, label: STATE_LABELS[value].en }));
}

function suctionOptions() {
  return SUCTION_MODES.map((_, value) => ({ value, label: suctionLabel(value).en }));
}

/**
 * Discovery payload of one robot.
 * @param {import('@gladysassistant/integration-sdk').GladysIntegration} gladys
 * @param {{ uniqueId: string, name: string, userName: string, model: string, firmware: string }} info
 */
export function buildVacuumDevice(gladys, info) {
  const ids = vacuumIds(gladys, info);
  const sensor = (key, name, category, type, unit, max) => ({
    name,
    external_id: ids.feature(key),
    category,
    type,
    unit,
    min: 0,
    max,
    read_only: true,
    has_feedback: false,
    keep_history: true,
  });
  return {
    name: deviceName(info),
    external_id: ids.device,
    // The integration reads the robot on its own timer (src/robot.js): it
    // must run before the device is created, for the scene triggers.
    should_poll: false,
    params: [
      { name: 'MODEL', value: info.model || 'ROMY' },
      { name: 'FIRMWARE', value: info.firmware || '' },
    ],
    features: [
      {
        name: 'State',
        external_id: ids.feature(FEATURE.STATE),
        category: VACUUM,
        type: VACUUM_TYPES.STATE,
        min: 0,
        max: Math.max(...Object.values(ROBOT_STATES)),
        read_only: true,
        has_feedback: false,
        keep_history: true,
        supported_options: stateOptions(),
      },
      {
        name: 'Cleaning',
        external_id: ids.feature(FEATURE.RUN),
        category: VACUUM,
        type: VACUUM_TYPES.RUN_MODE,
        min: RUN.STOP,
        max: RUN.CLEAN,
        read_only: false,
        // The robot is the source of truth: the next read confirms the order.
        has_feedback: true,
        keep_history: true,
        supported_options: [
          { value: RUN.STOP, label: 'Stop' },
          { value: RUN.CLEAN, label: 'Clean' },
        ],
      },
      {
        name: 'Suction mode',
        external_id: ids.feature(FEATURE.SUCTION),
        category: VACUUM,
        type: VACUUM_TYPES.CLEAN_MODE,
        min: 0,
        max: SUCTION_MODES.length - 1,
        read_only: false,
        has_feedback: true,
        keep_history: false,
        supported_options: suctionOptions(),
      },
      {
        name: 'Return to dock',
        external_id: ids.feature(FEATURE.DOCK),
        category: VACUUM,
        type: VACUUM_TYPES.DOCK,
        min: 0,
        max: 1,
        read_only: false,
        has_feedback: true,
        keep_history: false,
      },
      sensor(
        FEATURE.BATTERY,
        'Battery',
        DEVICE_FEATURE_CATEGORIES.BATTERY,
        DEVICE_FEATURE_TYPES.BATTERY.INTEGER,
        DEVICE_FEATURE_UNITS.PERCENT,
        100,
      ),
      sensor(
        FEATURE.CHARGING,
        'Charging',
        DEVICE_FEATURE_CATEGORIES.BATTERY,
        DEVICE_FEATURE_TYPES.BATTERY.CHARGING,
        undefined,
        1,
      ),
      sensor(
        FEATURE.TOTAL_CLEANING_TIME,
        'Total cleaning time',
        DEVICE_FEATURE_CATEGORIES.DURATION,
        DEVICE_FEATURE_TYPES.DURATION.DECIMAL,
        DEVICE_FEATURE_UNITS.HOURS,
        COUNTER_MAX,
      ),
      sensor(
        FEATURE.TOTAL_AREA,
        'Total area cleaned',
        DEVICE_FEATURE_CATEGORIES.SURFACE,
        DEVICE_FEATURE_TYPES.SURFACE.DECIMAL,
        DEVICE_FEATURE_UNITS.SQUARE_METER,
        COUNTER_MAX,
      ),
      sensor(
        FEATURE.TOTAL_DISTANCE,
        'Total distance driven',
        DEVICE_FEATURE_CATEGORIES.DISTANCE_SENSOR,
        DEVICE_FEATURE_TYPES.SENSOR.DECIMAL,
        DEVICE_FEATURE_UNITS.M,
        COUNTER_MAX,
      ),
      sensor(
        FEATURE.TOTAL_RUNS,
        'Cleaning runs',
        DEVICE_FEATURE_CATEGORIES.COUNTER_SENSOR,
        DEVICE_FEATURE_TYPES.SENSOR.INTEGER,
        undefined,
        COUNTER_MAX,
      ),
    ].map(({ unit, ...feature }) => (unit === undefined ? feature : { ...feature, unit })),
  };
}

/**
 * States to publish for a snapshot of the robot (`publishChangedStates`
 * format). A value the robot did not report is left out, never sent as 0.
 */
export function vacuumStates(gladys, info, snapshot) {
  const ids = vacuumIds(gladys, info);
  const busy = snapshot.state === ROBOT_STATES.CLEANING;
  const homing =
    snapshot.state === ROBOT_STATES.RETURNING || snapshot.state === ROBOT_STATES.DOCKED;
  const values = {
    [FEATURE.STATE]: snapshot.state,
    [FEATURE.RUN]: busy ? RUN.CLEAN : RUN.STOP,
    [FEATURE.SUCTION]: snapshot.suction,
    [FEATURE.DOCK]: homing ? 1 : 0,
    [FEATURE.BATTERY]: snapshot.battery,
    [FEATURE.CHARGING]: snapshot.charging ? 1 : 0,
    [FEATURE.TOTAL_CLEANING_TIME]: snapshot.totalCleaningTime,
    [FEATURE.TOTAL_AREA]: snapshot.totalArea,
    [FEATURE.TOTAL_DISTANCE]: snapshot.totalDistance,
    [FEATURE.TOTAL_RUNS]: snapshot.totalRuns,
  };
  return Object.entries(values)
    .filter(([, state]) => Number.isFinite(state))
    .map(([key, state]) => ({ device_feature_external_id: ids.feature(key), state }));
}

/**
 * Translate a Gladys command (feature key + value) into a robot command:
 * `{ command: 'start' | 'stop' | 'dock' | 'suction', value? }`, or `null`
 * for a value that asks nothing (dock = 0).
 */
export function commandFor(featureKey, value) {
  const number = Number(value);
  switch (featureKey) {
    case FEATURE.RUN:
      return { command: number === RUN.CLEAN ? 'start' : 'stop' };
    case FEATURE.DOCK:
      return number === 1 ? { command: 'dock' } : null;
    case FEATURE.SUCTION:
      if (!Number.isInteger(number) || number < 0 || number >= SUCTION_MODES.length) {
        throw new Error(`Unknown suction mode ${value}`);
      }
      return { command: 'suction', value: number };
    default:
      throw new Error(`The ${featureKey} feature of a ROMY is read-only`);
  }
}
