# Geocaching

Verfolgen Sie Ihr [Geocaching](https://www.geocaching.com)-Konto in Gladys: Anzahl der Funde, versteckte Caches, Favoritenpunkte, Souvenirs, erhaltene Favoritenpunkte sowie die Geocaches und Trackables (Travel Bugs, Geocoins), die Sie verfolgen möchten. Die Daten stammen aus der offiziellen Geocaching-API (Cloud) und werden standardmäßig einmal pro Stunde gelesen.

## Vorab: Zugang zur Geocaching-API

Die Geocaching-API ist – wie bei Home Assistant – von Geocaching HQ zugelassenen Partnern vorbehalten:

1. Beantragen Sie bei Geocaching HQ einen API-Zugang (siehe [API-Dokumentation](https://api.groundspeak.com/documentation)).
2. Legen Sie eine Anwendung an und notieren Sie ihre **Client-ID** (Consumer Key) und ihr **Client-Secret**.
3. Tragen Sie die **Weiterleitungs-URI** von Gladys in der Anwendung ein. Gladys legt sie fest: Klicken Sie einmal auf **Verbinden** (Schritt 3 unten), lesen Sie sie in den Logs der Integration (`Authorization requested, redirect URI: ...`) und fügen Sie sie Ihrer Anwendung hinzu.

## Installation

1. Öffnen Sie in Gladys **Integrationen** und dann den Store der externen Integrationen.
2. Suchen Sie **Geocaching** und klicken Sie auf **Installieren**.
3. Warten Sie, bis der Container gestartet ist: Die Integration erscheint in der Liste.

## Konfiguration

1. Öffnen Sie den Reiter **Konfiguration** der Integration.
2. Geben Sie **Client-ID** und **Client-Secret** Ihrer Anwendung ein und speichern Sie.
3. Klicken Sie auf **Verbinden**: Melden Sie sich auf geocaching.com an und erlauben Sie Gladys, Ihr Konto zu lesen.
4. Optional: Listen Sie die **verfolgten Geocaches** (`GC1A2B3, GC4D5E6`) und **verfolgten Trackables** (öffentliche Codes `TB1A2B3`) auf, jeweils höchstens 50, durch Kommas getrennt.
5. Optional: Ändern Sie das **Aktualisierungsintervall** (in Sekunden, 15 Minuten bis 24 Stunden, standardmäßig 1 Stunde).

Die Schaltfläche **Verbindung testen** liest das Konto sofort und zeigt das Ergebnis an. Lehnt Geocaching die Verbindung ab (Zugriff widerrufen, Autorisierung abgelaufen), zeigt der Status dies an: Klicken Sie erneut auf **Verbinden**.

## Geräte

Öffnen Sie den Reiter **Entdecken**, um die Geräte hinzuzufügen:

- **Geocaching _Spieler_**: Funde, Verstecke, vergebbare Favoritenpunkte, Souvenirs, erhaltene Favoritenpunkte (Zähler mit Verlauf).
- **Ein Gerät pro verfolgtem Geocache**: seine Favoritenpunkte und der Tag Ihres Fundes.
- **Ein Gerät pro verfolgtem Trackable**: die zurückgelegte Strecke (km) und sein Standort (`GC… Name` des Geocaches oder `@Spieler`, der es hat).

## Szenen und Dashboards

**Auslöser** (Kategorie Integrationen im Szeneneditor):

- **Neue Geocache-Funde**: Ihre Fundanzahl ist gestiegen. Variablen: Spieler, Funde insgesamt, neue Funde.
- **Favoritenpunkte erhalten**: Spieler haben Ihren Geocaches Favoritenpunkte gegeben. Variablen: insgesamt erhalten, neue Punkte.
- **Verfolgter Geocache gefunden**: Sie haben einen verfolgten Geocache als gefunden geloggt (Filter auf den Geocache). Variablen: Code, Name, Datum.
- **Trackable bewegt**: Ein verfolgtes Trackable hat Geocache oder Besitzer gewechselt (Filter auf das Trackable). Variablen: Standort, Geocache, Besitzer, Strecke, vermisst.
- **Konto getrennt**: Geocaching hat die Verbindung abgelehnt, erneut auf **Verbinden** klicken. Variable: Grund.

Änderungen werden zwischen zwei Aktualisierungen erkannt; die letzten Daten werden im Volume der Integration gespeichert, sodass ein Neustart kein Ereignis verliert oder wiederholt.

**Aktionen**:

- **Geocaching-Konto aktualisieren**: liest das Konto sofort und gibt seine Zähler zurück.
- **Geocache abfragen** (Code `GC…`): Name, Besitzer, Favoritenpunkte, gefunden oder nicht, Datum, Link.
- **Trackable abfragen** (Code `TB…`): Name, Standort, Geocache, Besitzer, Strecke, vermisst, Link.

**Widget** — **Geocaching-Konto**: Funde, Verstecke, Favoritenpunkte, Souvenirs und erhaltene Favoriten; wie viele verfolgte Geocaches Sie gefunden haben, wo sich jedes Trackable befindet, der Zeitpunkt der letzten Aktualisierung und eine Schaltfläche **Aktualisieren**.

## Datenschutz

Die Integration liest Ihr Konto nur. Die Tokens bleiben in der Gladys-Konfiguration und werden nie in die Logs geschrieben.

## Hilfe

Eine Frage oder ein Problem? Fragen Sie im [Gladys-Community-Forum](https://community.gladysassistant.com) oder eröffnen Sie ein Issue im [GitHub-Repository](https://github.com/prohand/gladys-geocaching/issues).
