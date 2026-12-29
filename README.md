# Spritverbrauch

Tankbuch-PWA (Vue 3) für ein einzelnes privates Nutzerkonto hinter dem Home-Dashboard-Hub, mit
einem kleinen Backend, das auch die offiziellen E-Control-Spritpreise am Arbeitsweg sammelt.
Verbindliche Spezifikation: `SPEC-v2.md` (baut auf `SPEC.md`, v1, auf).

## Setup

```
npm ci
cp .env.example .env     # Ports und Pfad der Dev-Datenbank
npm run dev              # API auf 127.0.0.1:5200, Oberfläche auf http://127.0.0.1:5201
```

Alle Befehle stehen in `CLAUDE.md` unter „Commands“.

## Aufbau

| Pfad                                                      | Inhalt                                                       |
| --------------------------------------------------------- | ------------------------------------------------------------ |
| `server/`                                                 | Backend ohne Abhängigkeiten: Dokument, Preise, Einstellungen |
| `src/domain/`                                             | Rechnen, Formate, Import; ohne Vue, vollständig getestet     |
| `src/data/`                                               | Speicher im Browser, Abgleich mit dem Server, Preis-API      |
| `src/navigation/`                                         | Zurück-Verhalten (`docs/bugs/02-zurueck-navigation.md`)      |
| `src/views/`, `src/components/{entry,prices,cars,stats}/` | Seiten und ihre Teile                                        |
| alles Weitere in `src/`, `shared/`                        | gemeinsame Teile aus `App-Design` (`app-design.json`)        |
| `test/`                                                   | Tests des Backends                                           |

Aussehen und Bedienung folgen `DESIGN.md` im Repo `App-Design` (Design „App mit Seitenleiste“), in
Deutsch und Englisch. Gemeinsame Teile werden dort geändert und mit `skill/scripts/sync.ts` geholt.

## Produktion und Deployment

Die App läuft auf dem M3 (Heimserver) hinter dem Home-Dashboard-Hub unter `/Spritverbrauch/`:

- systemd-User-Unit `spritverbrauch`, Code in `/srv/apps/Spritverbrauch`, Daten in
  `/srv/data/Spritverbrauch/spritverbrauch.db`, Backend auf `127.0.0.1:3200`.
- Deploy nur über den Hub-Weg, im Repo Home-Dashboard auf dem M3:

  ```sh
  deploy/deploy.sh spritverbrauch
  ```

  Das Skript baut den **aktuellen Checkout** dieses Repos (`npm ci && npm run build`), kopiert
  `dist/`, `server/` und `package.json` nach `/srv/apps/Spritverbrauch` und startet die Unit
  neu. Der Server importiert zur Laufzeit nur Dateien unter `server/` (inkl. `server/shared/`),
  braucht also keine `node_modules`.

Die `base`-URL (`/Spritverbrauch/`) ist die Vorgabe des Builds (`scripts/build.config.ts`). Alte Adressen
mit `#` leitet die App um. Das frühere GitHub-Pages-Deployment wurde am 2026-10-25 abgeschaltet, der Betrieb
auf dem Raspberry Pi (pm2) am 2026-12-09 durch den M3 ersetzt.

## Entwicklung am M3

Entwickelt wird auf dem M3 neben der Produktion. Deshalb:

- Nie nach `/srv` schreiben, die Unit `spritverbrauch` nie neu starten, nie ohne Auftrag
  deployen.
- Dev nutzt eigene Ports (nie 3200) und eine eigene Datenbank (Kopie der Produktionsdaten).
  Beides steht in `.env` (git-ignoriert). `scripts/dev-server.ts` und `vite.config.ts` lehnen
  Produktionsports ab.
