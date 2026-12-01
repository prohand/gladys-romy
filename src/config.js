// -----------------------------------------------------------------------------
// Integration configuration.
//
// The configuration is filled in by the user in Gladys, from the `config_schema`
// declared in `gladys-assistant-integration.json`. The SDK fetches it for you
// (`gladys.getConfig()`) and notifies you of every change through
// `gladys.onConfigUpdated()`.
//
// This module only provides defaults and normalizes the received object, so the
// rest of the code never has to deal with `undefined`.
// -----------------------------------------------------------------------------

// Defaults: they MUST stay consistent with the `default` values declared in the
// `config_schema` of the manifest.
export const DEFAULT_CONFIG = {
  // IP address or host name of the robot, optionally with `:port`.
  host: '',
  // Password of the robot's local interface (8 characters), only needed when
  // the interface is locked.
  password: '',
  // Seconds between two reads of the robot state.
  poll_frequency: 15,
  // Battery level (%) under which the `battery_low` scene trigger fires.
  battery_low_threshold: 20,
};

export const POLL_FREQUENCY_BOUNDS = { min: 5, max: 600 };

function clamp(value, { min, max }, fallback) {
  const number = Number(value);
  if (!Number.isFinite(number)) {
    return fallback;
  }
  return Math.min(max, Math.max(min, number));
}

/**
 * Merge the user config with the defaults.
 * @param {Record<string, unknown>} raw config returned by the SDK
 */
export function normalizeConfig(raw = {}) {
  return {
    ...DEFAULT_CONFIG,
    ...raw,
    host: String(raw.host ?? DEFAULT_CONFIG.host).trim(),
    password: String(raw.password ?? DEFAULT_CONFIG.password).trim(),
    // Force the types: config may arrive as strings from a form.
    poll_frequency: clamp(
      raw.poll_frequency ?? DEFAULT_CONFIG.poll_frequency,
      POLL_FREQUENCY_BOUNDS,
      DEFAULT_CONFIG.poll_frequency,
    ),
    battery_low_threshold: clamp(
      raw.battery_low_threshold ?? DEFAULT_CONFIG.battery_low_threshold,
      { min: 0, max: 100 },
      DEFAULT_CONFIG.battery_low_threshold,
    ),
  };
}
