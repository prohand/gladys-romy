// -----------------------------------------------------------------------------
// Dashboard widgets (SDK v0.14+, Gladys 5.1+).
//
// `romy_status` shows the essentials of the robot (battery, state, suction
// mode, dust bin and water tank) with the four everyday shortcuts: start,
// stop, return to dock and change the suction mode.
//
// Each entry of WIDGETS is keyed by the widget `key` of the manifest and
// exposes `get(robot, request)` (content) and `action(robot, request)` (a
// tapped button); index.js registers them with onWidgetGet/onWidgetAction.
// -----------------------------------------------------------------------------

import { createLogger, WIDGET_COLORS } from '@gladysassistant/integration-sdk';
import { ROBOT_STATES, SUCTION_MODES } from './romy.js';
import { STATE_LABELS, SUCTION_LABELS, suctionLabel } from './labels.js';
import { FEATURE } from './devices/index.js';
import { vacuumIds } from './devices/vacuum.js';
import { suctionIndexOf } from './scenes.js';

const logger = createLogger({ name: 'widgets' });

export const ROMY_STATUS_WIDGET = 'romy_status';

// Keys of the `button` actions the content declares.
export const WIDGET_ACTIONS = {
  START: 'start',
  STOP: 'stop',
  DOCK: 'dock',
  SUCTION: 'suction',
};

const STATE_COLORS = {
  [ROBOT_STATES.IDLE]: WIDGET_COLORS.NEUTRAL,
  [ROBOT_STATES.CLEANING]: WIDGET_COLORS.PRIMARY,
  [ROBOT_STATES.RETURNING]: WIDGET_COLORS.INFO,
  [ROBOT_STATES.DOCKED]: WIDGET_COLORS.SUCCESS,
  [ROBOT_STATES.PAUSED]: WIDGET_COLORS.WARNING,
  [ROBOT_STATES.ERROR]: WIDGET_COLORS.DANGER,
};

const T = {
  state: { en: 'State', fr: 'État', de: 'Status', es: 'Estado' },
  suction: { en: 'Suction mode', fr: 'Aspiration', de: 'Saugstufe', es: 'Succión' },
  charging: { en: 'Charging', fr: 'En charge', de: 'Lädt', es: 'Cargando' },
  dustbin: { en: 'Dust bin', fr: 'Bac à poussière', de: 'Staubbehälter', es: 'Depósito de polvo' },
  waterTank: { en: 'Water tank', fr: 'Réservoir d’eau', de: 'Wassertank', es: 'Depósito de agua' },
  connection: { en: 'Connection', fr: 'Connexion', de: 'Verbindung', es: 'Conexión' },
  battery: { en: 'Battery', fr: 'Batterie', de: 'Akku', es: 'Batería' },
  yes: { en: 'Yes', fr: 'Oui', de: 'Ja', es: 'Sí' },
  no: { en: 'No', fr: 'Non', de: 'Nein', es: 'No' },
  present: { en: 'In place', fr: 'En place', de: 'Eingesetzt', es: 'Colocado' },
  missing: { en: 'Missing', fr: 'Absent', de: 'Fehlt', es: 'Falta' },
  empty: { en: 'Empty', fr: 'Vide', de: 'Leer', es: 'Vacío' },
  filled: { en: 'Filled', fr: 'Rempli', de: 'Gefüllt', es: 'Lleno' },
  local: { en: 'Local network', fr: 'Réseau local', de: 'Lokales Netz', es: 'Red local' },
  unreachable: { en: 'Unreachable', fr: 'Injoignable', de: 'Nicht erreichbar', es: 'Inaccesible' },
  notConfigured: {
    en: 'Enter the IP address of your ROMY in the integration configuration.',
    fr: 'Saisissez l’adresse IP de votre ROMY dans la configuration de l’intégration.',
    de: 'Geben Sie die IP-Adresse Ihres ROMY in der Konfiguration der Integration ein.',
    es: 'Introduzca la dirección IP de su ROMY en la configuración de la integración.',
  },
  start: { en: 'Start', fr: 'Démarrer', de: 'Starten', es: 'Iniciar' },
  stop: { en: 'Stop', fr: 'Arrêter', de: 'Stoppen', es: 'Detener' },
  dock: { en: 'Dock', fr: 'Base', de: 'Station', es: 'Base' },
  suctionButton: { en: 'Suction', fr: 'Aspiration', de: 'Saugstufe', es: 'Succión' },
};

const TOASTS = {
  [WIDGET_ACTIONS.START]: {
    en: 'Cleaning started',
    fr: 'Nettoyage lancé',
    de: 'Reinigung gestartet',
    es: 'Limpieza iniciada',
  },
  [WIDGET_ACTIONS.STOP]: {
    en: 'Robot stopped',
    fr: 'Robot arrêté',
    de: 'Roboter gestoppt',
    es: 'Robot detenido',
  },
  [WIDGET_ACTIONS.DOCK]: {
    en: 'Returning to the dock',
    fr: 'Retour à la base',
    de: 'Fährt zur Station',
    es: 'Volviendo a la base',
  },
};

