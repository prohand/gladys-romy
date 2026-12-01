# ROMY

ROMY robot vacuum: start, stop, return to dock, battery, suction mode — over the local network, without the cloud.

_Aspirateur robot ROMY en local : démarrage, arrêt, retour à la base, batterie, aspiration._

The integration talks to the robot through its local HTTP interface (the protocol the Home Assistant ROMY integration uses), publishes one Gladys device per robot, fires scene triggers (state changed, cleaning finished, low battery, alerts, unreachable), runs scene actions (start, stop, dock, suction mode, read state) and fills a dashboard widget.

An external integration for [Gladys Assistant](https://gladysassistant.com), built with the official SDK [`@gladysassistant/integration-sdk`](https://github.com/GladysAssistant/integration-sdk-js) (`^0.16.1`), from the [official JavaScript template](https://github.com/GladysAssistant/integration-template-js).

> Status: in development. Follow the progress in the [issues](https://github.com/prohand/gladys-romy/issues).

## Install

From Gladys: **Integrations** → external integrations store → **ROMY** → **Install**.

User documentation: [English](docs/en.md) · [Français](docs/fr.md) · [Deutsch](docs/de.md) · [Español](docs/es.md).

## Develop

```bash
npm install
npm test
npm run lint
npm run format:check
```

Code map: `src/romy.js` (local HTTP client), `src/robot.js` (reads, states, scene triggers, commands), `src/devices/vacuum.js` (Gladys device), `src/scenes.js`, `src/widgets.js`, `src/actions.js`, wired in `src/app.js`. The tests run against the SDK's fake Gladys and a fake robot (`test/support/fake-romy.js`), without network.

Edit in the browser: https://github.dev/prohand/gladys-romy · Open in a codespace: https://codespaces.new/prohand/gladys-romy

The Docker image is published by the **Release** workflow as `ghcr.io/prohand/gladys-romy:1.0.0`. SDK reference: [SDK README](https://github.com/GladysAssistant/integration-sdk-js#readme). Manifest and release process: [template README](https://github.com/GladysAssistant/integration-template-js#readme).

## License

[Apache-2.0](https://www.apache.org/licenses/LICENSE-2.0)
