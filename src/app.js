// -----------------------------------------------------------------------------
// SDK wiring: every handler of the integration, registered on a Gladys client
// BEFORE connect(). Kept apart from index.js so the tests run it against the
// SDK's fake Gladys (test/app.test.js), handlers and lifecycle included.
// -----------------------------------------------------------------------------

import { logger } from '@gladysassistant/integration-sdk';
import { ACTIONS } from './actions.js';
import { SCENE_ACTIONS } from './scenes.js';
import { WIDGETS, refreshWidgets } from './widgets.js';

/**
 * @param {import('@gladysassistant/integration-sdk').GladysIntegration} gladys
 * @param {import('./service.js').GeocachingService} service
 */
export function registerHandlers(gladys, service) {
  // --- Discovery: Gladys asks for the list of devices --------------------------
  gladys.onScanRequest(async () => {
    await service.refresh().catch((err) => logger.warn(`Scan refresh failed: ${err.message}`));
    await service.publishDevices({ force: true });
  });

  // A created device starts empty: send it the last values right away (the SDK
  // forgets what it published for that device, so they are sent again).
  gladys.onDeviceCreated(async () => {
    await service.publishStates();
  });

  // --- OAuth: the "Connect" button of the configuration ------------------------
  gladys.onOAuthAuthorizeUrl((key, redirectUri) => service.authorizeUrl(redirectUri));
  gladys.onOAuthCallback(async (key, params) => {
    await service.handleCallback(params);
  });

  // --- Manifest actions (Configuration screen) ---------------------------------
  for (const [actionKey, handler] of Object.entries(ACTIONS)) {
    gladys.onAction(actionKey, (fields) => handler(service, { fields }));
  }

  // --- Scene actions -----------------------------------------------------------
  for (const [actionKey, handler] of Object.entries(SCENE_ACTIONS)) {
    gladys.onSceneAction(actionKey, (fields) => handler(service, { fields }));
  }

  // --- Dashboard widgets -------------------------------------------------------
  for (const [widgetKey, widget] of Object.entries(WIDGETS)) {
    gladys.onWidgetGet(widgetKey, (request) => widget.get(service, request));
    gladys.onWidgetAction(widgetKey, (actionKey, params, { settings }) =>
      widget.action(service, { actionKey, params, settings }),
    );
  }

  // --- Configuration updated by the user ---------------------------------------
  gladys.onConfigUpdated(async (newConfig) => {
    const changed = service.applyConfig(newConfig);
    if (changed.pollChanged) {
      // New interval: restart the timer (refreshes now).
      service.start();
    } else if (changed.trackedChanged || changed.credentialsChanged) {
      service.refresh().catch(() => {});
    }
    refreshWidgets(gladys);
  });

  // --- Connection lifecycle ----------------------------------------------------
  gladys.on('connected', async () => {
    try {
      service.applyConfig(await gladys.getConfig());
      // Devices of the snapshot read before the restart, until the first refresh.
      await service.publishDevices({ force: true });
      refreshWidgets(gladys);
      service.start();
    } catch (err) {
      logger.error('Post-connection initialization failed', err);
    }
  });

  gladys.on('disconnected', () => service.stop());

  gladys.handleShutdown((signal) => {
    logger.info(`Received ${signal} -> graceful shutdown`);
    service.stop();
  });
}
