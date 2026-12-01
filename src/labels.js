// -----------------------------------------------------------------------------
// Texts shown to the user by the code (widget, action messages), in the four
// languages of the manifest. Gladys picks the user's language from these
// multi-language objects, `en` being the fallback.
// -----------------------------------------------------------------------------

import { ROBOT_STATES, SUCTION_MODES } from './romy.js';

export const STATE_LABELS = {
  [ROBOT_STATES.IDLE]: { en: 'Idle', fr: 'À l’arrêt', de: 'Bereit', es: 'En reposo' },
  [ROBOT_STATES.CLEANING]: { en: 'Cleaning', fr: 'Nettoyage', de: 'Reinigt', es: 'Limpiando' },
  [ROBOT_STATES.RETURNING]: {
    en: 'Returning to dock',
    fr: 'Retour à la base',
    de: 'Fährt zur Station',
    es: 'Volviendo a la base',
  },
  [ROBOT_STATES.DOCKED]: {
    en: 'Docked',
    fr: 'Sur sa base',
    de: 'In der Station',
    es: 'En la base',
  },
  [ROBOT_STATES.PAUSED]: { en: 'Paused', fr: 'En pause', de: 'Pausiert', es: 'En pausa' },
  [ROBOT_STATES.ERROR]: {
    en: 'Needs help',
    fr: 'A besoin d’aide',
    de: 'Braucht Hilfe',
    es: 'Necesita ayuda',
  },
};

export const SUCTION_LABELS = {
  default: { en: 'Default', fr: 'Par défaut', de: 'Standard', es: 'Predeterminado' },
  normal: { en: 'Normal', fr: 'Normal', de: 'Normal', es: 'Normal' },
  silent: { en: 'Silent', fr: 'Silencieux', de: 'Leise', es: 'Silencioso' },
  intensive: { en: 'Intensive', fr: 'Intensif', de: 'Intensiv', es: 'Intensivo' },
  super_silent: {
    en: 'Super silent',
    fr: 'Très silencieux',
    de: 'Extra leise',
    es: 'Muy silencioso',
  },
  high: { en: 'High', fr: 'Fort', de: 'Hoch', es: 'Alto' },
  auto: { en: 'Auto', fr: 'Auto', de: 'Auto', es: 'Auto' },
};

/** Multi-language label of a suction mode index (0-6). */
export function suctionLabel(index) {
  return SUCTION_LABELS[SUCTION_MODES[index]];
}

/** Apply `fn` to every language of a multi-language object. */
export function mapLanguages(text, fn) {
  return Object.fromEntries(Object.entries(text).map(([lang, value]) => [lang, fn(value, lang)]));
}
