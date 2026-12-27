# Portfolio — Atlante di fine estate

Portfolio personale con un diorama 3D low-poly guidato dallo scroll: un camper compatto percorre un sentiero tra tappe editoriali (intro, profilo, esperienze, progetti, contatti), tra piazzole, landmark, boschi, rocce/nuvole e polvere. I testi restano HTML accessibile e leggibile anche senza WebGL.

**Stato:** #11 completato — percorso 3D completo (tag `v0.1.0`), progetti con dialoghi accessibili/deep link, motion UI tattile, più performance adattiva e resilienza WebGL: tre tier qualità (DPR/ombre/scatter/nuvole/polvere) con riduzione basata sul frame time e isteresi, hot path senza allocazioni, vendor Three separato e cacheabile, media lazy idratati solo all'apertura o vicino al viewport, fallback immediato su contesto perso/import fallito con ripristino, Save-Data con Tavola 01 e caricamento 3D esplicito, HUD solo in sviluppo con `?debug=1`. Prossimo: #12 test E2E, axe, Lighthouse e CI.

## Requisiti

- Node.js `>=22.12.0` (`.nvmrc` indica la major 22)
- npm (consigliato 12+)
- Git

## Avvio rapido

```powershell
npm install
npm run dev
```

Apri l'URL stampato da Vite (di solito `http://localhost:5173`).

## Comandi

| Comando                | Cosa fa                                      |
| ---------------------- | -------------------------------------------- |
| `npm run dev`          | Dev server Vite con HMR                      |
| `npm run build`        | Typecheck + build di produzione in `dist/`   |
| `npm run preview`      | Serve localmente la build di produzione      |
| `npm run typecheck`    | Controlla app e config con TypeScript strict |
| `npm run lint`         | ESLint flat per JS/TS                        |
| `npm run lint:css`     | Stylelint per `src/**/*.css`                 |
| `npm run format:check` | Verifica formattazione Prettier              |
| `npm run format`       | Formatta il repo con Prettier                |
| `npm run test:run`     | Esegue i test Vitest una volta               |

## Struttura

```text
AGENTS.md              entrypoint e regole per agenti
docs/                  architettura, arte, contenuti, stato
src/main.ts            entry client: font, stili, scroll engine, scena lazy
src/content/           dati tipizzati, validazione, placeholder
src/ui/                renderStatic, asset SVG, navigazione, barra avanzamento, enhance, projectDialog, motion, lazyMedia
src/scroll/            ancore pure, ScrollJourney (Lenis + loop RAF unico)
src/drive/             DriveSource e ScrollDriveSource
src/styles/            token, base, layout responsive, componenti, motion
src/scene/             route, renderer, camera, qualità adattiva, HUD dev, camper, mondo (strada, terreno, scatter, landmark, atmosfera, polvere)
src/config.ts          base URL, assetUrl, costanti sito
index.html             template con segnaposto per il prerender
vite.config.ts         alias "@", plugin prerender, split chunk three, config Vitest
tests/                 unit contenuti, prerender, deep link, media lazy, motion, qualità/adattamento, route, ancore, drive, camera, camper, polvere, mondo
```

La struttura completa prevista (test E2E, deploy) è in [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md).

## Documentazione

- [`AGENTS.md`](AGENTS.md) — entrypoint operativo e limiti dei documenti.
- [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) — flussi, mappa file, scalabilità, rendering.
- [`docs/ART_DIRECTION.md`](docs/ART_DIRECTION.md) — palette, tipografia, scena, camera, movimento.
- [`docs/CONTENT.md`](docs/CONTENT.md) — come sostituire testi, progetti, esperienze, media e CV.
- [`docs/STATUS.md`](docs/STATUS.md) — fase corrente, roadmap, decisioni e gotcha.
- [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md) — dipendenze dirette e licenze.

## Deploy

Previsto su GitHub Pages con GitHub Actions e base path calcolato dalla repository. Workflow e URL live saranno aggiunti nel Prompt #14.

## Licenze

Il codice del portfolio non ha ancora una licenza propria: la scelta spetta al proprietario. Le dipendenze e i font sono open source; dettagli in [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md).
