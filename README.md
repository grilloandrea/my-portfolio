# Portfolio — Atlante di fine estate

Portfolio personale con un diorama 3D low-poly guidato dallo scroll: un camper compatto percorre un sentiero tra tappe editoriali (intro, profilo, esperienze, progetti, contatti), tra piazzole, landmark, boschi, rocce/nuvole e polvere. I testi restano HTML accessibile e leggibile anche senza WebGL.

**Stato:** #14 completato — portfolio pubblicato su GitHub Pages all’URL https://grilloandrea.github.io/my-portfolio/ con `siteUrl` reale, canonical/Open Graph/JSON-LD assoluti, `sitemap.xml`, `robots.txt` con Sitemap, CV, licenze e workflow di deploy verificato. V1 completata.

## Requisiti

- Node.js `>=22.19.0` (`.nvmrc` indica la major 22; richiesto da Lighthouse 13)
- npm (consigliato 12+)
- Git
- Per gli E2E e la social card: `npx playwright install chromium` (browser nella cache utente, mai nel repo)
- Per Lighthouse: Chrome o Edge, oppure `CHROME_PATH`, con fallback sul Chromium di Playwright

## Avvio rapido

```powershell
npm install
npx playwright install chromium
npm run dev
```

Apri l'URL stampato da Vite (di solito `http://localhost:5173`).

## Comandi

