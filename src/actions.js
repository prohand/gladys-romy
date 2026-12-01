// -----------------------------------------------------------------------------
// Manifest actions: the buttons of the Configuration screen (manifest
// `actions`). index.js registers each entry with `gladys.onAction(key, ...)`;
// the resolved message is shown under the button, a thrown error in its place.
// -----------------------------------------------------------------------------

import { STATE_LABELS } from './labels.js';
import { connectionMessage } from './robot.js';
import { deviceName } from './devices/vacuum.js';

export const ACTIONS = {
  // Read the robot now and say what answered: the quickest check of the
  // address and the password after saving the configuration.
  async test_connection(robot) {
    await robot.refresh();
    if (!robot.reachable || !robot.info || !robot.snapshot) {
      throw new Error(connectionMessage(robot.lastError).en);
    }
    const { info, snapshot } = robot;
    const name = deviceName(info);
    const firmware = info.firmware ? ` (${info.firmware})` : '';
    const battery = snapshot.battery === undefined ? '?' : snapshot.battery;
    const state = STATE_LABELS[snapshot.state];
    return {
      en: `${name}${firmware} answered: ${state.en}, battery ${battery} %.`,
      fr: `${name}${firmware} a répondu : ${state.fr}, batterie ${battery} %.`,
      de: `${name}${firmware} hat geantwortet: ${state.de}, Akku ${battery} %.`,
      es: `${name}${firmware} ha respondido: ${state.es}, batería ${battery} %.`,
    };
  },
};
