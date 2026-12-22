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

## [1.1.0] - 2026-11-30

### Added

- First version of the Geocaching integration, created from the Gladys JavaScript template.
- Geocaching account connection through OAuth 2.0 with PKCE (client ID and secret of a Geocaching API application, "Connect" button), with automatic token renewal.
- Account device: finds, hides, favorite points, souvenirs and favorite points received, refreshed every hour by default (configurable from 15 minutes to 24 hours).
- Tracked geocaches (favorite points, found date) and tracked trackables (distance travelled, location), one device each.
- Scene triggers: new finds, favorite points received, tracked geocache found, trackable moved, account disconnected.
- Scene actions: refresh the account, look up a geocache, look up a trackable.
- "Geocaching account" dashboard widget, with a refresh button.
- "Test the connection" button in the configuration.
- Catalog descriptions, manifest texts and documentation in English, French, German and Spanish; cover image.

### Changed

- `@gladysassistant/integration-sdk` checked at its latest version (0.16.1, already the template's).

### Removed

- Template demo devices (weather station, switch, light, plug, motion sensor, camera), the Open-Meteo example and their manifest entries, tests and documentation.

[Unreleased]: https://github.com/prohand/gladys-geocaching/compare/v1.1.1...HEAD
[1.1.1]: https://github.com/prohand/gladys-geocaching/compare/v1.1.0...v1.1.1
[1.1.0]: https://github.com/prohand/gladys-geocaching/releases/tag/v1.1.0
