# Spritverbrauch

Tankbuch-PWA (Vue 3) für ein einzelnes privates Nutzerkonto hinter dem Home-Dashboard-Hub, mit
einem kleinen Backend, das auch die offiziellen E-Control-Spritpreise am Arbeitsweg sammelt.
Verbindliche Spezifikation: `SPEC-v2.md` (baut auf `SPEC.md`, v1, auf).

## Setup

```
npm install
```

## Kommandos

```
npm run dev        Dev-Server
npm run build      Produktionsbuild
npm run preview    Produktionsbuild lokal
npm run lint       ESLint
npm run typecheck  vue-tsc --noEmit
npm run test       Vitest einmalig
npm run test:watch Vitest im Watch-Modus
npm run server     Backend (Env: PORT, Default 3200; DB_PATH) (Node ≥ 22.18)
```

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

Die `base`-URL (`/Spritverbrauch/`) ist in `vite.config.ts` hinterlegt; der Router läuft im
Hash-Modus. Das frühere GitHub-Pages-Deployment wurde am 2026-10-25 abgeschaltet, der Betrieb
auf dem Raspberry Pi (pm2) am 2026-12-09 durch den M3 ersetzt.

## Entwicklung am M3

Entwickelt wird auf dem M3 neben der Produktion. Deshalb:

- Nie nach `/srv` schreiben, die Unit `spritverbrauch` nie neu starten, nie ohne Auftrag
  deployen.
- Dev nutzt eigene Ports (nie 3200) und eine eigene Datenbank (Kopie der Produktionsdaten).
  Der Vite-Proxy liest sein Ziel aus `DEV_API_TARGET` (`.env.local`, git-ignoriert); er darf
  nie auf 3200 zeigen.
- Der Rechner hat keinen Bildschirm: Browser-Checks laufen mit Playwright (headless Chromium),
  zum Ausprobieren wird der Vite-Port per VS Code Remote-SSH weitergeleitet.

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

Env: `HOST` (Default `127.0.0.1`), `PORT` (Default `3200`), `DB_PATH` (Default
`data/spritverbrauch.db`, in `.gitignore`), `BODY_LIMIT_BYTES`. Die Tabelle `docs` wird mit
`CREATE TABLE IF NOT EXISTS` angelegt (WAL-Modus).

### Ablauf im Frontend (`src/persistence/db.ts`)

- **Laden:** sofort aus IndexedDB, danach vom Server. Der Server gewinnt. Hat der Server noch
  nichts, wird die lokale Kopie einmalig mit `rev: 0` hochgeladen (so kommen importierte Daten
  auf den Server).
- **Speichern:** erst IndexedDB, dann entprellt (500 ms) `PUT` mit der zuletzt bekannten `rev`.
  `409` heißt, ein anderes Gerät hat dazwischen geschrieben: der Serverstand wird übernommen,
  es wird nicht gemerged.
- **Offline:** die Änderung bleibt in IndexedDB als „ausstehend“ markiert
  (`spritverbrauch:sync`) und geht beim nächsten `online`-Event, beim Sichtbarwerden der Seite
  oder beim nächsten Speichern raus.
- Über HTTP gibt es keinen Service Worker und keinen Offline-Start; die IndexedDB-Kopie hilft
  trotzdem, wenn die Verbindung nach dem Laden abreißt. Mit HTTPS später: Die Workbox-
  `NavigationRoute` würde die Login-Umleitung des Hubs verdecken, deshalb greift das
  `401`-Handling (siehe Kommentar in `vite.config.ts`).

Lokal ohne Hub: `npm run server` und `npm run dev`; der Vite-Dev-Proxy leitet
`/Spritverbrauch/api/*` nach `DEV_API_TARGET` (Default `127.0.0.1:3200`, am M3 nie verwenden).

IDs entstehen über `newId()` (`src/domain/id.ts`, UUID v4 aus `crypto.getRandomValues()`),
weil `crypto.randomUUID()` über HTTP nicht verfügbar ist.
