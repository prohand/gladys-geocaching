# Geocaching

Geocaching account: finds count, hidden caches, favorite points, followed items

_Compte Geocaching dans Gladys : trouvailles, caches posées, points favoris, objets suivis._

The Gladys counterpart of the Home Assistant [Geocaching integration](https://www.home-assistant.io/integrations/geocaching/): it reads your account through the official Geocaching API (cloud, OAuth 2.0 + PKCE, Geocaching API partner credentials required) and publishes an account device, one device per tracked geocache and trackable, five scene triggers, three scene actions and a dashboard widget.

An external integration for [Gladys Assistant](https://gladysassistant.com), built with the official SDK [`@gladysassistant/integration-sdk`](https://github.com/GladysAssistant/integration-sdk-js) (`^0.16.1`), from the [official JavaScript template](https://github.com/GladysAssistant/integration-template-js).

## Install

From Gladys: **Integrations** → external integrations store → **Geocaching** → **Install**.

User documentation: [English](docs/en.md) · [Français](docs/fr.md) · [Deutsch](docs/de.md) · [Español](docs/es.md).

## Develop

```bash
npm install
npm test
npm run lint
npm run format:check
```

Edit in the browser: https://github.dev/prohand/gladys-geocaching · Open in a codespace: https://codespaces.new/prohand/gladys-geocaching

The Docker image is published by the **Release** workflow as `ghcr.io/prohand/gladys-geocaching:1.0.0`. SDK reference: [SDK README](https://github.com/GladysAssistant/integration-sdk-js#readme). Manifest and release process: [template README](https://github.com/GladysAssistant/integration-template-js#readme).

## License

[Apache-2.0](https://www.apache.org/licenses/LICENSE-2.0)
