// -----------------------------------------------------------------------------
// Dashboard widget (manifest `widgets`): the Geocaching account at a glance.
//
// The tiles are computed from the last snapshot rather than bound to device
// features: they work before the user creates any device. The service nudges
// the widget after every refresh (requestWidgetRefresh), the TTL only keeps
// the "updated ... ago" row fresh.
// -----------------------------------------------------------------------------

import { createLogger, WIDGET_COLORS } from '@gladysassistant/integration-sdk';
import { trackableLocation } from './geocaching.js';
import { MESSAGES } from './service.js';

const logger = createLogger({ name: 'widgets' });

export const ACCOUNT_WIDGET = 'geocaching_account';

const WIDGET_ACTIONS = { REFRESH: 'refresh' };

const TEXT = {
  WAITING: {
    en: 'Waiting for the first data from Geocaching.',
    fr: 'En attente des premières données de Geocaching.',
    de: 'Warten auf die ersten Daten von Geocaching.',
    es: 'Esperando los primeros datos de Geocaching.',
  },
  FINDS: { en: 'Finds', fr: 'Trouvailles', de: 'Funde', es: 'Hallazgos' },
  HIDES: { en: 'Hides', fr: 'Caches posées', de: 'Verstecke', es: 'Escondites' },
  FAVORITES: {
    en: 'Favorite points',
    fr: 'Points favoris',
    de: 'Favoritenpunkte',
    es: 'Puntos favoritos',
  },
  SOUVENIRS: { en: 'Souvenirs', fr: 'Souvenirs', de: 'Souvenirs', es: 'Recuerdos' },
  RECEIVED: {
    en: 'Favorites received',
    fr: 'Favoris reçus',
    de: 'Favoriten erhalten',
    es: 'Favoritos recibidos',
  },
  TRACKED_FOUND: {
    en: 'Tracked geocaches found',
    fr: 'Géocaches suivies trouvées',
    de: 'Verfolgte Caches gefunden',
    es: 'Geocachés seguidos hallados',
  },
  MISSING: { en: 'Missing', fr: 'Disparu', de: 'Vermisst', es: 'Desaparecido' },
  UNKNOWN: { en: 'Unknown', fr: 'Inconnu', de: 'Unbekannt', es: 'Desconocido' },
  UPDATED: { en: 'Updated', fr: 'Mis à jour', de: 'Aktualisiert', es: 'Actualizado' },
  LAST_REFRESH: {
    en: 'Last refresh',
    fr: 'Dernier rafraîchissement',
    de: 'Letzte Aktualisierung',
    es: 'Última actualización',
  },
  FAILED: { en: 'Failed', fr: 'Échec', de: 'Fehlgeschlagen', es: 'Error' },
  REFRESH: { en: 'Refresh', fr: 'Rafraîchir', de: 'Aktualisieren', es: 'Actualizar' },
  REFRESHED: {
    en: 'Geocaching data refreshed.',
    fr: 'Données Geocaching rafraîchies.',
    de: 'Geocaching-Daten aktualisiert.',
    es: 'Datos de Geocaching actualizados.',
  },
};

// The status rows hold 40 characters per label and per value.
const fit = (text, max = 40) => (text.length > max ? `${text.slice(0, max - 1)}…` : text);

/** "5 minutes ago", in the language of the viewer. */
export function relativeTime(isoDate, language, now = Date.now()) {
  const minutes = Math.round((Date.parse(isoDate) - now) / 60_000);
  let format;
  try {
    format = new Intl.RelativeTimeFormat(language || 'en', { numeric: 'auto' });
  } catch {
    format = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });
  }
  if (Math.abs(minutes) < 60) {
    return format.format(minutes, 'minute');
  }
  const hours = Math.round(minutes / 60);
  if (Math.abs(hours) < 48) {
    return format.format(hours, 'hour');
  }
  return format.format(Math.round(hours / 24), 'day');
}

