// -----------------------------------------------------------------------------
// Entry point of the Geocaching integration for Gladys.
//
// Startup only: the handlers are registered by src/app.js BEFORE connect(),
// and the work lives in src/service.js (OAuth, refresh, states, scene events).
//
// Environment variables provided by the Gladys supervisor to the container
// (GLADYS_HOST_API_URL, GLADYS_INTEGRATION_TOKEN, GLADYS_INTEGRATION_SELECTOR)
// are read by the SDK itself: `new GladysIntegration()` is enough.
// -----------------------------------------------------------------------------

import { join } from 'node:path';
import { GladysIntegration, logger } from '@gladysassistant/integration-sdk';
import { GeocachingService } from './src/service.js';
import { createFileStore } from './src/store.js';
import { registerHandlers } from './src/app.js';
import { refreshWidgets } from './src/widgets.js';

// /data is the only writable volume of the container.
const DATA_DIR = process.env.DATA_DIR ?? '/data';

const gladys = new GladysIntegration();
const service = new GeocachingService(gladys, {
  store: createFileStore(join(DATA_DIR, 'snapshot.json')),
  onUpdate: () => refreshWidgets(gladys),
});

registerHandlers(gladys, service);

// --- Startup -----------------------------------------------------------------
logger.info('Starting the Geocaching integration...');
await service.init();
gladys.connect().catch((err) => {
  logger.error('Initial connection failed', err);
  process.exit(1);
});
