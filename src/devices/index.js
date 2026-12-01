// -----------------------------------------------------------------------------
// Device registry.
//
// The integration has a single device type, the ROMY robot vacuum
// (src/devices/vacuum.js). This module keeps the dispatch helpers index.js
// and the controller need: discovery payload, and routing a Gladys feature
// external_id back to its feature key.
// -----------------------------------------------------------------------------

import { buildVacuumDevice, vacuumIds } from './vacuum.js';

export {
  DEVICE_TYPE,
  FEATURE,
  RUN,
  buildVacuumDevice,
  commandFor,
  vacuumStates,
} from './vacuum.js';

/**
 * Discovery payload: the robot, once it answered (an empty list otherwise).
 * @param {object} gladys
 * @param {object | null} info robot identity (RomyClient#connect)
 */
export function buildDiscoveredDevices(gladys, info) {
  return info ? [buildVacuumDevice(gladys, info)] : [];
}

/** External id of the robot device, or `null` before the robot answered. */
export function robotDeviceExternalId(gladys, info) {
  return info ? vacuumIds(gladys, info).device : null;
}

/**
 * Feature key (`run`, `suction`...) of a feature external_id of the robot,
 * or `null` when it belongs to another device.
 */
export function featureKeyOf(gladys, info, featureExternalId) {
  const deviceId = robotDeviceExternalId(gladys, info);
  if (!deviceId || !featureExternalId?.startsWith(`${deviceId}:`)) {
    return null;
  }
  return featureExternalId.slice(deviceId.length + 1);
}
