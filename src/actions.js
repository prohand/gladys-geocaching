// -----------------------------------------------------------------------------
// Manifest actions: buttons of the Configuration screen (manifest `actions`).
// The resolved multi-language message is displayed under the button; a thrown
// error is displayed too.
// -----------------------------------------------------------------------------

import { NotConnectedError } from './service.js';

export const ACTIONS = {
  /** Check the connection and refresh the data right away. */
  async test_connection(service) {
    try {
      const { user, geocaches, trackables } = await service.refresh();
      const counts = `${user.findCount} / ${user.hideCount}`;
      const tracked = `${geocaches.length} / ${trackables.length}`;
      return {
        en: `Connected as ${user.username}: ${counts} finds/hides, ${tracked} tracked geocaches/trackables.`,
        fr: `Connecté en tant que ${user.username} : ${counts} trouvailles/caches posées, ${tracked} géocaches/objets voyageurs suivis.`,
        de: `Verbunden als ${user.username}: ${counts} Funde/Verstecke, ${tracked} verfolgte Geocaches/Trackables.`,
        es: `Conectado como ${user.username}: ${counts} hallazgos/escondites, ${tracked} geocachés/viajeros seguidos.`,
      };
    } catch (err) {
      if (err instanceof NotConnectedError) {
        return err.localized;
      }
      throw err;
    }
  },
};
