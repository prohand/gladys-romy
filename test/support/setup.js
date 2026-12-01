// Wire the integration on the SDK's fake Gladys and a fake ROMY robot.

import { readFile } from 'node:fs/promises';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { registerHandlers } from '../../src/app.js';
import { RomyClient } from '../../src/romy.js';
import { createFakeRomy } from './fake-romy.js';

export const manifest = JSON.parse(
  await readFile(new URL('../../gladys-assistant-integration.json', import.meta.url), 'utf8'),
);

export const keysOf = (list) => (list ?? []).map((entry) => entry.key);

/**
 * @param {object} [options]
 * @param {object} [options.config] integration config (host defaults to the robot)
 * @param {object} [options.robot] options of the fake robot
 * @param {boolean} [options.connect] connect the fake Gladys (default true)
 */
export async function setup({ config = {}, robot: robotOptions = {}, connect = true } = {}) {
  const romy = createFakeRomy(robotOptions);
  const gladys = createFakeGladys({
    config: { host: '192.168.1.50', ...config },
    status: { gladys_version: 'v5.1.0' },
  });
  const robot = registerHandlers(gladys, {
    createClient: (cfg) =>
      new RomyClient({ host: cfg.host, password: cfg.password, fetch: romy.fetch }),
  });
  if (connect) {
    await gladys.connect();
  }
  const device = () => gladys.fake.discoveredDevices[0];
  const feature = (key) =>
    device().features.find((f) => f.external_id === `${device().external_id}:${key}`);
  const cleanup = () => robot.stop();
  return { gladys, romy, robot, device, feature, cleanup };
}