function trackableRow(item) {
  if (item.missing) {
    return {
      label: fit(item.name || item.referenceCode),
      value: TEXT.MISSING,
      icon: 'alert-triangle',
      color: WIDGET_COLORS.DANGER,
    };
  }
  const location = trackableLocation(item);
  return {
    label: fit(item.name || item.referenceCode),
    value: location ? fit(location) : TEXT.UNKNOWN,
    icon: 'navigation',
    color: item.geocacheCode ? WIDGET_COLORS.SUCCESS : WIDGET_COLORS.INFO,
  };
}

function statusItems(service, language) {
  const { snapshot } = service;
  const items = [];
  if (snapshot.geocaches.length > 0) {
    const found = snapshot.geocaches.filter((cache) => cache.foundDate).length;
    items.push({
      label: TEXT.TRACKED_FOUND,
      value: `${found} / ${snapshot.geocaches.length}`,
      icon: 'map-pin',
      color: found === snapshot.geocaches.length ? WIDGET_COLORS.SUCCESS : WIDGET_COLORS.NEUTRAL,
    });
  }
  // Ten rows at most: keep one for the update time.
  items.push(...snapshot.trackables.slice(0, 8).map(trackableRow));
  items.push(
    service.lastError
      ? {
          label: TEXT.LAST_REFRESH,
          value: TEXT.FAILED,
          icon: 'alert-circle',
          color: WIDGET_COLORS.WARNING,
        }
      : {
          label: TEXT.UPDATED,
          value: relativeTime(snapshot.updatedAt, language, service.now()),
          icon: 'clock',
          color: WIDGET_COLORS.NEUTRAL,
        },
  );
  return items;
}

const refreshButton = {
  type: 'button',
  label: TEXT.REFRESH,
  icon: 'refresh-cw',
  style: 'secondary',
  action: { key: WIDGET_ACTIONS.REFRESH },
};

/** The widget content, in the core vocabulary. */
export function buildAccountContent(service, { language } = {}) {
  if (!service.isConfigured()) {
    return {
      ttl_seconds: 300,
      components: [{ type: 'text', variant: 'body', text: MESSAGES.NOT_CONFIGURED }],
    };
  }
  if (!service.isConnected()) {
    const text = service.authFailed ? MESSAGES.RECONNECT : MESSAGES.NOT_CONNECTED;
    return { ttl_seconds: 300, components: [{ type: 'text', variant: 'body', text }] };
  }
  if (!service.snapshot) {
    return {
      ttl_seconds: 60,
      components: [{ type: 'text', variant: 'body', text: TEXT.WAITING }, refreshButton],
    };
  }
  const { user } = service.snapshot;
  const tile = (label, value, icon) => ({ type: 'value', label, value, icon });
  return {
    ttl_seconds: 300,
    components: [
      { type: 'text', variant: 'heading', text: fit(user.username || user.referenceCode) },
      tile(TEXT.FINDS, user.findCount, 'check-circle'),
      tile(TEXT.HIDES, user.hideCount, 'archive'),
      tile(TEXT.FAVORITES, user.favoritePoints, 'heart'),
      tile(TEXT.SOUVENIRS, user.souvenirCount, 'award'),
      tile(TEXT.RECEIVED, user.awardedFavoritePoints, 'star'),
      { type: 'status', items: statusItems(service, language) },
      refreshButton,
    ],
  };
}

export const WIDGETS = {
  [ACCOUNT_WIDGET]: {
    async get(service, { language }) {
      logger.debug(`onWidgetGet <- ${ACCOUNT_WIDGET}`);
      return buildAccountContent(service, { language });
    },

    // After a successful action the core drops the cached content and every
    // open dashboard refetches it: no nudge needed.
    async action(service, { actionKey }) {
      logger.info(`onWidgetAction <- ${ACCOUNT_WIDGET}.${actionKey}`);
      if (actionKey === WIDGET_ACTIONS.REFRESH) {
        await service.refresh();
        return TEXT.REFRESHED;
      }
      throw new Error(`Unknown widget action: ${actionKey}`);
    },
  },
};

/** "Re-pull me now": after a refresh, a (re)connection or a config change. */
export function refreshWidgets(gladys) {
  for (const key of Object.keys(WIDGETS)) {
    gladys.requestWidgetRefresh(key);
  }
}