function suctionToast(index) {
  const label = suctionLabel(index);
  return {
    en: `Suction mode: ${label.en}`,
    fr: `Aspiration : ${label.fr}`,
    de: `Saugstufe: ${label.de}`,
    es: `Succión: ${label.es}`,
  };
}

function statusItems(robot) {
  const snapshot = robot.snapshot;
  const items = [];
  if (robot.reachable && snapshot) {
    items.push({
      label: T.state,
      icon: 'activity',
      value: STATE_LABELS[snapshot.state],
      color: STATE_COLORS[snapshot.state],
    });
    if (snapshot.suction !== undefined) {
      items.push({
        label: T.suction,
        icon: 'wind',
        value: suctionLabel(snapshot.suction),
        color: WIDGET_COLORS.NEUTRAL,
      });
    }
    items.push({
      label: T.charging,
      icon: 'battery-charging',
      value: snapshot.charging ? T.yes : T.no,
      color: snapshot.charging ? WIDGET_COLORS.SUCCESS : WIDGET_COLORS.NEUTRAL,
    });
    if (snapshot.dustbinPresent !== undefined) {
      items.push({
        label: T.dustbin,
        icon: 'trash-2',
        value: snapshot.dustbinPresent ? T.present : T.missing,
        color: snapshot.dustbinPresent ? WIDGET_COLORS.SUCCESS : WIDGET_COLORS.DANGER,
      });
    }
    if (snapshot.waterTankEmpty !== undefined) {
      items.push({
        label: T.waterTank,
        icon: 'droplet',
        value: snapshot.waterTankEmpty ? T.empty : T.filled,
        color: snapshot.waterTankEmpty ? WIDGET_COLORS.WARNING : WIDGET_COLORS.SUCCESS,
      });
    }
  }
  items.push({
    label: T.connection,
    icon: 'wifi',
    value: robot.reachable ? T.local : T.unreachable,
    color: robot.reachable ? WIDGET_COLORS.SUCCESS : WIDGET_COLORS.DANGER,
  });
  return items;
}

function buttons(robot) {
  const current = robot.snapshot?.suction ?? 0;
  return [
    {
      type: 'button',
      label: T.start,
      icon: 'play',
      style: 'primary',
      action: { key: WIDGET_ACTIONS.START },
    },
    {
      type: 'button',
      label: T.stop,
      icon: 'square',
      style: 'secondary',
      action: { key: WIDGET_ACTIONS.STOP },
    },
    {
      type: 'button',
      label: T.dock,
      icon: 'home',
      style: 'secondary',
      action: { key: WIDGET_ACTIONS.DOCK },
    },
    {
      type: 'button',
      label: T.suctionButton,
      icon: 'wind',
      style: 'secondary',
      action: {
        key: WIDGET_ACTIONS.SUCTION,
        // The form opens on tap, pre-filled with the current mode.
        fields: [
          {
            key: 'suction_mode',
            type: 'select',
            required: true,
            label: T.suction,
            default: SUCTION_MODES[current],
            options: SUCTION_MODES.map((value) => ({ value, label: SUCTION_LABELS[value] })),
          },
        ],
      },
    },
  ];
}

export const WIDGETS = {
  [ROMY_STATUS_WIDGET]: {
    async get(robot) {
      logger.debug(`onWidgetGet <- ${ROMY_STATUS_WIDGET}`);
      if (!robot.config?.host) {
        return { ttl_seconds: 300, components: [{ type: 'text', text: T.notConfigured }] };
      }
      const components = [];
      if (robot.info) {
        // Live tile: follows the published battery state, no refresh needed.
        components.push({
          type: 'value',
          label: T.battery,
          icon: 'battery',
          device_feature: vacuumIds(robot.gladys, robot.info).feature(FEATURE.BATTERY),
        });
      }
      components.push({ type: 'status', items: statusItems(robot) });
      components.push(...buttons(robot));
      // The controller nudges the widget on every visible change: the TTL
      // is a safety net.
      return { ttl_seconds: 60, components };
    },

    async action(robot, { actionKey, values }) {
      logger.info(`onWidgetAction <- ${ROMY_STATUS_WIDGET}.${actionKey}`);
      switch (actionKey) {
        case WIDGET_ACTIONS.START:
        case WIDGET_ACTIONS.STOP:
        case WIDGET_ACTIONS.DOCK:
          await robot.run(actionKey);
          return TOASTS[actionKey];
        case WIDGET_ACTIONS.SUCTION: {
          // An older core drops the form and relays the tap without values.
          if (!values?.suction_mode) {
            throw new Error('Choose a suction mode');
          }
          const index = suctionIndexOf(values.suction_mode);
          await robot.run('suction', index);
          return suctionToast(index);
        }
        default:
          // Throwing acks the action as failed: the message reaches the user.
          throw new Error(`Unknown widget action: ${actionKey}`);
      }
    },
  },
};

/**
 * Freshness nudge: ask the core to re-pull every widget now (rate-limited
 * core-side to 1 per 10 s per widget, dropped while disconnected).
 */
export function refreshWidgets(gladys) {
  for (const key of Object.keys(WIDGETS)) {
    gladys.requestWidgetRefresh(key);
  }
}
