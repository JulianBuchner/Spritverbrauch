# SPEC v2 — Spritverbrauch

Verbindliche Spezifikation für v2. Sie baut auf `SPEC.md` (v1) auf:

- **Wo v2 etwas regelt, gilt v2.** Wo v2 schweigt, gilt v1 weiter.
- Ausdrücklich **unverändert gültig** aus v1: §6.2 (Referenzformat), §6.3 (Import-Semantik),
  §7 (Berechnungsregeln), §8 (Formatierung de-AT), §12 (Testdaten und Erwartungswerte).
- Ausdrücklich **ersetzt** durch v2: §1 (Ziel), §2 (Stack), §3 (Verzeichnisse), §4 (Datenmodell),
  §5 (Persistenz, nur ergänzt), §6.1 (Eigenformat), §9 (Screens), §10 (Theme), §11
  (`MetricValue`, nur Optik), §13 (Deployment), §14 (Konventionen, ergänzt).

Wenn etwas weder hier noch in v1 steht: **nachfragen statt erfinden** (siehe `CLAUDE.md`).
Die Design-Entwürfe im Canvas „Spritverbrauch v2 – UI-Entwürfe“
(<https://claude.ai/artifact/C13LL6S7gL27YBSgfp6gZY>) zeigen Richtung und Anordnung. Wo sie von
dieser SPEC abweichen (z. B. Leerzeichen zwischen Zahl und Einheit, Beispielwerte, der
Menüpunkt „Wartung“), gilt die SPEC.

---

## 1. Ziel und Umfang

v2 macht aus der App-Kopie eine eigene App im Stil der anderen Hub-Apps und bringt die
offiziellen Spritpreise am Arbeitsweg dazu.

1. **Redesign:** Hub-Look, responsive (Handy zuerst, Tablet, Desktop), Vuetify entfällt.
2. **Preise:** ein Poller im eigenen Backend speichert die offiziellen E-Control-Preise der
   Tankstellen am Arbeitsweg (nur Änderungen), die App zeigt die günstigste Tankstelle, eine
   Liste, eine Karte und Statistiken.
3. **Eintrag:** Uhrzeit, Tankstelle und Quelle (Tankstelle oder Kanister) pro Eintrag.
4. **Datenlayer:** vorbereitet für andere Antriebe; Logik und UI in v2 nur für Diesel und Benzin.

Nutzer: nur Julian, ein Konto, hinter dem Hub-Login. Fahrzeuge heute: Golf 7 Variant (2.0 TDI,
aktiv) und Golf 5 (verkauft, wird archiviert).

### Nicht in v2

- **Phase 3 – Auto-Tool:** Wartung, Service, Reifen, Werkstattbesuche, Kilometerstände bzw.
  km-Anker. Eigene SPEC später. Kein Menüpunkt, kein Platzhalter.
- **Kanister-Pool** (Kanister-Einkäufe mit unbekannter Menge/Kosten, Schätzintervalle).
- **Abschnittslogik** (Verbrauch über Abschnitte zwischen Volltankungen), **Teilbetankungen im
  UI**, **Tankvolumen**.
- **Strom, CNG, Plug-in-Hybrid in Formular und Logik.** Das Datenmodell kennt sie (§4), das UI
  bietet in v2 nur Diesel und Benzin an.
- **Preis-Benachrichtigungen** jeder Art.
- **Preis-Historie außerhalb des Arbeitswegs** (Linz/Pasching, A1, Urlaub): dort nur die
  Live-Abfrage „In meiner Nähe“ ohne Speichern.
- Automatisches Ausdünnen der Abfragepunkte, Heatmaps „wann ist es am günstigsten“
  (brauchen erst Wochen an Daten).
- Mehrere Nutzer, Mehrsprachigkeit.

---

## 2. Entscheidungen (09./10.12.2026, mit Julian abgestimmt)

| # | Entscheidung |
|---|---|
| E1 | Hub-Look wie im Canvas: dunkel zuerst, Akzent Cyan, Inter + Space Grotesk. Vuetify fliegt raus, eigene `tokens.css`. Layout wie Filmhistorie: Drawer unter 1024 px, Sidebar ab 1024 px. |
| E2 | Akzentfarbe fix (Cyan). Die Farbwahl aus v1 („Design auswählen“, Seed-Farbe) entfällt. Es bleibt Hell/Dunkel/System. |
| E3 | Charts mit ECharts statt Chart.js (wie Filmhistorie/Systemmonitor). |
| E4 | Nutzdaten bleiben im synchronisierten JSON-Dokument (offline-fähig), neu `version: 2`, Migration v1 → v2 eingebaut. Nur die Preisdaten liegen in eigenen SQLite-Tabellen. |
| E5 | Backend bleibt ohne Abhängigkeiten (`node:http` + `node:sqlite`), kein Fastify. Der Deploy braucht weiter keine `node_modules`. |
| E6 | Preisquelle ist ausschließlich die E-Control-Spritpreis-API. Es gibt keine legale Quelle mit allen Preisen (Preistransparenzverordnung § 2: nur die günstigeren Preise werden veröffentlicht). |
| E7 | Poller im Backend: alle 20 min von 05:00 bis 23:00 (Europe/Vienna), um Mittag zusätzlich 12:05, 12:15, 12:30 (genaue Zeiten §8.2). Standard-Sorte Diesel. Nur Preisänderungen werden gespeichert. |
| E8 | Tankstellen ohne Preis in einer Antwort bekommen eine **Untergrenze** („≥ x,xxx“): mindestens der höchste Preis derselben Antwort. |
| E9 | Startliste: die 17 Tankstellen und 8 Abfragepunkte aus dem Abdeckungstest vom 09.12.2026 (Anhang A). Julian mistet danach selbst aus. |
| E10 | Seltene Fahrten (Linz/Pasching, A1, Urlaub): keine Historie, nur „In meiner Nähe“ live per GPS. |
| E11 | Tankstellen-Auswahl im Eintrag **in erster Linie aus der Liste** („Meine Tankstellen“ aus den eigenen Einträgen, dann bekannte Tankstellen), GPS nur auf Knopfdruck. Vorauswahl über den Preisabgleich (bezahlter Literpreis = gespeicherter Preis zur Uhrzeit). |
| E12 | Julian trägt meist direkt an der Tankstelle ein, sonst später vom Beleg (Uhrzeit steht drauf). |
| E13 | Kanister ist keine Sorte, sondern die **Quelle** eines Eintrags (Tankstelle / Kanister). |
| E14 | Alte Einträge bleiben ohne Tankstelle und Uhrzeit (nicht mehr bekannt, kein Nachtragen). |
| E15 | Golf 5 bleibt als **archiviertes** Fahrzeug erhalten. |
| E16 | Datenlayer vorbereitet für Benzin, Diesel-Hybrid, Benzin-Hybrid, Plug-in-Hybrid und Elektro; Funktionen dafür erst, wenn ein solches Auto kommt. |
| E17 | Tankstellen-Karte (Leaflet + OpenStreetMap) mit Detailansicht: Preis bzw. Untergrenze, geöffnet, Öffnungszeiten, Zahlungsarten, Infos, Anrufen, Route, „Hier getankt“. |
| E18 | Keine Benachrichtigungen: Julian schaut vor der Fahrt in die App. |
| E19 | SPEC und `CLAUDE.md` dürfen für v2 angepasst werden (Datenbanktabellen, Migrationen). |
| E20 | Zum Schluss läuft ein Dev-Server am M3, und Julian bekommt gesagt, welchen Port er in VS Code weiterleiten muss (§13, Subtask 8). |

---

## 3. Stack

| Bereich | v2 |
|---|---|
| Framework | Vue 3 (`<script setup>`) + TypeScript strict — unverändert |
| Build | Vite — unverändert |
| UI | **eigene Komponenten**, keine UI-Bibliothek. Vuetify, `vite-plugin-vuetify`, `@material/material-color-utilities` und `@mdi/font` werden entfernt. |
| Styles | `src/styles/tokens.css` (alle Farben, Radien, Abstände als CSS-Variablen) + `src/styles/base.css` |
| Schriften | selbst gehostet über `@fontsource/inter` (400–700), `@fontsource/space-grotesk` (500–700), `@fontsource/ibm-plex-mono` (400, 500). Kein Google-Fonts-Request. |
| Icons | `lucide-vue-next` (einzeln importiert, tree-shaken) |
| State | Pinia — unverändert |
| Persistenz Client | `idb-keyval` + Sync mit dem Docstore — unverändert (§5) |
| Charts | **ECharts** (`echarts/core` mit modularen Imports: Line, Bar, Grid, Tooltip, Legend, DataZoom nach Bedarf). Chart.js, `chartjs-adapter-date-fns` entfallen; `date-fns` nur behalten, wenn noch verwendet. |
| Karte | **Leaflet** (`leaflet`), Kacheln von OpenStreetMap |
| Backend | `server/` mit `node:http` + `node:sqlite`, nur „erasable“ TypeScript (Type-Stripping von Node), **keine** npm-Abhängigkeiten |
| PWA | `vite-plugin-pwa` — unverändert |
| Tests | Vitest, jetzt auch für `server/` (inkl. `server/shared/`) |
| Lint | ESLint + Prettier — unverändert |

---

## 4. Datenmodell (Client-Dokument, `version: 2`)

Liegt in `src/domain/types.ts`. `src/domain/` bleibt pure TypeScript ohne Vue/Pinia-Imports.

```ts
// Energieträger. In v2 bieten Formular und Logik nur 'diesel' und 'petrol' an.
export type EnergyType = 'diesel' | 'petrol' | 'cng' | 'electricity'

// Antrieb. In v2 bietet das UI nur 'ice' und 'hybrid' an.
//   ice            Verbrenner
//   hybrid         Voll-/Mildhybrid ohne Stecker (tankt nur Kraftstoff)
//   plugin_hybrid  Plug-in-Hybrid (Kraftstoff + Strom)
//   electric       Elektro
export type Drivetrain = 'ice' | 'hybrid' | 'plugin_hybrid' | 'electric'

export interface Car {
  id: string                 // newId()
  name: string               // nicht leer
  position: number           // Reihenfolge, 0-basiert, lückenlos (über alle Fahrzeuge)
  isDefault: boolean         // höchstens ein Fahrzeug true; nie bei archived
  archived: boolean          // neu: archivierte Fahrzeuge (Golf 5)
  drivetrain: Drivetrain     // neu
  energyTypes: EnergyType[]  // neu: mindestens 1; [0] ist der Haupt-Energieträger.
                             // v2: immer genau 1 Element, 'diesel' oder 'petrol'
}

export type EntrySource = 'station' | 'canister'

// Momentaufnahme der Tankstelle im Eintrag. Damit bleiben Anzeige und „Meine Tankstellen“
// offline und ohne Server-Abfrage möglich.
export interface EntryStation {
  econtrolId: number | null  // E-Control-ID; null bei frei eingegebenem Namen
  name: string               // nicht leer, z. B. "Turmöl" (Anzeige: Name + Ort/Straße)
  address: string | null     // z. B. "Pachergasse 14, Steyr"
}

export interface Entry {
  id: string
  carId: string
  date: string               // 'YYYY-MM-DD', lokales Tagesdatum
  time: string | null        // neu: 'HH:MM' lokal (Europe/Vienna); null = unbekannt
  energyType: EnergyType     // neu
  source: EntrySource        // neu
  station: EntryStation | null // neu; null bei source 'canister' und bei Altbestand
  tripKm: number             // ganzzahlig, >= 0 — unverändert
  quantity: number           // umbenannt aus 'liters': Menge in der Einheit des
                             // Energieträgers (l, l, kg, kWh), >= 0, max. 3 Dezimalen
  costCents: number          // ganzzahlig, >= 0 — unverändert
  isFull: boolean            // unverändert
  countInStats: boolean      // unverändert
  note: string               // unverändert
}

export interface Settings {
  themeMode: 'light' | 'dark' | 'system'
  lastExportedAt?: string    // unverändert
  // seedColor entfällt (E2)
}

export interface Database {
  version: 2
  exportedAt: string
  settings: Settings
  cars: Car[]
  entries: Entry[]
}
```

Einheiten je Energieträger (eine Konstante in `src/domain/energy.ts`):

| EnergyType | Einheit | Anzeige-Label | E-Control `fuelType` | in v2 im UI |
|---|---|---|---|---|
| `diesel` | l | Diesel | `DIE` | ja |
| `petrol` | l | Benzin (Super 95) | `SUP` | ja |
| `cng` | kg | CNG | `GAS` | nein |
| `electricity` | kWh | Strom | — | nein |

Regeln:

- Alle Berechnungsregeln aus v1 §7 gelten unverändert; `liters` heißt jetzt `quantity`. In v2
  hat jedes Fahrzeug genau einen Energieträger, deshalb rechnen alle Kennzahlen wie in v1 über
  alle Einträge des Fahrzeugs. (Getrennte Kennzahlen je Energieträger kommen erst mit
  Plug-in-Hybriden.)
- Geld bleibt **immer** Integer-Cent. Spritpreise pro Einheit werden als **Integer-Zehntel-Cent**
  (`priceMilli`, 1,879 €/l = `1879`) gerechnet; Umrechnung aus dem E-Control-Float genau einmal
  an der Grenze: `Math.round(amount * 1000)`.
- Ein Eintrag mit `source: 'canister'` hat `station: null`. Beim Anlegen steht `countInStats`
  für Kanister-Einträge standardmäßig auf `false` (umschaltbar).
- Ein archiviertes Fahrzeug ist nie `isDefault`. Archivieren eines Standardfahrzeugs setzt
  `isDefault` dort auf `false`; die Startauswahl-Regel (v1, `docs/bugs/02`) greift dann und
  **überspringt archivierte Fahrzeuge** (`pickDefaultCarId` entsprechend anpassen). Sind alle
  Fahrzeuge archiviert, gibt es kein Standardfahrzeug (Leerzustand wie „kein Fahrzeug“).
- Kein Kilometerstand, keine Vorgänger-Beziehung (unverändert, Phase 3).

### 4.1 Migration v1 → v2

Pure Funktion `migrateV1ToV2(db: DatabaseV1): Database` in `src/domain/migrate.ts`, mit Tests.

| v1 | v2 |
|---|---|
| `version: 1` | `version: 2` |
| `Car` | + `archived: false`, `drivetrain: 'ice'`, `energyTypes: ['diesel']` |
| `Entry.liters` | `Entry.quantity` (gleicher Wert) |
| — | `Entry.time: null`, `Entry.energyType` = `energyTypes[0]` des Fahrzeugs, `Entry.source: 'station'`, `Entry.station: null` |
| `Settings.seedColor` | entfällt |
| `exportedAt`, alles andere | unverändert |

- Die Migration rät nichts: Golf 5 wird **nicht** automatisch archiviert, und sein
  Energieträger wird nicht erraten (Default `diesel`). Julian archiviert ihn danach selbst in
  der Fahrzeugverwaltung und korrigiert dort ggf. den Energieträger.
- Ändert Julian den Energieträger eines Fahrzeugs, fragt ein Dialog, ob alle bestehenden
  Einträge dieses Fahrzeugs mit umgestellt werden sollen („Ja, alle n Einträge umstellen“ /
  „Nein, nur für neue Einträge“).
- Wo migriert wird: in `src/persistence/db.ts` an **jeder** Stelle, an der ein Dokument
  hereinkommt — beim Lesen aus IndexedDB (vor dem Senden einer noch ausstehenden Änderung), im
  Body von `GET /docs/db` und im Body einer 409-Antwort — sowie beim Import eines v1-Backups.
  Ein migriertes Dokument wird danach als v2 gespeichert (normaler Speicherweg, §5).
- Testfall: die Fixture `backup-reference.json` importieren (v1-Weg) → migrieren → alle
  Summen/Durchschnitte aus v1 §12.1 bleiben exakt gleich. Die Fixture wird **nicht** verändert.

---

## 5. Persistenz und Sync (Client)

Unverändert aus v1/Hub-Sync (`src/persistence/db.ts`): IndexedDB-Key `spritverbrauch:db`,
Sync über `GET/PUT <BASE_URL>api/docs/db` mit Revision, 409 = Server gewinnt, offline = pending.

Änderungen:

- Das Dokument hat `version: 2`. Lädt der Client ein v1-Dokument (lokal oder vom Server),
  migriert er es (§4.1) und speichert es sofort.
- **Schutz vor veralteten Clients:** Ein v1-Client im Cache würde ein v2-Dokument vom Server
  ungeprüft übernehmen und mit v1-Feldern zurückschreiben. Deshalb schickt der v2-Client bei
  `PUT /docs/db` den Header `X-Client-Schema: 2`; der Server lehnt `PUT` ohne diesen Header
  (oder mit anderem Wert) mit `400 { error: "unsupported_client" }` ab. Ein v1-Client wertet das
  als „offline“ und versucht es später wieder — er überschreibt also nichts, bis er sich
  aktualisiert hat. Der v2-Client behandelt `400` **nicht** als offline, sondern zeigt die
  Snackbar „Diese App-Version ist veraltet – bitte neu laden“ (für den Fall, dass der Server
  irgendwann ein höheres Schema verlangt).
- Der debounced Speicherweg für Settings bleibt (Theme-Umschalter), auch wenn der Farbwähler
  entfällt.

---

## 6. JSON-Formate

### 6.1 Eigenformat

Genau `Database` aus §4 mit `version: 2`. Export schreibt immer v2.

Import erkennt:

1. `version: 2` → direkt (Validierung aller neuen Felder, deutsche Fehlermeldungen wie v1)
2. `version: 1` → v1-Parser (bestehend) + `migrateV1ToV2`
3. kein `version`, aber `fuelEntries` → Referenzformat (v1 §6.2) + `migrateV1ToV2`

Import ersetzt weiterhin alles (v1 §6.3), Bestätigungs- und Ergebnisdialog unverändert.

### 6.2 Referenzformat

Unverändert (v1 §6.2), danach `migrateV1ToV2`.

---

## 7. Berechnungen (Ergänzungen zu v1 §7)

Alle neuen Rechenfunktionen sind pure Funktionen in `src/domain/` (Client) bzw. `server/` /
`server/shared/` (Preislogik) und haben Tests.

### 7.1 Bezahlter Preis pro Einheit

```
paidMilli = round(costCents * 10 / quantity)        quantity === 0 -> null
```

Anzeige wie v1 `€/l` (3 Dezimalen). `paidMilli` dient nur dem Vergleich mit E-Control-Preisen.

### 7.2 Zeitpunkt eines Eintrags

`entryInstant(date, time)` → Zeitpunkt in Europe/Vienna (Sommerzeit beachten). Ist `time`
`null`, gibt es keinen Zeitpunkt (`null`) und damit keinen Preisvergleich.

### 7.3 Preis einer Tankstelle zu einem Zeitpunkt

Aus der Preis-Historie (`price_changes`, §8.3): der letzte Eintrag mit `validFrom <= t`, aber
nur, wenn dieser Preis bis nahe an `t` bestätigt war: `t <= lastSeenAt + 60 min`. Sonst `null`
(unbekannt). Hintergrund: Steigt der Preis einer Tankstelle, fällt sie oft aus den günstigsten 5
und ihr neuer Preis wird nie gesehen; ohne diese Grenze bliebe ihr alter, niedriger Preis ewig
„gültig“ und alle Vergleiche würden zu niedrig. Liegt `t` vor dem ersten bekannten Eintrag: `null`.

### 7.4 Bestpreis zu einem Zeitpunkt

Minimum von 7.3 über alle **Arbeitsweg-Tankstellen** (§8.3, `route_stations`) zum Zeitpunkt `t`.
`null`, wenn keine einen Preis hat.

### 7.5 Preisabgleich (Vorauswahl der Tankstelle)

Für einen Eintrag mit Zeitpunkt `t` und `paidMilli`: alle bekannten Tankstellen mit
`|priceAt(t) − paidMilli| <= 1` (1 Zehntel-Cent Rundungstoleranz).

- genau eine → wird vorausgewählt, Hinweis „passt zu deinem Literpreis“
- mehrere → als Vorschlags-Chips „Passt: A, B“ über der Auswahl, keine Vorauswahl
- keine → nichts

Als **Wahl des Nutzers** gilt: eine in der Tankstellen-Auswahl angetippte Tankstelle, eine über
`?station=` mitgegebene und die gespeicherte Tankstelle eines bearbeiteten Eintrags. Diese wird
**nie** überschrieben. Ein eindeutiger Preisabgleich ersetzt nur die automatische Vorauswahl
„zuletzt verwendet“.

### 7.6 Abweichung vom Bestpreis

```
diffMilli = paidMilli − bestPriceAt(t)
```

Anzeige in Cent mit einer Dezimale: `diffMilli > 0` → `+3,0 ct` (Farbe `--warn`);
`diffMilli === 0` → „Bestpreis“ (Farbe `--good`); `diffMilli < 0` → `−0,5 ct` (Farbe `--good`;
möglich, wenn abseits des Arbeitswegs oder mit Rabatt günstiger getankt wurde). Ohne Zeitpunkt
oder Bestpreis: `–`.

**Mehrkosten** (Statistik §9.6) ohne Floats: `qMl = round(quantity * 1000)` (Milliliter, ganzzahlig),
dann `extraCents = round( Σ max(diffMilli, 0) × qMl / 10000 )`. Gerundet wird einmal am Ende.

### 7.7 Stamm-Tankstelle

Die Tankstelle (Schlüssel: `econtrolId`, sonst normalisierter Name) mit den meisten Einträgen in
den letzten 365 Tagen über alle Fahrzeuge; bei Gleichstand die zuletzt genutzte. Keine, wenn es
keinen Eintrag mit Tankstelle gibt.

### 7.8 Übliche Tankmenge

Median von `quantity` der letzten 10 Einträge des aktiven Fahrzeugs mit `source: 'station'` und
`quantity > 0`. Dient nur der Ersparnis-Angabe auf der Preise-Seite (§9.5).

---

## 8. Preisdaten (Backend)

### 8.1 Quelle: E-Control-Spritpreis-API

- Basis: `https://api.e-control.at/sprit/1.0`, kein API-Key, keine offiziellen
  Nutzungsbedingungen. Die Preise sind nur für die private Nutzung hinter dem Hub-Login; sie
  werden **nicht** weiterveröffentlicht.
- Verwendet wird nur
  `GET /search/gas-stations/by-address?latitude=<lat>&longitude=<lon>&fuelType=DIE&includeClosed=true`.
  Antwort: die **10 nächsten** Tankstellen; nur die **günstigsten 5** (bei Gleichstand auch
  mehr) haben einen Preis, die übrigen haben `prices: []`.
- Es gibt **keine** Abfrage einer Tankstelle per ID. Eine bestimmte Tankstelle bekommt man nur,
  indem man einen Ort abfragt und die Antwort nach ihrer `id` filtert.
- Felder je Tankstelle (Stand 12/2026, beim Umsetzen gegen eine echte Antwort prüfen):
  `id`, `name`, `location { address, postalCode, city, latitude, longitude }`,
  `contact { telephone, mail, website }`, `openingHours [{ day, label, order, from, to }]`
  (`day` u. a. `MO`…`SO`, `FE` = Feiertag), `offerInformation { service, selfService, unattended }`,
  `paymentMethods { cash, debitCard, creditCard, others }`,
  `paymentArrangements { cooperative, clubCard }`, `position`, `open`, `distance`,
  `prices [{ fuelType, amount, label }]`.
- Gesetzlicher Rahmen (für Texte in der App): Preiserhöhungen nur einmal täglich um 12:00,
  Senkungen jederzeit (Spritpreisverordnung, gültig bis Ende 2028); Meldung an E-Control
  innerhalb von 30 min.

### 8.2 Poller

Läuft **im bestehenden Backend-Prozess** (`server/index.ts` startet ihn), kein eigener Dienst.

| Einstellung | Env | Default |
|---|---|---|
| ein/aus | `POLLER` | `off` (Produktion setzt `on`) |
| Pause zwischen Anfragen eines Laufs | — | 2 s |
| Timeout je Anfrage | — | 10 s |

**Laufzeiten** (Europe/Vienna, fest, eine Konstante): jede volle 20. Minute (`:00`, `:20`, `:40`)
von 05:00 bis einschließlich 23:00, **außer** 12:00 und 12:20; stattdessen 12:05, 12:15 und
12:30. Damit liegen zwischen zwei Läufen immer mindestens 10 Minuten. Verpasste Läufe (Server
war aus) werden nicht nachgeholt; nach dem Start läuft der nächste planmäßige Lauf.

Ablauf eines Laufs:

1. Für jeden **aktiven** Abfragepunkt (`query_points`) eine Anfrage `by-address`, `fuelType=DIE`.
   (Die Sorten-Liste ist eine Konstante `POLLED_FUEL_TYPES = ['DIE']`; weitere Sorten = weitere
   Anfragen je Punkt.)
2. Antwort `[]` (kommt um 12:00 vor) → als „leer“ zählen und **ignorieren**, nichts schreiben.
   Enthält eine Antwort **keinen einzigen** Preis, wird ebenfalls keine Untergrenze daraus
   abgeleitet.
3. Sonst je Tankstelle der Antwort:
   - `stations` anlegen bzw. aktualisieren (Stammdaten; `details_json` nur bei Änderung neu
     schreiben; `last_seen_at`, `open`, `open_seen_at` immer).
   - **mit Preis:** `priceMilli = Math.round(amount * 1000)`. Weicht er vom letzten Eintrag in
     `price_changes` für (Tankstelle, Sorte) ab oder gibt es keinen → neue Zeile mit
     `valid_from` = Zeitpunkt der Antwort. `current_prices.price_milli/price_seen_at` setzen.
     Ist der Preis gleich dem letzten, nur `price_changes.last_seen_at` dieser Zeile
     aktualisieren.
   - **ohne Preis:** Untergrenze = höchster `priceMilli` derselben Antwort (E8). Über alle
     Antworten **eines** Laufs gilt die höchste Untergrenze je Tankstelle. Hat dieselbe
     Tankstelle im selben Lauf von einem anderen Abfragepunkt einen **exakten** Preis bekommen,
     wird **keine** Untergrenze geschrieben. Sonst am Ende des Laufs in
     `current_prices.min_price_milli/min_seen_at` schreiben. Untergrenzen haben **keine**
     Historie.
4. Lauf in `poll_runs` protokollieren (Anfragen, erfolgreiche, leere, gesehene Tankstellen,
   geänderte Preise, Fehlertext).
5. Fehler (Netz, HTTP ≠ 200, ungültiges JSON) einer Anfrage: protokollieren, mit dem nächsten
   Punkt weitermachen. Schlagen **alle** Anfragen dreier aufeinanderfolgender Läufe fehl, wird
   das Intervall bis zum nächsten Erfolg verdoppelt (höchstens 2 h).

Zusätzlich: npm-Skript `poll:once` führt genau einen Lauf aus (gleicher Code, ohne Fenster),
z. B. um eine Dev-Datenbank zu füllen.

Die Verarbeitung (Antwort → Zeilen) ist eine pure Funktion mit Tests, mit echten
Beispielantworten als Fixtures in `server/__fixtures__/` (keine Netzwerkzugriffe in Tests).

### 8.3 Tabellen (SQLite, dieselbe Datei wie der Docstore)

Schema-Versionierung über `PRAGMA user_version`, Migrationen als einfache, nummerierte
SQL-Blöcke in `server/schema.ts`, beim Start ausgeführt. Die bestehende Tabelle `docs` bleibt
unverändert. Zeiten als ISO-8601 in UTC.

```sql
CREATE TABLE stations (
  id            INTEGER PRIMARY KEY,   -- E-Control-ID
  name          TEXT NOT NULL,
  address       TEXT,
  postal_code   TEXT,
  city          TEXT,
  lat           REAL NOT NULL,
  lon           REAL NOT NULL,
  details_json  TEXT NOT NULL,         -- contact, openingHours, offerInformation,
                                       -- paymentMethods, paymentArrangements (Original-JSON)
  open          INTEGER,               -- 0/1 aus der letzten Antwort
  open_seen_at  TEXT,
  first_seen_at TEXT NOT NULL,
  last_seen_at  TEXT NOT NULL
);

CREATE TABLE route_stations (          -- Tankstellen am Arbeitsweg
  station_id INTEGER PRIMARY KEY,      -- E-Control-ID (muss in stations noch nicht existieren)
  added_at   TEXT NOT NULL
);

CREATE TABLE query_points (
  id         INTEGER PRIMARY KEY,
  label      TEXT NOT NULL,
  lat        REAL NOT NULL,
  lon        REAL NOT NULL,
  active     INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL
);

CREATE TABLE price_changes (           -- nur exakte Preise, nur bei Änderung
  station_id  INTEGER NOT NULL,
  fuel_type   TEXT NOT NULL,           -- 'DIE' | 'SUP' | 'GAS'
  price_milli  INTEGER NOT NULL,       -- 1879 = 1,879 €
  valid_from   TEXT NOT NULL,          -- erster Lauf mit diesem Preis
  last_seen_at TEXT NOT NULL,          -- letzter Lauf, der diesen Preis noch gezeigt hat
  PRIMARY KEY (station_id, fuel_type, valid_from)
);

CREATE TABLE current_prices (          -- aktueller Wissensstand je Tankstelle und Sorte
  station_id      INTEGER NOT NULL,
  fuel_type       TEXT NOT NULL,
  price_milli     INTEGER,             -- zuletzt gesehener exakter Preis
  price_seen_at   TEXT,
  min_price_milli INTEGER,             -- zuletzt gesehene Untergrenze
  min_seen_at     TEXT,
  PRIMARY KEY (station_id, fuel_type)
);

CREATE TABLE poll_runs (
  id             INTEGER PRIMARY KEY,
  started_at     TEXT NOT NULL,
  finished_at    TEXT,
  requests       INTEGER NOT NULL,
  ok_requests    INTEGER NOT NULL,
  empty_requests INTEGER NOT NULL,
  stations_seen  INTEGER NOT NULL,
  price_changes  INTEGER NOT NULL,
  error          TEXT
);
```

Seed: die 8 Abfragepunkte und die 17 Arbeitsweg-Tankstellen aus Anhang A werden in
**Schema-Migration 1** eingefügt (einmalig; löscht Julian später alle Punkte, kommen sie nicht
wieder).

Anzeigeregel „aktueller Preis“ (pure Funktion, in `server/shared/`):

- `price_seen_at` neuer als `min_seen_at` (oder keine Untergrenze) → **exakter Preis**.
- sonst → **Untergrenze** „≥ x,xxx“, darunter klein „zuletzt exakt y,yyy (Zeit)“, falls bekannt.
- nichts von beiden → „kein Preis bekannt“.
- „seit“-Angabe bei exakten Preisen: `valid_from` der letzten Änderung.

### 8.4 HTTP-API

Alle Pfade hinter dem Hub unter `<BASE_URL>api/…` (der Hub entfernt das Präfix, wie bei
`/docs`). JSON, `Cache-Control: no-store`. Request- und Response-Typen in
`server/shared/api.ts` (nur Typen, „erasable“), von Client und Server importiert.

| Methode und Pfad | Zweck |
|---|---|
| `GET /prices/current?fuel=DIE` | alle Tankstellen mit Stammdaten, Details, Arbeitsweg-Flag, aktuellem Preis bzw. Untergrenze nach der Anzeigeregel, `validFrom` und Vorgängerpreis (für „−2,0 ct“); dazu `asOf` (Ende des letzten erfolgreichen Laufs) |
| `GET /prices/changes?fuel=DIE&from=<ISO>&to=<ISO>` | Zeilen aus `price_changes` (inkl. `lastSeenAt`) im Zeitraum, plus je Tankstelle die letzte Zeile **vor** `from` (damit 7.3 am Anfang des Zeitraums rechnen kann) |
| `GET /stations` | alle bekannten Tankstellen (Stammdaten + Details, ohne Preise) |
| `GET /nearby?lat=<lat>&lon=<lon>&fuel=DIE` | Live-Weiterleitung an E-Control `by-address`. **Speichert nichts** in der Datenbank (E10). Koordinaten auf 3 Nachkommastellen gerundet (~100 m); dieselbe gerundete Abfrage wird 60 s lang aus einem Zwischenspeicher im Arbeitsspeicher beantwortet; insgesamt höchstens eine Anfrage an E-Control alle 10 s (sonst `429 { error: "too_many_requests" }`). |
| `GET /poller/status` | letzte 20 Läufe, aktive Einstellungen, Anzahl Tankstellen mit aktuellem Preis |
| `GET /route-stations` · `PUT /route-stations/:id` · `DELETE /route-stations/:id` | Arbeitsweg-Liste pflegen. `PUT` mit Body `{ name, lat, lon }` (der Server kennt eine Tankstelle aus „In meiner Nähe“ sonst nicht). Hat sie keinen aktiven Abfragepunkt in < 1 km Entfernung, wird einer an ihren Koordinaten angelegt (Bezeichnung = Name). |
| `GET /query-points` · `POST /query-points` · `PATCH /query-points/:id` · `DELETE /query-points/:id` | Abfragepunkte pflegen (`label`, `lat`, `lon`, `active`) |

Fehler: `400 { error }` bei ungültigen Parametern, `404 { error: "not_found" }`,
`502 { error: "upstream" }` wenn E-Control bei `/nearby` nicht antwortet.

---

## 9. Screens

### 9.0 Navigation und Shell

**Routen**

| Route | Seite | Ebene (Navigationsmodell) |
|---|---|---|
| `/` | Übersicht (aktives Fahrzeug) | Startseite |
| `/?car=<id>` | Übersicht mit anderem Fahrzeug | Startseite |
| `/log` | Tankbuch | Unterseite |
| `/prices` (`?view=map`) | Preise am Arbeitsweg | Unterseite |
| `/stats` | Statistik | Unterseite |
| `/cars` | Fahrzeuge | Unterseite |
| `/settings` | Einstellungen | Unterseite |
| `/entry/new` (`?station=<econtrolId>`) | Eintrag anlegen | Unterseite |
| `/entry/:id` | Eintrag bearbeiten | Unterseite |
| `/graph` → `/stats`, `/appearance` → `/settings` | Weiterleitungen (alte Lesezeichen) | — |

Das Navigationsmodell aus `docs/bugs/02-zurueck-navigation.md` („Soll-Verhalten“) und
`src/navigation/rules.ts` bleibt verbindlich: höchstens Startseite → anderes Fahrzeug →
**eine** Unterseite → **ein** Overlay. Die bestehenden Regeln und Testfälle bleiben; ergänzt wird:

- **Unterseiten-Eintrag mit Query:** `page` enthält Pfad **und** Query (`/prices?view=map`,
  `/entry/new?station=4189`); `useAppHistory` und `HistoryEntry` geben die Query weiter.
- **Liste | Karte** ersetzt den Unterseiten-Eintrag (kein zusätzlicher Verlaufseintrag).
- Wechsel zwischen Unterseiten über Sidebar/Drawer **ersetzt** die Unterseite (`openPage`,
  wie bisher). Der Menüpunkt **Übersicht** verlässt die Unterseite (`leavePage`).
- **Fahrzeugwechsel** im Umschalter folgt der bestehenden Regel `selectCar`: Ebene 2 ändert
  sich, eine offene Unterseite bleibt offen und zeigt danach das gewählte Fahrzeug.
- **Archivierte Fahrzeuge** öffnet man aus `/cars`: Tippen auf ein archiviertes Fahrzeug =
  `selectCar(id)` und danach `openPage('/log')`. Der Umschalter zeigt dann zusätzlich dieses
  archivierte Fahrzeug als aktiv (gekennzeichnet „archiviert“).
- **Höchstens ein Overlay:** Folge-Schritte innerhalb eines Overlays (z. B. „Andere Tankstelle
  eingeben“ in der Tankstellen-Auswahl, die Energieträger-Rückfrage im Fahrzeug-Dialog) sind
  Ansichten **im selben** Overlay, kein zweites Overlay.
- Neue Overlays: Tankstellen-Auswahl, Tankstellen-Details (Blatt/Panel), Bestätigungsdialoge.
- **Kopfzeile unter 1024 px:** Übersicht, Tankbuch, Preise, Statistik, Fahrzeuge und
  Einstellungen zeigen den Menü-Knopf; das Eintragsformular zeigt den Zurück-Pfeil. Android-
  Zurück verhält sich überall nach dem Modell (Unterseite → Übersicht).

**Shell (wie Filmhistorie/Notenarchiv)**

- **≥ 1024 px:** feste Sidebar links (232 px), Inhalt rechts, max. Inhaltsbreite 1120 px.
- **< 1024 px:** Kopfzeile (56 px) mit Menü-Knopf, Seitentitel und seitenbezogener Aktion;
  Navigation als Overlay-Drawer.
- Sidebar/Drawer, von oben: App-Name mit Logo · **Fahrzeug-Umschalter** (nur nicht archivierte
  Fahrzeuge; ein Fahrzeug → nur Anzeige) · Übersicht · Tankbuch · Preise am Arbeitsweg ·
  Statistik · Fahrzeuge · unten abgesetzt Einstellungen. Aktiver Punkt: `--accent-soft`
  Hintergrund, Text/Icon in `--accent-text`.
- **„Tanken eintragen“:** am Handy als FAB (unten rechts, mit Text „Tanken“) auf Übersicht und
  Tankbuch; ab 1024 px als Knopf im Seitenkopf. Listen haben unten genug Abstand, damit der
  FAB nichts verdeckt.
- Fehlerkarte mit „Erneut versuchen“ statt leerer Seiten; Lade-Skelette statt Spinner.
- Snackbar unten (Text + optionale Aktion), z. B. „Eintrag gelöscht · Widerrufen“ (6 s).
- Keine horizontale Scrollleiste bei 375 px Breite auf keiner Route.

### 9.1 Übersicht (`/`)

Entspricht dem Canvas-Artboard „Desktop – Übersicht“ **ohne** die Wartungs-Karte (Phase 3).

1. Seitenkopf: Titel „Übersicht“, darunter Fahrzeugname; rechts (≥ 1024 px) „Tanken eintragen“.
2. **Kennzahlen** (4 Kacheln, umbrechend): Ø Verbrauch (l/100 km), Kosten pro 100 km, Ø €/l,
   Gefahren gesamt (km) mit Gesamtkosten als Unterzeile. Werte und Regeln exakt wie v1 §7
   (Summen über alle, Durchschnitte über `countInStats`), Stichprobenhinweis wie v1.
3. **Günstigste am Arbeitsweg** (Karte): die 4 günstigsten Arbeitsweg-Tankstellen nach der
   Anzeigeregel (§8.3), je Zeile Rang, Name, Ort/Straße, Änderung seit dem Vorgängerpreis
   (`−2,0 ct`), „seit hh:mm“, Preis; darunter der 12-Uhr-Hinweis (§9.5) und „Stand hh:mm ·
   E-Control“. Link „Alle Preise“ → `/prices`.
4. **Letzte Tankvorgänge** (Tabelle, ab 640 px; darunter Karten): die letzten 5 Einträge des
   Fahrzeugs: Datum + Uhrzeit, Tankstelle (oder „Kanister“, oder `–`), Menge, €/l, Betrag,
   l/100 km, ggü. Bestpreis (§7.6). Link „Zum Tankbuch“.
5. Leerzustände wie v1 (kein Fahrzeug / keine Einträge). Ohne Preisdaten: Hinweis „Noch keine
   Preisdaten – der Poller sammelt ab dem ersten Lauf.“

### 9.2 Tankbuch (`/log`)

Alle Einträge des aktiven Fahrzeugs, Sortierung wie v1 §9.2 (absteigend, stabil). Oben die
v1-Gesamtkachel (Summen + Durchschnitte + Stichprobenhinweis).

Eintragskarte (max. Inhaltsbreite 760 px, ab 1024 px zweispaltiges Raster):

```
Mo, 7. Dezember · 07:12                       [Marker]  ⋮
OMV · Haagerstraße 38a, Steyr            (oder „Kanister“, Altbestand: nichts)
915 km          48,62 l          74,34 €
5,31 l/100km    8,12 €/100km     1,529 €/l      +3,0 ct ggü. Bestpreis
```

Marker, ⋮-Menü (Bearbeiten, Löschen mit Widerrufen), Leerzustände wie v1. Die Zeile
„ggü. Bestpreis“ nur, wenn §7.6 einen Wert liefert.

### 9.3 Eintrag (`/entry/new`, `/entry/:id`)

Entspricht dem Artboard „Handy – Tanken eintragen“. Felder in dieser Reihenfolge:

1. **Fahrzeug** — nur sichtbar, wenn es mehr als ein nicht archiviertes Fahrzeug gibt;
   vorbelegt mit dem aktiven.
2. **Datum** und **Uhrzeit** nebeneinander. Neu: Datum heute, Uhrzeit jetzt (`HH:MM`). Uhrzeit
   ist löschbar (dann `null`). Bearbeiten eines Altbestand-Eintrags: Uhrzeit leer.
3. **Quelle** — Segmentschalter `Tankstelle | Kanister`. Kanister blendet die Tankstelle aus und
   setzt `countInStats` beim Wechsel einmalig auf aus (umschaltbar, gleiche Logik wie v1-Vorschlag).
4. **Tankstelle** (nur bei Quelle Tankstelle) — Auswahlfeld mit Name und Adresse; öffnet die
   Tankstellen-Auswahl (§9.4). Vorauswahl bei neuen Einträgen: die zuletzt verwendete
   Tankstelle; sobald Menge und Betrag gültig sind und es eine Uhrzeit gibt, gilt §7.5.
   Darunter die Vorschlags-Chips aus §7.5 bzw. die zuletzt genutzten 3 Tankstellen.
   `?station=<econtrolId>` (von „Hier getankt“) wählt diese Tankstelle vor.
5. **Sorte** — nur sichtbar, wenn das Fahrzeug mehr als einen Energieträger hat (in v2 nie);
   sonst gilt `energyTypes[0]`.
6. **Gefahrene km**, **Menge** (Label mit Einheit, z. B. „Liter“), **Betrag €** — Validierung und
   0-Wert-Regel wie v1 §9.3. Am Handy drei Felder nebeneinander, Zahlen in Space Grotesk.
7. **Vollgetankt**, **In Statistik aufnehmen** — Schalter, Defaults wie v1.
8. **Notiz** — optional.
9. **Berechnet** (nur Anzeige): bezahlt pro Einheit (§7.1); „Gemeldet bei E-Control (hh:mm)“ mit
   dem Preis der gewählten Tankstelle zu diesem Zeitpunkt (§7.3) und der Differenz in ct bzw.
   „passt“, oder Untergrenze, oder „kein Preis bekannt“; Verbrauch dieser Füllung.
10. **Speichern** — unten angeheftet, erster Klick speichert (v1-Regel).

### 9.4 Tankstellen-Auswahl (Overlay)

Am Handy Blatt von unten (volle Höhe), ab 1024 px Dialog (480 px).

- Suchfeld oben (Name, Straße, Ort; ohne Groß-/Kleinschreibung, Umlaute tolerant).
- Abschnitt **Meine Tankstellen**: aus den eigenen Einträgen (alle Fahrzeuge), sortiert nach
  Anzahl, dann zuletzt genutzt; je Zeile Name, Adresse, „n× getankt“, aktueller Preis falls bekannt.
- Abschnitt **Am Arbeitsweg**: Arbeitsweg-Tankstellen, die nicht schon oben stehen.
- Bei Suchtext zusätzlich **Weitere bekannte**: alle übrigen aus `GET /stations`.
- Knopf **In meiner Nähe** (Standort-Symbol): fragt den Standort ab, ruft `/nearby`, zeigt die
  Treffer als eigenen Abschnitt „In der Nähe (live)“ mit Entfernung. Standort verweigert →
  Hinweis, Liste bleibt nutzbar.
- Knopf **Andere Tankstelle eingeben**: wechselt **im selben Overlay** zu zwei Feldern, freier
  Name (+ optional Adresse) → `econtrolId: null`.
- Auswahl schreibt die Momentaufnahme `EntryStation` und schließt das Overlay. Eine neu
  gewählte Tankstelle steht damit beim nächsten Mal in „Meine Tankstellen“ (keine eigene Liste).

### 9.5 Preise am Arbeitsweg (`/prices`)

Entspricht den Artboards „Handy – Preise am Arbeitsweg“ und „Handy – Tankstellen-Karte“.

- Kopf: Titel; Sorte als Text („Diesel“; ein Sorten-Schalter erscheint erst, wenn ein **nicht
  archiviertes** Fahrzeug einen anderen Energieträger hat **und** der Poller diese Sorte abfragt); Umschalter **Liste | Karte** (in der URL: `?view=map`);
  Knopf **In meiner Nähe**.
- **Hero-Karte „Jetzt am günstigsten“**: günstigste Arbeitsweg-Tankstelle mit exaktem Preis,
  „gesenkt/erhöht um hh:mm“, Treppen-Verlauf des heutigen Tages (ECharts, Stufenlinie, dazu
  gestrichelt der Tagesverlauf der Stamm-Tankstelle), darunter „x,x ct unter deiner
  Stamm-Tankstelle · ≈ y,yy € bei z l“ (z = §7.8; entfällt ohne Stamm-Tankstelle oder Menge).
- **Liste** aller Arbeitsweg-Tankstellen: zuerst exakte Preise aufsteigend, dann Untergrenzen
  aufsteigend, dann „kein Preis“. Je Zeile Name (+ Badge „Stamm“), Ort/Straße, „seit hh:mm“
  bzw. „seit gestern“, Änderung zum Vorgängerpreis (`−1,0` grün, `+2,0` orange, `±0` grau),
  Preis bzw. `≥ x,xxx` (gedimmt). Geschlossen (letztes `open = 0`, höchstens 60 min alt):
  gedimmt mit „geschlossen“.
- **12-Uhr-Hinweis** (Uhr-Icon): vor 12:00 „Bis heute 12:00 kann es nur billiger werden.“,
  ab 12:00 „Bis morgen 12:00 kann es nur billiger werden.“
- Fuß: „Stand hh:mm · Quelle: E-Control“. Ist der letzte erfolgreiche Lauf älter als 2 h:
  Warnhinweis mit Zeitpunkt.
- **Karte (Leaflet):** OSM-Kacheln `https://tile.openstreetmap.org/{z}/{x}/{y}.png`,
  Namensnennung „© OpenStreetMap-Mitwirkende“ sichtbar; im dunklen Theme die Kachelebene per
  CSS-Filter abdunkeln (`invert(1) hue-rotate(180deg) brightness(.95) contrast(.9)`), Pins
  nicht. Kacheln werden **nicht** vom Service Worker zwischengespeichert. Pins sind Preis-Pillen:
  günstigste(r) Preis(e) in `--accent` mit `--on-accent`, andere grau, Untergrenzen gestrichelt
  mit „≥“, ausgewählte mit Ring. Startausschnitt: alle Arbeitsweg-Tankstellen.
- **Details** (Overlay; Handy: Blatt von unten über der Karte bzw. Liste; ≥ 1280 px: eigene
  mittlere Spalte zwischen Liste und Karte; 1024–1279 px: Panel über der Karte): Name, Adresse,
  Preis bzw. Untergrenze mit Stand, Badge geöffnet/geschlossen, aufklappbare Öffnungszeiten
  (Tage in Wochenreihenfolge, `FE` als „Feiertag“), Zahlungsarten als Chips (Bargeld,
  Bankomatkarte, Kreditkarte, `others` als Text), Infos (Bedienung, Selbstbedienung,
  Automat), Kontakt. Knöpfe: **Anrufen** (`tel:`), **Route**
  (`https://www.google.com/maps/dir/?api=1&destination=<lat>,<lon>`), **Hier getankt**
  (→ `/entry/new?station=<id>`). Dazu ein kleiner Preisverlauf der letzten 30 Tage
  (Stufenlinie), wenn Historie vorhanden.
- **In meiner Nähe:** Treffer erscheinen als eigener Abschnitt bzw. als eigene Pins mit
  Kennzeichnung „live“; nichts davon wird gespeichert.

### 9.6 Statistik (`/stats`)

ECharts, Zeitraum-Chips: 12 Monate · dieses Jahr · Gesamt.

1. **Verlauf** — die sechs Metriken aus v1 §9.4 (Metrik-Auswahl), Regeln unverändert
   (Rohmetriken alle Einträge, abgeleitete nur `countInStats`, Lücken statt Nullen, Datumsachse).
2. **Wo ich tanke** — Balken je Tankstelle: Anzahl Tankungen und Menge (Umschalter); Einträge
   ohne Tankstelle werden nicht gezeigt, aber als „n Einträge ohne Tankstelle“ genannt.
3. **Preisverlauf am Arbeitsweg** — Stufenlinien aus `price_changes`, standardmäßig die
   Stamm-Tankstelle und die 3 im Zeitraum am häufigsten günstigsten; Auswahl per Legende.
4. **Bezahlt vs. Bestpreis** — je Eintrag mit Zeitpunkt die Differenz in ct (§7.6) als Balken,
   dazu die Summe „Mehrkosten ggü. Bestpreis: x,xx €“ (= Σ diffMilli × quantity, in Cent
   gerundet). Nur Einträge, für die §7.6 einen Wert hat; sonst Leerzustand mit Erklärung.

Chart-Farben kommen aus den CSS-Variablen (beim Start und bei jedem Theme-Wechsel gelesen).
ECharts zeichnet auf Canvas: Farben, die `color-mix()` enthalten, vorher in `rgba()` umrechnen.
Jeder Chart hat eine textliche Zusammenfassung für Screenreader.

### 9.7 Fahrzeuge (`/cars`)

Liste wie v1 §9.5, zusätzlich Abschnitt **Archiviert** (eingeklappt, mit Anzahl). Dialog
„Fahrzeug bearbeiten“: Name, **Antrieb** (Verbrenner, Hybrid), **Energieträger** (Diesel,
Benzin), Standardfahrzeug, **Archiviert**. Energieträger-Änderung → Rückfrage aus §4.1, als
zweiter Schritt **im selben Dialog**.
Archivierte Fahrzeuge: nicht im Umschalter, nicht im Formular; ihr Tankbuch und ihre Statistik
öffnen sich über die Fahrzeugliste. Löschen wie v1 (mit Bestätigung).

### 9.8 Einstellungen (`/settings`)

1. **Darstellung:** Hell · Dunkel · System (Segmentschalter).
2. **Daten:** Export (v2), Import (v1/v2/Referenz), App-Version, Anzahl Fahrzeuge/Einträge. Der
   v1-Hinweis „Export ist das einzige Backup“ entfällt (Server-Sync + Server-Backups); stattdessen
   „Zuletzt exportiert: …“.
3. **Preisdaten:** Poller-Status (an/aus, letzter Lauf, Ergebnis, Tankstellen mit aktuellem
   Preis), **Tankstellen am Arbeitsweg** (Liste mit Entfernen; Hinzufügen aus bekannten
   Tankstellen oder über „In meiner Nähe“), **Abfragepunkte** (Liste mit Bezeichnung,
   Koordinaten, aktiv-Schalter, Löschen; Hinzufügen über aktuellen Standort oder
   Koordinateneingabe).

---

## 10. Design

### 10.1 Tokens (`src/styles/tokens.css`)

Alle Farben **nur** hier, als CSS-Variablen; in Komponenten keine Hex-Werte (per grep prüfbar).
Ausnahmen: Manifest in `vite.config.ts` und der initiale `<meta name="theme-color">` in
`index.html` (beide `#0a0a0b`).
`<html data-theme="dark|light">` wird aus `settings.themeMode` (+ `prefers-color-scheme` bei
„System“) gesetzt. Die Default-Einstellung bleibt `themeMode: 'system'`; die CSS-Werte ohne
`data-theme` (vor dem Laden) sind die dunklen. `<meta name="theme-color">` = `--bg`.
`--accent` ist **nie** Textfarbe auf `--bg`/`--surface` (im hellen Theme zu wenig Kontrast);
für Text gilt `--accent-text`. `--accent` nur für Flächen, Rahmen, Pins, Linien.

| Token | dunkel | hell | Verwendung |
|---|---|---|---|
| `--bg` | `#0a0a0b` | `#f4f5f7` | Seitenhintergrund |
| `--sidebar` | `#111113` | `#ffffff` | Sidebar, Kopfzeile |
| `--surface` | `#141416` | `#ffffff` | Karten, Kacheln |
| `--surface-2` | `#1c1c1f` | `#eef0f3` | Segmentschalter, Eingabe-Hinweise, Chips |
| `--surface-3` | `#2a2a2e` | `#e2e5ea` | aktives Segment, Fortschrittsbalken-Grund |
| `--input` | `#17171a` | `#ffffff` | Eingabefelder |
| `--border` | `rgba(255,255,255,.08)` | `rgba(10,10,11,.10)` | Karten |
| `--border-strong` | `rgba(255,255,255,.16)` | `rgba(10,10,11,.18)` | Eingaben, Sekundärknöpfe |
| `--ink` | `#f7f7f8` | `#111113` | Text |
| `--ink-2` | `#a1a1aa` | `#52525b` | Nebentext, Labels |
| `--ink-3` | `#8b8b94` | `#6b6b76` | Hinweise, Achsen |
| `--accent` | `#12c4ee` | `#0794bf` | Hauptaktion, aktive Elemente, günstigster Preis |
| `--accent-text` | `#12c4ee` | `#066f8f` | Akzent als Text auf `--surface`/`--bg` |
| `--accent-soft` | `rgba(18,196,238,.12)` | `rgba(7,148,191,.12)` | aktiver Menüpunkt, Badges |
| `--on-accent` | `#04161c` | `#04161c` | Text auf `--accent` |
| `--good` | `#34d399` | `#0f7a55` | Preis gesenkt, „passt“, Bestpreis |
| `--warn` | `#fbbf24` | `#9a5b00` | Preis erhöht, über Bestpreis |
| `--danger` | `#f87171` | `#b42318` | Fehler, Löschen |
| `--shadow` | `0 8px 24px rgba(0,0,0,.45)` | `0 8px 24px rgba(16,24,40,.12)` | FAB, Blätter, Dialoge |

Ein Unit-Test liest `tokens.css` (einfacher Parser für `--name: #hex`) und prüft für **beide**
Themes mindestens 4,5 : 1 (WCAG AA) für: `--ink`, `--ink-2`, `--ink-3` und `--accent-text` auf
`--bg` und `--surface`; `--on-accent` auf `--accent`; `--good`, `--warn`, `--danger` auf
`--surface`. Schlägt er fehl, ist der Token falsch, nicht der Test.

### 10.2 Schrift und Maße

- Text: Inter (400/500/600/700), Grundgröße 14 px, Zeilenhöhe 1,45.
- Überschriften und **alle Zahlen** (Kennzahlen, Preise, Eingabefelder für Zahlen): Space
  Grotesk (500/600/700), `font-variant-numeric: tabular-nums`.
- Kleine technische Labels (Rang, Zeitachse, Kilometer im Verlauf): IBM Plex Mono.
- Radien: Chips/Badges 4–6 px, Kacheln/Karten 8 px, Blätter/Hero 10 px, Blatt oben 16 px,
  Pillen 999 px. FAB 52 px hoch, Radius 14 px.
- Abstände: Seitenrand 16 px (Handy) / 28–32 px (Desktop); Abstand zwischen Karten 12–14 px.
- Breakpoints: **640 px** (Tabellen statt Karten), **1024 px** (Sidebar statt Drawer),
  **1280 px** (dritte Spalte auf der Preise-Seite). Klickflächen mindestens 44 px.
- Icons: Lucide, Strichstärke 2, 16–22 px.
- `prefers-reduced-motion` respektieren (keine Einblend-Animationen).

### 10.3 Formatierung

v1 §8 gilt unverändert (de-AT, Jänner, €/l mit 3 Dezimalen, Tausenderpunkt, **kein Leerzeichen
zwischen Zahl und Einheit** bei allen Kennzahlen mit `MetricValue`, `–` für fehlende Werte).
Ausnahme: die neuen Kurzangaben unten (ct-Differenz, Untergrenze) stehen mit normalem
Leerzeichen, wie im Canvas. Neu:

| Größe | Format | Beispiel |
|---|---|---|
| Spritpreis (`priceMilli`) | 3 Dezimalen | `1,879` |
| Preisdifferenz | ct, 1 Dezimale, Vorzeichen | `+3,0 ct`, `−0,5 ct`, `±0` |
| Untergrenze | `≥` + Preis | `≥ 1,899` |
| Uhrzeit | `HH:MM` | `07:24` |
| Datum mit Wochentag | `EEE, d. MMMM` (de-AT) | `Mo, 7. Dezember` |

### 10.4 `MetricValue`

Die Komponente bleibt (Wert + direkt angeklebte Einheit, gemeinsame Grundlinie, kein
Leerzeichen, `–` bei `null`). Neu nur die Optik: Wert in Space Grotesk 600, Einheit in Inter
500 mit 0,55 × Wertgröße in `--ink-2`. Zwei Größen erlaubt: `md` (20 px, Karten) und `lg`
(28 px, Kennzahl-Kacheln).

---

## 11. PWA und Deployment

- `base` bleibt `/Spritverbrauch/`, Router bleibt im Hash-Modus.
- Manifest: `theme_color` und `background_color` `#0a0a0b`; Name/Icons unverändert.
- Service Worker: App-Shell und Schriften vorab cachen (woff2 statt der MDI-Schrift);
  **keine** Kartenkacheln und **keine** `/api/`-Antworten cachen.
- Geolocation braucht einen sicheren Kontext: über den Hub (`https://dashboard.jb.cptr.at`)
  und über `localhost` (weitergeleiteter Port) gegeben.
- Produktion am M3: systemd-User-Unit `spritverbrauch`, Code in `/srv/apps/Spritverbrauch`, Daten
  `/srv/data/Spritverbrauch/spritverbrauch.db`, Backend `127.0.0.1:3200`. Für v2 kommt in der
  Unit `Environment=POLLER=on` dazu. Deploy über den Hub-Weg (Home-Dashboard,
  `deploy/deploy.sh spritverbrauch`).
- **Kein Subtask deployt in die Produktion, startet Produktionsdienste neu oder schreibt
  nach `/srv`, ohne dass Julian es ausdrücklich sagt.** Nach Subtask 1 wird Julian gefragt,
  ob der Poller sofort produktiv gehen soll, damit die Historie früh beginnt.
- Die Kommentare zu GitHub Pages in `vite.config.ts` und `src/router/index.ts` und die
  Abschnitte zu Pi/pm2 im `README.md` werden auf den M3/Hub-Stand gebracht. `SPEC.md` (v1)
  bleibt unverändert; v1 §13 ist durch diesen Abschnitt ersetzt.
- **Deploy-Umfang:** Der Server importiert zur Laufzeit nur Dateien unter `server/` (inkl.
  `server/shared/`). Damit reicht der bestehende Deploy (`dist/`, `server/`, `package.json`).

---

## 12. Konventionen (Ergänzung zu v1 §14)

- `server/shared/` enthält nur Typen und pure Funktionen, die Client und Server brauchen
  (API-Typen, Anzeigeregel Preis/Untergrenze, Preis-zu-Zeitpunkt). Es liegt unter `server/`,
  damit der bestehende Deploy es mitnimmt. Server-Code importiert mit `.ts`-Endung und nur
  „erasable“ TypeScript (keine `enum`, `namespace`, Parameter-Properties); `tsconfig.json`
  bekommt dafür `allowImportingTsExtensions: true`. Der Client importiert aus `server/shared/`
  nur Typen und pure Funktionen, nie Server-Code mit Node-Imports.
- Tests: Vitest-`include` um `server/**/*.spec.ts` erweitern. Keine Netzwerkzugriffe in Tests;
  E-Control-Antworten als Fixtures.
- Die Fixture `src/domain/__fixtures__/backup-reference.json` bleibt unverändert; die
  Erwartungswerte aus v1 §12 gelten weiter (nach Migration identisch).
- Alle UI-Texte weiter in `src/strings.ts`, Deutsch. Code, Kommentare, Commits Englisch.
- Keine Hex-Farben außerhalb von `tokens.css`.
- Commits nur, wenn Julian es sagt; nie pushen ohne Auftrag.

---

## 13. Subtasks

Jeder Subtask endet mit dem Gate `npm run lint && npm run typecheck && npm run test && npm run
build` (grün) und dem Bericht aus `CLAUDE.md` (gebaut / Annahmen / offen). Danach **kurz bei
Julian melden** und erst nach seinem OK weitermachen, außer er sagt „durchziehen“.

| # | Inhalt | Ergebnis |
|---|---|---|
| 0 | Aufräumen: `CLAUDE.md` liegt bereits für v2 vor; Vitest-`include`, `tsconfig.json` (`allowImportingTsExtensions`), `.gitignore` (`data/` bleibt ignoriert), `README.md` auf M3/Hub-Stand (Entwicklung am M3, Produktion, Deploy), Abhängigkeiten **noch nicht** entfernen | Gate grün, nichts kaputt |
| 1 | **Preis-Backend:** `server/schema.ts` (Tabellen §8.3, `user_version`), Seed (Anhang A), E-Control-Client, Verarbeitung (pure, mit Fixtures getestet), Poller (§8.2), API (§8.4), `npm run poll:once`, Version-Guard für `PUT /docs/db` (§5) **noch aus** (kommt in Subtask 2) | Poller läuft lokal gegen eine Dev-DB; Rückfrage an Julian wegen Produktivstart |
| 2 | **Datenmodell v2:** Typen (§4), `energy.ts`, `migrate.ts`, Importer v1/v2/Referenz, Exporter v2, Migration in `db.ts` (§4.1), `X-Client-Schema`-Guard (§5), Rechenfunktionen §7 mit Tests. **Ausdrücklich erlaubt:** die minimal nötigen Anpassungen in Views, `App.vue` und `theme/` (Umbenennung `liters` → `quantity`, Wegfall `seedColor`), damit das Gate grün bleibt — kein Umbau der Optik | alle v1-Erwartungswerte nach Migration identisch |
| 3 | **Shell und Design:** Vuetify/MDI/Material-Utilities raus, `tokens.css`, `base.css`, Schriften, Lucide, Sidebar/Drawer/Kopfzeile/FAB/Snackbar/Dialog/Blatt als eigene Komponenten, Theme-Umschaltung, Navigationsregeln für die neuen Routen (+ Tests), Kontrast-Test | App startet im neuen Look, alle Routen erreichbar (Inhalte dürfen noch einfach sein) |
| 4 | **Seiten:** Übersicht, Tankbuch, Eintrag inkl. Tankstellen-Auswahl und Preisabgleich, Fahrzeuge (Archiv, Antrieb, Energieträger), Einstellungen (inkl. Preisdaten-Verwaltung) | Kernfunktionen vollständig |
| 5 | **Preise:** Liste, Hero, 12-Uhr-Hinweis, Karte (Leaflet), Details, „In meiner Nähe“ | wie §9.5 |
| 6 | **Statistik:** ECharts, die vier Charts aus §9.6; Chart.js entfernen | wie §9.6 |
| 7 | **QA:** Der M3 hat keinen Bildschirm → Playwright (Chromium, headless) als `devDependency` ist erlaubt. Gegen den Dev-Server (Subtask 8, Schritte 1–4): bei 375, 768 und 1280 px, hell und dunkel, jede Route: kein horizontaler Überlauf (`scrollWidth` je Route messen), Screenshots ansehen, Leer- und Fehlerzustände, Zurück-Verhalten nach `docs/bugs/02`. Den Teil, der eine echte Hand braucht (Offline-Start, Standortfreigabe), listet der Bericht für Julian auf. | Liste der Funde, behoben oder gemeldet |
| 8 | **Dev-Server für Julian** (siehe unten) | Julian kann sofort testen |

### Subtask 8 — Dev-Server starten und Port melden

Ziel: Julian testet die App am PC über VS Code Remote-SSH (Port-Weiterleitung), mit einer
**Kopie** seiner echten Daten, ohne die Produktion zu berühren.

1. **Dev-Datenbank als Kopie:** `data/dev/spritverbrauch.db` aus
   `/srv/data/Spritverbrauch/spritverbrauch.db` **nur lesend** kopieren, mit SQLite-Online-
   Backup (z. B. ein kleines Node-Skript mit `node:sqlite` und `VACUUM INTO`), nicht mit `cp`
   (WAL). Existiert die Produktionsdatei nicht oder ist sie nicht lesbar: leere Dev-DB und das
   im Bericht sagen. In die Produktionsdatei wird **nie** geschrieben.
2. **Freie Ports finden** (`ss -ltn`), nicht 3200 (Produktion) und keinen belegten. Vorschlag:
   Backend `3290`, Vite `5190`; belegt → nächster freier.
3. **`.env.local`** (git-ignoriert, `*.local`) anlegen mit
   `DEV_BACKEND_PORT=<backend>`, `DEV_VITE_PORT=<vite>`, `DEV_DB_PATH=data/dev/spritverbrauch.db`
   und `DEV_API_TARGET=http://127.0.0.1:<backend>`. Vite liest `DEV_*` selbst (`loadEnv`); das
   Backend liest **keine** `.env`-Dateien.
4. **Startskript** `scripts/dev-all.mjs` (Node, ohne Abhängigkeiten): liest `.env.local`, startet
   das Backend mit `PORT=$DEV_BACKEND_PORT DB_PATH=$DEV_DB_PATH POLLER=off` und Vite mit
   `--host 127.0.0.1 --port $DEV_VITE_PORT --strictPort`, gibt beide Ausgaben mit Präfix aus und
   beendet beide bei Strg+C. npm-Skript `dev:all` = `node scripts/dev-all.mjs`; dazu
   `dev:poll` = `node scripts/dev-all.mjs --poll-once` (genau ein Poller-Lauf gegen
   `DEV_DB_PATH`, mit denselben Einstellungen).
5. **Starten:** einmal `npm run dev:poll` (damit Preise sichtbar sind), dann `npm run dev:all`
   im Hintergrund laufen lassen.
6. **Prüfen**, dass `http://127.0.0.1:<vite>/Spritverbrauch/` und
   `http://127.0.0.1:<vite>/Spritverbrauch/api/health` antworten.
7. **Julian melden** (auf Deutsch, knapp):
   - „In VS Code den Port **<vite>** weiterleiten (Ports-Tab → Port hinzufügen), dann
     `http://localhost:<vite>/Spritverbrauch/` öffnen.“
   - dass die Daten eine Kopie vom Zeitpunkt X sind und Änderungen nicht in die Produktion gehen
   - wie er beides stoppt und mit `npm run dev:all` wieder startet (und mit `npm run dev:poll`
     frische Preise in die Dev-DB holt)

---

## Anhang A — Startdaten (Abdeckungstest 09.12.2026)

Quelle: Abfragen der E-Control-API vom 09.12.2026 (Diesel). Koordinaten P1–P4 aus Wikipedia,
P5–P8 geschätzt. Die Stammdaten der Tankstellen holt der Poller selbst; hier zählen nur die IDs.

### A.1 Abfragepunkte

| # | Bezeichnung | lat | lon |
|---|---|---|---|
| P1 | Steinbach an der Steyr | 47.9711 | 14.2669 |
| P2 | Grünburg | 47.9719 | 14.2778 |
| P3 | Waldneukirchen | 47.9969 | 14.2614 |
| P4 | Sierning | 48.0447 | 14.3100 |
| P5 | Steyr-Tabor | 48.0350 | 14.4000 |
| P6 | Steyr Zentrum | 48.0389 | 14.4192 |
| P7 | Steyr Münichholz/Haagerstraße | 48.0580 | 14.4450 |
| P8 | Steyr Ennser Straße/Dietach | 48.0750 | 14.4250 |

### A.2 Tankstellen am Arbeitsweg

| E-Control-ID | Tankstelle | Adresse | lat | lon |
|---|---|---|---|---|
| 4189 | Diskonttankstelle Brüllmeir | Steyrtalstraße 18, Obergrünburg | 47.95868 | 14.25435 |
| 1476371 | Turmöl Quick | Bad Haller Str. 13, Waldneukirchen | 47.99905 | 14.25932 |
| 1254039 | Tankstelle Schiefermayr | Steyrstr. 45, Waldneukirchen | 47.98996 | 14.27610 |
| 1076805 | AVIA Xpress | Neustr. 25, Sierning | 48.04127 | 14.30648 |
| 35603 | BP | Steyrerstr. 29, Sierning | 48.04611 | 14.31302 |
| 33722 | AVIA Xpress | Steyrtalstr. 30, Neuzeug | 48.04611 | 14.33292 |
| 591002 | PINK | Margaretha-Eder-Str. 20, Neuzeug | 48.05454 | 14.34147 |
| 412 | AVANTI | Sierninger Str. 178, Steyr | 48.04345 | 14.38747 |
| 1354690 | JET | Dukartstr. 19b, Steyr | 48.03739 | 14.42115 |
| 1473837 | Turmöl | Pachergasse 14, Steyr | 48.04141 | 14.42862 |
| 180 | AVANTI | Ennser Str. 16, Steyr | 48.05739 | 14.42064 |
| 35611 | BP | Ennser Str. 10a, Steyr | 48.05464 | 14.42144 |
| 4080 | Turmöl | Franz-Paulmayr-Str. 100, Steyr | 48.04911 | 14.41535 |
| 1354950 | JET | Ennser Str. 46, Steyr | 48.06741 | 14.42194 |
| 1497652 | IQ | Haagerstr. 44b, Steyr | 48.05629 | 14.45011 |
| 326 | OMV | Haagerstr. 38a, Steyr | 48.05521 | 14.44928 |
| 1474008 | eni | Ennser Str. 152a, Dietach | 48.10141 | 14.44196 |

Beobachtungen aus dem Test (für Erwartungen, nicht für Code): 12 der 17 bekamen an mindestens
einem der 8 Punkte einen Preis. Abfragen an den eigenen Koordinaten einer Tankstelle halfen
nicht; Punkte am Streckenende bzw. abseits der Achse helfen eher. Die Bezirks-Endpunkte
(`by-region`) liefern nur die 5 günstigsten und taugen nicht zum Finden aller Tankstellen.
Die Abdeckung schwankt: am 10.12.2026 bekam z. B. Brüllmeir an P1 einen Preis (1,916), am
09.12. an keinem Punkt.

## Anhang B — Beispiel aus einer echten Antwort (gekürzt)

Abfrage P1, Diesel, 10.12.2026: Position 1 „Turmöl Quick“, Bad Haller Str. 13, 4595
Waldneukirchen, `contact.telephone` gesetzt, Öffnungszeiten Mo–Fr 06:00–22:00, Sa/So/Feiertag
07:00–20:00, `offerInformation { service: false, selfService: false, unattended: true }`,
`paymentMethods { cash: true, debitCard: true, creditCard: true, others: "Turmöl Quick Tankkarte" }`,
`open: true`, `prices: [{ fuelType: "DIE", amount: 1.875, … }]`. Positionen 6–10 ohne Preis.
Vor Subtask 1 eine echte Antwort als Fixture speichern und die Feldnamen daran prüfen.