- Frische Daten: `scripts/dev-db-from-backup.sh` (letzte nächtliche Sicherung).
- Der Rechner hat keinen Bildschirm: Browser-Checks laufen mit Playwright (headless Chromium),
  zum Ausprobieren wird der Vite-Port per VS Code Remote-SSH weitergeleitet, oder die Kachel
  „Spritverbrauch (Dev)“ im Hub zeigt den Stand von `scripts/build-hub-dev.sh` (dazu muss
  `npm run dev:server` laufen). Sie hat im Browser einen eigenen Speicher
  (`src/data/storageSpace.ts`), sonst gelangten Testdaten in die Produktion.

## Hub und Server-Synchronisierung

Die App läuft auf dem M3 hinter dem Home-Dashboard-Hub unter `/Spritverbrauch/`.
Der Hub übernimmt den Login; die App selbst hat keinen. Antwortet der Hub mit `401`, zeigt
die App „Sitzung abgelaufen“ und wechselt zur Login-Seite des Hubs.

Die Synchronisierung widerspricht `SPEC.md` v1 („Sync“ unter „Nicht in v1“, §13, §14).
Julian hat dafür am 2026-10-25 ausdrücklich eine Ausnahme erteilt. Sie deckt genau:

- ein eigenes kleines Backend mit SQLite in diesem Repo (`server/index.ts`),
- die Synchronisierung des `Database`-Dokuments dorthin,
- IndexedDB als lokale Kopie.

### Backend

`server/index.ts` ist ein Document Store ohne Abhängigkeiten (`node:http` + `node:sqlite`),
kopiert aus `Home-Dashboard/templates/docstore-server.ts`. Er lauscht nur auf `127.0.0.1:3200`
und vertraut dem Hub, der `/Spritverbrauch/api/*` ohne den Prefix dorthin weiterleitet.

| Methode | Pfad                         | Antwort                                                        |
| ------- | ---------------------------- | -------------------------------------------------------------- |
| `GET`   | `/health`                    | `200 {"ok":true,"app":"spritverbrauch"}`                       |
| `GET`   | `/docs/db`                   | `200 {data, rev, updatedAt}` oder `404`                        |
| `PUT`   | `/docs/db` mit `{data, rev}` | `200 {rev}`, bei fremder Änderung `409 {data, rev, updatedAt}` |
| `GET`   | `/settings`                  | Akzentfarbe und Sprache der Person (`X-Hub-User`)              |
| `PATCH` | `/settings`                  | dasselbe nach der Änderung, `null` = Standard                  |

Env: `HOST` (Default `127.0.0.1`), `PORT` (Default `3200`), `DB_PATH` (Default
`data/spritverbrauch.db`, in `.gitignore`), `BODY_LIMIT_BYTES`. Die Tabelle `docs` wird mit
`CREATE TABLE IF NOT EXISTS` angelegt (WAL-Modus).

### Ablauf im Frontend (`src/data/db.ts`)

- **Laden:** sofort aus IndexedDB, danach vom Server. Der Server gewinnt. Hat der Server noch
  nichts, wird die lokale Kopie einmalig mit `rev: 0` hochgeladen (so kommen importierte Daten
  auf den Server).
- **Speichern:** erst IndexedDB, dann entprellt (500 ms) `PUT` mit der zuletzt bekannten `rev`.
  `409` heißt, ein anderes Gerät hat dazwischen geschrieben: der Serverstand wird übernommen,
  es wird nicht gemerged.
- **Offline:** die Änderung bleibt in IndexedDB als „ausstehend“ markiert
  (`spritverbrauch:sync`) und geht beim nächsten `online`-Event, beim Sichtbarwerden der Seite
  oder beim nächsten Speichern raus.
- Der Service Worker hält die App selbst vor, sie öffnet also ohne Verbindung. Daten und Kartenkacheln
  speichert er nicht. Eine neue Version lädt, sobald niemand hinsieht und kein Formular offen ist.

IDs entstehen über `newId()` (`src/domain/id.ts`, UUID v4 aus `crypto.getRandomValues()`),
weil `crypto.randomUUID()` über HTTP nicht verfügbar ist.
