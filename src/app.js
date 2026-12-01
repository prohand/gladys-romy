// -----------------------------------------------------------------------------
// SDK wiring: registers every handler on a Gladys client and returns the robot
// controller. Kept out of index.js so the tests run it against the SDK's fake
// Gladys (createFakeGladys), exactly as in production.
// -----------------------------------------------------------------------------

import { logger } from '@gladysassistant/integration-sdk';
import { normalizeConfig } from './config.js';
import { RomyRobot } from './robot.js';
import { buildDiscoveredDevices, commandFor, featureKeyOf } from './devices/index.js';
import { ACTIONS } from './actions.js';
import { SCENE_ACTIONS } from './scenes.js';
import { WIDGETS, refreshWidgets } from './widgets.js';

/**
 * @param {import('@gladysassistant/integration-sdk').GladysIntegration} gladys
 * @param {{ createClient?: (config: object) => object }} [options] injected in the tests
 */
export function registerHandlers(gladys, { createClient } = {}) {
  const robot = new RomyRobot(gladys, { createClient, onChange: () => refreshWidgets(gladys) });

  // --- Discovery: Gladys asks for the list of devices ------------------------
  // Reading the robot publishes it as soon as it answers; a scan retries at
  // once (useful after fixing the address).
  gladys.onScanRequest(async () => {
    logger.info('onScanRequest -> reading the robot');
    await robot.refresh();
    await gladys.publishDiscoveredDevices(buildDiscoveredDevices(gladys, robot.info));
  });

  // --- Command: the user acts on a controllable feature ----------------------
  gladys.onSetValue(async (device, feature, value) => {
    logger.info(`onSetValue <- ${feature.external_id} = ${value}`);
    const featureKey = featureKeyOf(gladys, robot.info, feature.external_id);
    if (!featureKey) {
      // Throw: the SDK sends a success:false acknowledgement to Gladys.
      throw new Error(`Unknown ROMY feature ${feature.external_id}`);
    }
    const order = commandFor(featureKey, value);
    if (order) {
      await robot.run(order.command, order.value);
    }
  });

  // --- Manifest actions: buttons in the Configuration screen -----------------
  for (const [actionKey, handler] of Object.entries(ACTIONS)) {
    gladys.onAction(actionKey, (fields) => handler(robot, { fields }));
  }

  // --- Scene actions ---------------------------------------------------------
  // The scene TRIGGERS need no handler: the controller fires them with
  // publishSceneEvent when it observes a transition.
  for (const [actionKey, handler] of Object.entries(SCENE_ACTIONS)) {
    gladys.onSceneAction(actionKey, (fields) => handler(robot, { fields }));
  }

  // --- Dashboard widgets -----------------------------------------------------
  for (const [widgetKey, widget] of Object.entries(WIDGETS)) {
    gladys.onWidgetGet(widgetKey, (request) => widget.get(robot, request));
    gladys.onWidgetAction(widgetKey, (actionKey, params, context) =>
      widget.action(robot, {
        actionKey,
        params,
        settings: context?.settings,
        values: context?.values,
      }),
    );
  }

  // --- Configuration updated by the user -------------------------------------
  gladys.onConfigUpdated(async (newConfig) => {
    logger.info('onConfigUpdated -> new configuration received');
    await robot.configure(normalizeConfig(newConfig));
    refreshWidgets(gladys);
  });

  // --- Connection lifecycle --------------------------------------------------
  gladys.on('connected', async () => {
    try {
      await robot.configure(normalizeConfig(await gladys.getConfig()));
      // The nudges sent while the socket was down were dropped.
      refreshWidgets(gladys);
    } catch (err) {
      logger.error('Post-connection initialization failed', err);
      await gladys
        .setConnectionStatus(false, {
          en: 'Initialization failed, check the integration logs.',
          fr: "L'initialisation a échoué, consultez les logs de l'intégration.",
          de: 'Die Initialisierung ist fehlgeschlagen, prüfen Sie die Logs der Integration.',
          es: 'La inicialización ha fallado, consulte los registros de la integración.',
        })
        .catch(() => {});
    }
  });

  gladys.on('disconnected', () => {
    robot.stop();
  });

  return robot;
}
