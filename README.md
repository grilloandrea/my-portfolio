# Portfolio — Atlante di fine estate

Portfolio personale con un diorama 3D low-poly guidato dallo scroll: un camper compatto percorre un sentiero tra tappe editoriali (intro, profilo, esperienze, progetti, contatti), tra piazzole, landmark, boschi, rocce/nuvole e polvere. I testi restano HTML accessibile e leggibile anche senza WebGL.

**Stato:** #12 completato — release candidate `v0.2.0` (tag `v0.2.0`): percorso 3D completo (tag `v0.1.0`), dialoghi progetto accessibili con deep link, motion UI tattile, qualità adattiva con tre tier e resilienza WebGL, più test E2E Playwright (desktop + mobile) contro la build di produzione, audit axe-core (0 violazioni), Lighthouse mobile con report locali in `artifacts/` e workflow CI GitHub Actions. La scena 3D parte dopo `load` e primo paint e, su GPU con `KHR_parallel_shader_compile`, precompila gli shader senza bloccare il thread principale. Prossimo: #13 contenuti reali, SEO, social card e polish.

## Requisiti

- Node.js `>=22.19.0` (`.nvmrc` indica la major 22; richiesto da Lighthouse 13)
- npm (consigliato 12+)
- Git
- Per gli E2E: `npx playwright install chromium` (browser nella cache utente, mai nel repo)
- Per Lighthouse: Chrome o Edge, oppure `CHROME_PATH`, con fallback sul Chromium di Playwright

## Avvio rapido

```powershell
npm install
npx playwright install chromium
npm run dev
```

Apri l'URL stampato da Vite (di solito `http://localhost:5173`).

## Comandi

| Comando                          | Cosa fa                                                                                                                                        |
| -------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run dev`                    | Dev server Vite con HMR                                                                                                                        |
| `npm run build`                  | Typecheck + build di produzione in `dist/`                                                                                                     |
| `npm run preview`                | Serve localmente la build di produzione                                                                                                        |
| `npm run typecheck`              | Controlla app, config, test E2E e Playwright con TypeScript strict                                                                             |
| `npm run lint`                   | ESLint flat per JS/TS                                                                                                                          |
| `npm run lint:css`               | Stylelint per `src/**/*.css`                                                                                                                   |
| `npm run format:check`           | Verifica formattazione Prettier                                                                                                                |
| `npm run format`                 | Formatta il repo con Prettier                                                                                                                  |
| `npm run test:run`               | Esegue i 109 test unitari Vitest                                                                                                               |
| `npm run test:e2e`               | E2E Playwright contro la build di produzione (build + preview su `127.0.0.1:4173`; desktop 1440×900 e mobile 390×844)                          |
| `npm run test:lighthouse`        | Lighthouse mobile sulla build locale, report in `artifacts/lighthouse/`; usa `--allow=performance,seo` per le deviazioni documentate in STATUS |
| `npm run test:lighthouse:strict` | Lighthouse mobile senza deroghe: tutte le categorie devono raggiungere i target                                                                |

`test:e2e` compila e avvia da solo la preview di produzione (nessun server già attivo sulla porta 4173) e salva report HTML in `playwright-report/`, tracce/screenshot dei fallimenti in `test-results/`. `test:lighthouse` richiede una build in `dist/` (`npm run build`), avvia una preview su `127.0.0.1:4183`, salva `mobile.report.html` e `mobile.report.json` in `artifacts/lighthouse/` (cartella ignorata da Git).

## Test, accessibilità e CI

- **Unit (Vitest):** 109 test su contenuti, prerender, media lazy, dialoghi, motion, qualità/adattamento, route, ancore, drive, camera, camper, polvere e mondo.
- **E2E (Playwright):** 15 scenari × 2 progetti (`desktop` 1440×900 e `mobile` 390×844 touch) su navigazione/ancore, filtri progetto, dialoghi con focus/scroll lock/deep link/cronologia, reduced motion anche live, assenza WebGL con fallback, Save-Data con caricamento esplicito, console pulita e overflow orizzontale. axe-core è iniettato con `page.addScriptTag`: zero violazioni serie/critiche (osservate zero violazioni totali) su pagina e dialogo.
- **Lighthouse:** emulazione mobile di default, report locali; punteggi e deviazioni motivate (run finale 85/100/100/63; SEO `noindex` fino a #13, TBT della scena 3D) sono in [`docs/STATUS.md`](docs/STATUS.md).
- **CI:** [`.github/workflows/ci.yml`](.github/workflows/ci.yml) su push `main`, pull request e manuale: Node da `.nvmrc`, `npm ci`, `npx playwright install --with-deps chromium`, typecheck, lint, lint:css, format:check, test unitari, build, E2E, Lighthouse e upload dei report.

## Struttura

```text
AGENTS.md              entrypoint e regole per agenti
docs/                  architettura, arte, contenuti, stato
.github/workflows/     ci.yml (verifica completa + report)
e2e/                   support (console guard, axe), smoke, navigation, projects, motion-resilience, a11y
scripts/               lighthouse.mjs (audit mobile e report in artifacts/)
public/                favicon.svg, robots.txt
src/main.ts            entry client: font, stili, scroll engine, scena lazy dopo load + primo paint
src/content/           dati tipizzati, validazione, placeholder
src/ui/                renderStatic, asset SVG, navigazione, barra avanzamento, enhance, projectDialog, motion, lazyMedia
src/scroll/            ancore pure, ScrollJourney (Lenis + loop RAF unico)
src/drive/             DriveSource e ScrollDriveSource
src/styles/            token, base, layout responsive, componenti, motion
src/scene/             route, renderer, camera, qualità adattiva, HUD dev, camper, mondo (strada, terreno, scatter, landmark, atmosfera, polvere)
src/config.ts          base URL, assetUrl, costanti sito
index.html             template con segnaposto per il prerender
playwright.config.ts   progetti desktop/mobile, webServer build+preview, report
vite.config.ts         alias "@", plugin prerender, split chunk three, config Vitest
tests/                 unit contenuti, prerender, deep link, media lazy, motion, qualità/adattamento, route, ancore, drive, camera, camper, polvere, mondo
```

La struttura completa prevista (deploy) è in [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md).

## Documentazione

- [`AGENTS.md`](AGENTS.md) — entrypoint operativo e limiti dei documenti.
- [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) — flussi, mappa file, scalabilità, strategia test/CI e rendering.
- [`docs/ART_DIRECTION.md`](docs/ART_DIRECTION.md) — palette, tipografia, scena, camera, movimento.
- [`docs/CONTENT.md`](docs/CONTENT.md) — come sostituire testi, progetti, esperienze, media e CV.
- [`docs/STATUS.md`](docs/STATUS.md) — fase corrente, roadmap, decisioni, gotcha e risultati reali dei test.
- [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md) — dipendenze dirette e licenze.

## Deploy

Previsto su GitHub Pages con GitHub Actions e base path calcolato dalla repository: workflow di deploy e URL live saranno aggiunti nel Prompt #14. La CI di verifica è già in `.github/workflows/ci.yml`.

## Licenze

Il codice del portfolio non ha ancora una licenza propria: la scelta spetta al proprietario. Le dipendenze e i font sono open source; dettagli in [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md).
