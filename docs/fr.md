# Geocaching

Suivez votre compte [Geocaching](https://www.geocaching.com) dans Gladys : nombre de trouvailles, caches posées, points favoris, souvenirs, points favoris reçus, ainsi que les géocaches et objets voyageurs (Travel Bugs, géocoins) que vous choisissez de suivre. Les données viennent de l'API officielle Geocaching (cloud), lue une fois par heure par défaut.

## Avant de commencer : l'accès à l'API Geocaching

L'API Geocaching est réservée aux partenaires agréés par Geocaching HQ, comme pour Home Assistant :

1. Demandez un accès à l'API à Geocaching HQ (voir la [documentation de l'API](https://api.groundspeak.com/documentation)).
2. Créez une application et notez son **identifiant client** (consumer key) et son **secret client**.
3. Déclarez l'**URI de redirection** de Gladys dans l'application. C'est Gladys qui la choisit : cliquez une première fois sur **Connecter** (étape 3 ci-dessous) et lisez-la dans les logs de l'intégration (`Authorization requested, redirect URI: ...`), puis ajoutez-la à votre application.

## Installation

1. Dans Gladys, ouvrez **Intégrations**, puis le store des intégrations externes.
2. Cherchez **Geocaching** et cliquez sur **Installer**.
3. Attendez le démarrage du conteneur : l'intégration apparaît dans la liste.

## Configuration

1. Ouvrez l'onglet **Configuration** de l'intégration.
2. Saisissez l'**identifiant client** et le **secret client** de votre application, puis enregistrez.
3. Cliquez sur **Connecter** : connectez-vous sur geocaching.com et autorisez Gladys à lire votre compte.
4. Facultatif : listez les **géocaches suivies** (`GC1A2B3, GC4D5E6`) et les **objets voyageurs suivis** (codes publics `TB1A2B3`), 50 au plus chacun, séparés par des virgules.
5. Facultatif : changez l'**intervalle de rafraîchissement** (en secondes, de 15 minutes à 24 heures, 1 heure par défaut).

Le bouton **Tester la connexion** lit le compte tout de suite et affiche ce qu'il a trouvé. Quand Geocaching refuse la connexion (accès révoqué, autorisation expirée), le statut l'indique : cliquez à nouveau sur **Connecter**.

## Appareils

Ouvrez l'onglet **Découverte** pour ajouter les appareils :

- **Geocaching _joueur_** : trouvailles, caches posées, points favoris à donner, souvenirs, points favoris reçus (compteurs avec historique).
- **Un appareil par géocache suivie** : ses points favoris, et le jour où vous l'avez trouvée.
- **Un appareil par objet voyageur suivi** : la distance parcourue (km) et sa position (`GC… nom` de la géocache, ou `@joueur` qui le détient).

## Scènes et tableaux de bord

**Déclencheurs** (catégorie Intégrations de l'éditeur de scènes) :

- **Nouvelles trouvailles** : votre nombre de trouvailles a augmenté. Variables : joueur, total des trouvailles, nouvelles trouvailles.
- **Points favoris reçus** : des joueurs ont donné des points favoris à vos géocaches. Variables : total reçu, nouveaux points.
- **Géocache suivie trouvée** : vous avez enregistré une géocache suivie comme trouvée (filtre sur la géocache). Variables : code, nom, date.
- **Objet voyageur déplacé** : un objet suivi a changé de géocache ou de détenteur (filtre sur l'objet). Variables : position, géocache, détenteur, distance, disparu.
- **Compte déconnecté** : Geocaching a refusé la connexion, il faut cliquer à nouveau sur **Connecter**. Variable : raison.

Les changements sont détectés entre deux rafraîchissements ; les dernières données sont gardées dans le volume de l'intégration, si bien qu'un redémarrage ne perd ni ne rejoue aucun événement.

**Actions** :

- **Rafraîchir le compte Geocaching** : lit le compte maintenant et renvoie ses compteurs.
- **Consulter une géocache** (code `GC…`) : nom, propriétaire, points favoris, trouvée ou non, date, lien.
- **Consulter un objet voyageur** (code `TB…`) : nom, position, géocache, détenteur, distance, disparu, lien.

**Widget** — **Compte Geocaching** : trouvailles, caches posées, points favoris, souvenirs et favoris reçus ; combien de géocaches suivies vous avez trouvées, où se trouve chaque objet voyageur, l'heure du dernier rafraîchissement, et un bouton **Rafraîchir**.

## Confidentialité

L'intégration lit seulement votre compte. Les jetons restent dans la configuration de Gladys et ne sont jamais écrits dans les logs.

## Aide

Une question, un problème ? Demandez sur le [forum de la communauté Gladys](https://community.gladysassistant.com) ou ouvrez une issue sur le [dépôt GitHub](https://github.com/prohand/gladys-geocaching/issues).
