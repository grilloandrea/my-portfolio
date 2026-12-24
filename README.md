# Portfolio — Atlante di fine estate

Portfolio personale con un diorama 3D low-poly guidato dallo scroll: una piccola auto percorre un sentiero tra tappe editoriali (intro, profilo, esperienze, progetti, contatti). I testi restano HTML accessibile e leggibile anche senza WebGL.

**Stato:** bootstrap tecnico completato (#1). UI e scena 3D vengono costruite nei prompt successivi.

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

## Struttura iniziale

```text
AGENTS.md              entrypoint e regole per agenti
docs/                  architettura, arte, contenuti, stato
src/main.ts            entry client: font e stili globali
src/shared/            bootstrap e utility condivise
src/styles/            token e stili base
index.html             pagina Vite minima
vite.config.ts         alias "@", config Vitest
```

La struttura completa prevista (contenuti, UI, scroll, scena 3D) è descritta in [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md).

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
