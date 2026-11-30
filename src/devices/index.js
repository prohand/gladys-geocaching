// -----------------------------------------------------------------------------
// Device registry.
//
// The devices follow the data of the Geocaching account: one account device,
// plus one device per tracked geocache and per tracked trackable. Each type
// lives in its own file and exposes:
//   - key                          : short identifier
//   - buildDevices(gladys, snapshot): the discovery payloads (0..n devices).
//     Every feature carries `name`, `min`, `max`, `read_only` and
//     `has_feedback`, even a text one (min: 0, max: 0)
//   - buildStates(gladys, snapshot) : the states to publish for those devices
//
// `snapshot` is the last data read from the API (see src/service.js).
// -----------------------------------------------------------------------------

import { account } from './account.js';
import { geocache } from './geocache.js';
import { trackable } from './trackable.js';

export const DEVICE_BLUEPRINTS = [account, geocache, trackable];

/** The discovery payload for Gladys: every device of the snapshot. */
export function buildDiscoveredDevices(gladys, snapshot) {
  return DEVICE_BLUEPRINTS.flatMap((bp) => bp.buildDevices(gladys, snapshot));
}

/** Every state of the snapshot, in the publishStates format. */
export function buildDeviceStates(gladys, snapshot) {
  return DEVICE_BLUEPRINTS.flatMap((bp) => bp.buildStates(gladys, snapshot));
}
