// -----------------------------------------------------------------------------
// Scene actions (SDK v0.14+, Gladys 5.1+).
//
// Each action declared in the manifest `scene_actions` field is handled here,
// keyed by that same `key`; index.js registers every entry with
// `gladys.onSceneAction(key, ...)`. The scene TRIGGERS are fired by the robot
// controller (src/robot.js), on the transitions it observes.
//
// The rules that matter:
//   - `fields` arrive RESOLVED (scene variables substituted, defaults applied);
//   - resolve the declared `outputs` (scalars only);
//   - throwing fails THIS action only: the scene logs it and continues;
//   - never fire a scene event as a direct consequence of an action: a scene
//     bound to that event would loop through the integration. The state
//     change a command causes is read from the robot later, like any other.
// -----------------------------------------------------------------------------

import { createLogger } from '@gladysassistant/integration-sdk';
import { ROBOT_STATE_KEYS, SUCTION_MODES } from './romy.js';

const logger = createLogger({ name: 'scenes' });

/** Suction mode index from the `suction_mode` field (its option value). */
export function suctionIndexOf(value) {
  const index = SUCTION_MODES.indexOf(String(value));
  if (index === -1) {
    throw new Error(`Unknown suction mode "${value}"`);
  }
  return index;
}

// Suction field values meaning "keep the current mode".
const KEEP_SUCTION = new Set([undefined, null, '', 'current']);

export const SCENE_ACTIONS = {
  async start_cleaning(robot, { fields }) {
    const suction = KEEP_SUCTION.has(fields.suction_mode)
      ? undefined
      : suctionIndexOf(fields.suction_mode);
    logger.info(`Scene action start_cleaning (suction ${fields.suction_mode ?? 'current'})`);
    await robot.run('start', suction);
    return { started: true };
  },

  async stop_cleaning(robot) {
    logger.info('Scene action stop_cleaning');
    await robot.run('stop');
    return { stopped: true };
  },

  async return_to_dock(robot) {
    logger.info('Scene action return_to_dock');
    await robot.run('dock');
    return { sent: true };
  },

  async set_suction_mode(robot, { fields }) {
    const suction = suctionIndexOf(fields.suction_mode);
    logger.info(`Scene action set_suction_mode ${fields.suction_mode}`);
    await robot.run('suction', suction);
    return { suction_mode: SUCTION_MODES[suction] };
  },

  // Read the robot now: the outputs let the following actions of the scene
  // depend on it ("only if the battery is above 50 %"). An unreachable
  // robot is an answer here, not a failure.
  async get_status(robot) {
    await robot.refresh();
    const snapshot = robot.reachable ? robot.snapshot : null;
    return {
      reachable: robot.reachable === true,
      state: snapshot ? ROBOT_STATE_KEYS[snapshot.state] : null,
      battery: snapshot?.battery ?? null,
      charging: snapshot ? snapshot.charging === true : null,
      suction_mode:
        snapshot && snapshot.suction !== undefined ? SUCTION_MODES[snapshot.suction] : null,
    };
  },
};
