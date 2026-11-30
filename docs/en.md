# Geocaching

Follow your [Geocaching](https://www.geocaching.com) account in Gladys: number of finds, hidden caches, favorite points, souvenirs, favorite points received, plus the geocaches and trackables (Travel Bugs, geocoins) you choose to follow. The data comes from the official Geocaching API (cloud), read once an hour by default.

## Before you start: Geocaching API access

The Geocaching API is reserved for partners approved by Geocaching HQ, as for Home Assistant:

1. Ask Geocaching HQ for API access (see the [API documentation](https://api.groundspeak.com/documentation)).
2. Create an application and note its **client ID** (consumer key) and its **client secret**.
3. Declare the **redirect URI** of Gladys in the application. Gladys chooses it: click **Connect** once (step 3 below) and read it in the logs of the integration (`Authorization requested, redirect URI: ...`), then add it to your application.

## Installation

1. In Gladys, open **Integrations**, then the external integrations store.
2. Search for **Geocaching** and click **Install**.
3. Wait for the container to start: the integration shows up in the list.

## Configuration

1. Open the **Configuration** tab of the integration.
2. Enter the **Client ID** and the **Client secret** of your application, then save.
3. Click **Connect**: sign in on geocaching.com and allow Gladys to read your account.
4. Optional: list the **tracked geocaches** (`GC1A2B3, GC4D5E6`) and **tracked trackables** (public codes `TB1A2B3`), 50 at most each, separated by commas.
5. Optional: change the **refresh interval** (in seconds, from 15 minutes to 24 hours, 1 hour by default).

The **Test the connection** button reads the account right away and shows what was found. When Geocaching refuses the connection (revoked access, expired authorization), the status says so: click **Connect** again.

## Devices

Open the **Discover** tab to add the devices:

- **Geocaching _player_**: finds, hides, favorite points to give, souvenirs, favorite points received (counters with history).
- **One device per tracked geocache**: its favorite points, and the day you found it.
- **One device per tracked trackable**: the distance travelled (km) and where it is (`GC… name` of the geocache, or `@player` holding it).

## Scenes and dashboards

**Triggers** (Integrations category of the scene editor):

- **New geocache finds**: your find count went up. Variables: player, total finds, new finds.
- **Favorite points received**: players gave favorite points to your geocaches. Variables: total received, new points.
- **Tracked geocache found**: you logged a tracked geocache as found (filter on the geocache). Variables: code, name, date.
- **Trackable moved**: a tracked trackable changed geocache or holder (filter on the trackable). Variables: location, geocache, holder, distance, missing.
- **Account disconnected**: Geocaching refused the connection, click **Connect** again. Variable: reason.

The changes are detected between two refreshes; the last data is kept in the integration volume, so a restart neither loses nor replays an event.

**Actions**:

- **Refresh the Geocaching account**: reads the account now and returns its counters.
- **Look up a geocache** (code `GC…`): name, owner, favorite points, found or not, date, link.
- **Look up a trackable** (code `TB…`): name, location, geocache, holder, distance, missing, link.

**Widget** — **Geocaching account**: finds, hides, favorite points, souvenirs and favorites received; how many tracked geocaches you found, where each trackable is, the time of the last refresh, and a **Refresh** button.

## Privacy

The integration only reads your account. The tokens stay in the Gladys configuration and are never written to the logs.

## Help

A question or a problem? Ask on the [Gladys community forum](https://community.gladysassistant.com) or open an issue on the [GitHub repository](https://github.com/prohand/gladys-geocaching/issues).