| Comando                          | Cosa fa                                                                                                                                |
| -------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run dev`                    | Dev server Vite con HMR                                                                                                                |
| `npm run build`                  | Typecheck + build di produzione in `dist/` + copia licenze in `dist/licenses/`                                                         |
| `npm run preview`                | Serve localmente la build di produzione                                                                                                |
| `npm run typecheck`              | Controlla app, config, test E2E e Playwright con TypeScript strict                                                                     |
| `npm run lint`                   | ESLint flat per JS/TS                                                                                                                  |
| `npm run lint:css`               | Stylelint per `src/**/*.css`                                                                                                           |
| `npm run format:check`           | Verifica formattazione Prettier                                                                                                        |
| `npm run format`                 | Formatta il repo con Prettier                                                                                                          |
| `npm run test:run`               | Esegue i 110 test unitari Vitest                                                                                                       |
| `npm run test:e2e`               | E2E Playwright contro la build di produzione (build + preview su `127.0.0.1:4173`; desktop 1440×900 e mobile 390×844)                  |
| `npm run og`                     | Rigenera `public/og.png` (1200×630) con Playwright, font self-hosted e Tavola 01                                                       |
| `npm run test:lighthouse`        | Lighthouse mobile sulla build locale, report in `artifacts/lighthouse/`; usa `--allow=performance` per la variabilità del TBT headless |
| `npm run test:lighthouse:strict` | Lighthouse mobile senza deroghe: tutte le categorie devono raggiungere i target                                                        |

`test:e2e` compila e avvia da solo la preview di produzione (nessun server già attivo sulla porta 4173) e salva report HTML in `playwright-report/`, tracce/screenshot dei fallimenti in `test-results/`. `test:lighthouse` richiede una build in `dist/` (`npm run build`), avvia una preview su `127.0.0.1:4183`, salva `mobile.report.html` e `mobile.report.json` in `artifacts/lighthouse/` (cartella ignorata da Git).

## Test, accessibilità e CI

- **Unit (Vitest):** 110 test su contenuti, prerender, SEO/JSON-LD/sitemap, media lazy, dialoghi, motion, qualità/adattamento, route, ancore, drive, camera, camper, polvere e mondo.
- **E2E (Playwright):** 18 scenari × 2 progetti (`desktop` 1440×900 e `mobile` 390×844 touch) su navigazione/ancore, filtri progetto, dialoghi con focus/scroll lock/deep link/cronologia, reduced motion anche live, assenza WebGL con fallback, Save-Data con caricamento esplicito, download CV, metadati/social card, licenze, console pulita e overflow orizzontale. axe-core è iniettato con `page.addScriptTag`: zero violazioni serie/critiche (osservate zero violazioni totali) su pagina e dialogo.
- **Lighthouse:** emulazione mobile di default, report locali; punteggi, metriche e deviazioni motivate sono in [`docs/STATUS.md`](docs/STATUS.md). SEO ora supera il target (100); resta la sola deviazione performance per la variabilità headless.
- **CI:** [`.github/workflows/ci.yml`](.github/workflows/ci.yml) su push `main`, pull request e manuale: Node da `.nvmrc`, `npm ci`, `npx playwright install --with-deps chromium`, typecheck, lint, lint:css, format:check, test unitari, build, E2E, Lighthouse e upload dei report. Il deploy è in [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml).

## Struttura

```text
AGENTS.md              entrypoint e regole per agenti
docs/                  architettura, arte, contenuti, stato
.github/workflows/     ci.yml (verifica completa + report), deploy.yml (GitHub Pages)
e2e/                   support (console guard, axe), smoke, navigation, projects, motion-resilience, content, a11y
scripts/               lighthouse.mjs, capture-og.mjs, copy-licenses.mjs
public/                favicon.svg, robots.txt, og.png, cv/cv.pdf, media/projects/*.webp
src/main.ts            entry client: font, stili, scroll engine, scena lazy dopo load + primo paint
src/content/           dati reali tipizzati, validazione
src/ui/                renderStatic, asset SVG, navigazione, barra avanzamento, enhance, projectDialog, motion, lazyMedia
src/scroll/            ancore pure, ScrollJourney (Lenis + loop RAF unico)
src/drive/             DriveSource e ScrollDriveSource
src/styles/            token, base, layout responsive, componenti, motion
src/scene/             route, renderer, camera, qualità adattiva, HUD dev, camper, mondo (strada, terreno, scatter, landmark, atmosfera, polvere)
src/config.ts          base URL, assetUrl, costanti sito
index.html             template con segnaposto per il prerender
playwright.config.ts   progetti desktop/mobile, webServer build+preview, report
vite.config.ts         alias "@", plugin prerender e sitemap, split chunk three, config Vitest
tests/                 unit contenuti, prerender/SEO, deep link, media lazy, motion, qualità/adattamento, route, ancore, drive, camera, camper, polvere, mondo
```

La struttura completa è in [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md).

## Documentazione

- [`AGENTS.md`](AGENTS.md) — entrypoint operativo e limiti dei documenti.
- [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) — flussi, mappa file, scalabilità, strategia test/CI e rendering.
- [`docs/ART_DIRECTION.md`](docs/ART_DIRECTION.md) — palette, tipografia, scena, camera, movimento.
- [`docs/CONTENT.md`](docs/CONTENT.md) — come sostituire testi, progetti, esperienze, media, CV e metadati.
- [`docs/STATUS.md`](docs/STATUS.md) — fase corrente, roadmap, decisioni, gotcha e risultati reali dei test.
- [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md) — dipendenze dirette e licenze.

## Deploy

Il sito è pubblicato su GitHub Pages: https://grilloandrea.github.io/my-portfolio/

- **Workflow:** [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml) parte su push `main` o manualmente da Actions → Deploy → Run workflow.
- **Base path:** il workflow calcola `VITE_BASE` (`/` per user/organization site, `/<repo>/` per project site; qui `/my-portfolio/`), esegue `npm ci` e `npm run build`, verifica gli URL con base nella build, poi usa `actions/configure-pages`, `actions/upload-pages-artifact` e `actions/deploy-pages` nell’ambiente `github-pages`.
- **Permessi:** `contents: read` nel job di build; `pages: write` e `id-token: write` solo nel job di deploy; concorrenza `pages` con `cancel-in-progress: false`.
- **Configurazione GitHub:** Settings → Pages → Source = GitHub Actions (già attivo). Dopo il push attendere la run Deploy e verificare l’URL live.
- **SEO:** `profile.siteUrl` in `src/content/profile.ts` e `public/robots.txt` puntano all’URL di produzione; canonical, Open Graph, JSON-LD e `sitemap.xml` sono generati in build.

## Licenze

Il codice del portfolio non ha ancora una licenza propria: la scelta spetta al proprietario. Le dipendenze e i font sono open source; dettagli in [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md). La build copia notices e testi delle licenze dirette in `dist/licenses/`.
