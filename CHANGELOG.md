# Changelog

All notable changes to this integration are documented in this file. The format
follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project
uses [semantic versioning](https://semver.org/).

Describe each change under `## [Unreleased]` as you make it. The Release
workflow moves that section under the version it ships, and the section becomes
the notes of the version's GitHub Release.

## [Unreleased]

## [1.1.1] - 2026-12-22

- Maintenance release, no functional change.

## [1.1.0] - 2026-12-01

### Added

- First version of the ROMY integration, created from the Gladys JavaScript template.
- Local control of ROMY robot vacuums over their HTTP interface (no cloud): automatic port detection (8080, 10009, 80) and unlocking with the 8-character password.
- One Gladys device per robot, keyed on its unique id: state, start/stop cleaning, suction mode (7 modes), return to dock, battery, charging and the lifetime counters (cleaning time, area, distance, runs).
- Scene triggers: robot state changed, cleaning finished, low battery (configurable threshold), robot alert (stuck or lifted, dust bin removed, water tank empty) and robot unreachable.
- Scene actions: start cleaning (optional suction mode), stop, return to dock, set the suction mode and read the robot state.
- "ROMY robot vacuum" dashboard widget: live battery, state, suction mode, dust bin, water tank and connection, with start, stop, dock and suction buttons.
- "Test the connection" button in the Configuration screen.
- Documentation in English, French, German and Spanish, and a cover image drawn for ROMY.

### Changed

- `@gladysassistant/integration-sdk` checked at its latest version, 0.16.1 (no newer release published).

### Removed

- The example devices of the template (weather station, switch, light, plug, motion sensor, camera), the Open-Meteo driver and their manifest entries.

[Unreleased]: https://github.com/prohand/gladys-romy/compare/v1.1.1...HEAD
[1.1.1]: https://github.com/prohand/gladys-romy/compare/v1.1.0...v1.1.1
[1.1.0]: https://github.com/prohand/gladys-romy/releases/tag/v1.1.0
