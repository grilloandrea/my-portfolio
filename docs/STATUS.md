# Stato

Fase attuale: **#14 completata — deploy GitHub Pages e verifica live. V1 completata.**
Repo: `https://github.com/grilloandrea/my-portfolio` (pubblico, `main` tracciato). URL live: **https://grilloandrea.github.io/my-portfolio/**.
`profile.siteUrl` è valorizzato con l’URL live; tag `v1.0.0` pubblicato al termine della verifica live.

## Roadmap

- [x] #1 Bootstrap, tooling, Git e documentazione
- [x] #2 Modello dati tipizzato e placeholder realistici
- [x] #3 Prerender HTML e design system editoriale responsive
- [x] #4 Fondazioni Three.js, route data-driven e fallback WebGL
- [x] #5 Scroll engine, ancore e sincronizzazione del percorso
- [x] #6 Veicolo procedurale (camper compatto) e dinamica veicolare
- [x] #7 Terreno, landmark data-driven e mondo vivo
- [x] #8 Camera cinematografica e composizione per tappa
- [x] #9 Progetti, modali accessibili, deep link e contatti
- [x] #10 Micro-interazioni, motion UI e accessibilità del movimento
- [x] #11 Performance adattiva e resilienza WebGL
- [x] #12 Test automatici, axe, Lighthouse, CI e release candidate (`v0.2.0`)
- [x] #13 Contenuti reali, SEO, social card e polish finale
- [x] #14 Deploy GitHub Pages e verifica live (`v1.0.0`)
- [ ] Bonus: Guida libera opzionale (dopo `v1.0.0`)

## Decisioni recenti

- Stack invariato: Vite 8.4.6 (Rolldown) + TypeScript 6.0.3 strict + Three 0.188 vanilla + Lenis 1.3.32; UI prerenderizzata via plugin Vite; font self-hosted Fraunces/Manrope (OFL-1.1); nessun post-processing. Node `>=22.19.0`. Nessuna nuova dipendenza #14.
- #14 deploy: `.github/workflows/deploy.yml` su push `main` e `workflow_dispatch`; `permissions: contents: read`; concorrenza `pages` con `cancel-in-progress: false`; job build con Node da `.nvmrc`, `npm ci`, `VITE_BASE` calcolato (`/` per user/organization site, `/<repo>/` per project site; qui `/my-portfolio/`), `npm run build`, verifica base path, `actions/configure-pages`, `actions/upload-pages-artifact`; job deploy con `pages: write`, `id-token: write`, ambiente `github-pages` e `actions/deploy-pages`.
- #14 SEO: `profile.siteUrl = 'https://grilloandrea.github.io/my-portfolio/'`; `public/robots.txt` contiene `Sitemap: https://grilloandrea.github.io/my-portfolio/sitemap.xml`; canonical, `og:url`, `og:image`, `twitter:image`, JSON-LD `url`/`image` e `sitemap.xml` sono emessi in build con URL assoluti. `renderHeadTags` mantiene il comportamento condizionato se `siteUrl` torna `null`.
- #14 perimetro: nessun redesign, nessuna modifica a scena, camera, tier, motion o accessibilità; solo workflow, configurazione SEO, test e documentazione.
- #13 contenuti: profilo, bio, competenze ed esperienze estratti localmente da `public/cv/cv.pdf`; nome **Andrea Grillo**, ruolo Junior Software Developer, Arluno (MI), email e LinkedIn dal CV; telefono, data di nascita e indirizzo privato non pubblicati. GitHub resta `null`; `cvUrl: 'cv/cv.pdf'`.
- #13 progetti: **Arbiter Desk** (`app`, GitHub, nessuna demo), **IT Helpdesk** (`web-app`, featured, GitHub + demo Render/Neon con nota registrazione gratuita e standby), **R.M.P** (`web-app`, GitHub, nessuna demo). Media reali in WebP (7 file, 24–64 KB); JPG sorgente in `artifacts/source-media/` (ignorata).
- #13 SEO/OG/licenze: `public/og.png` 1200×630 generata da `npm run og`; `scripts/copy-licenses.mjs` eseguito da `npm run build` copia notices e 21 file di licenza in `dist/licenses/` (generata, ignorata).

## Gotcha attivi

- `VITE_BASE` di produzione è `/my-portfolio/`: la build locale/E2E usa `/`, quindi per verificare il base path reale serve `VITE_BASE=/my-portfolio/ npm run build` e una preview dedicata. Il workflow di deploy calcola il base path da `GITHUB_REPOSITORY` (repo = owner → `/`, altrimenti `/<repo>/`) e verifica gli URL con base in `dist/index.html`.
- `profile.siteUrl` è hardcoded all’URL GitHub Pages reale: se cambiano dominio o nome repository vanno aggiornati `profile.ts`, `public/robots.txt`, i test e la verifica del workflow. Con `siteUrl` valorizzato canonical/OG/JSON-LD/sitemap sono sempre emessi; il caso `null` resta coperto dai test unitari.
- `dist/licenses/` è generata da `npm run build`; non versionarla. `artifacts/`, `playwright-report/`, `test-results/`, `dist/` sono ignorati; `.vs/` è una cache locale preesistente non tracciata da non committare. Prettier globale fallisce su `.vs/`: usare il check sui file di progetto. `stylelint` solo `src/**/*.css`; test unit via Vitest node.
- `e2e/content.spec.ts` contiene stringhe negative (“Andrea Rossi”, “Taccuino di viaggio”, “example.com”) per verificare l’assenza dei vecchi placeholder nel body; i test unitari usano URL `example.org` come fixture. Nessuno raggiunge `dist/`. `tests/motion.test.ts` usa dati sintetici “4 progetti” per `formatProjectCount`.
- Playwright/Vite: `npm run test:e2e` fallisce se la porta 4173 è occupata (`reuseExistingServer:false`) e Vite 8 rifiuta un secondo preview sullo stesso progetto senza `--bypass-lock`; Playwright headless shell usa SwiftShader e NON espone `KHR_parallel_shader_compile`, quindi gli E2E coprono il percorso sincrono; il percorso `compileAsync` va verificato su Chrome hardware (Lighthouse/QA). I warning `GL Driver Message` del driver GL headless non sono dell’app. `test:lighthouse` richiede `dist/` aggiornata.
- Lighthouse #13: `test:lighthouse` (con `--allow=performance`) ha dato Performance 91–93, A11y 100, BP 100, SEO 100; `test:lighthouse:strict` ha dato Performance 79 (TBT 910 ms) per la variabilità del processo GPU/compilazione headless. La deviazione performance resta documentata; non dichiarare un punteggio stabile senza ripetere la misura.
- Tre 0.188: `PCFShadowMap`; `mergeGeometries` solo geometrie non indexed con stessi attributi; `WebGLShadowMap` ricrea la shadow map solo se `shadow.map === null` → al cambio `mapSize` disporre depthTexture + map e azzerare `shadow.map`; al toggle ombre marcare `material.needsUpdate = true`; dopo `webglcontextrestored` non chiamare `dispose()` sulla vecchia shadow map (solo `sun.shadow.map = null`). `compileAsync` non precompila i depth material dello shadow pass; `finishCompile` chiama `measure(true)`.
- Loop/scroll: niente `scroll-behavior: smooth` CSS; `ScrollJourney.sync()` salta tutto se `layout === syncedLayout` e `scrollY` invariato; `visibilitychange` azzera `lastTickTime` e `adaptive.reset()`; a riposo 0 rAF (coda brezza 2,4 s); in headless lento la simulazione avanza a dt clampato 0,05 s. L’adattamento usa `deltaSeconds*1000` clampato dal loop (≤50 ms); cooldown in tempo attivo; carico lieve high→medium e poi 60 fps resta medium (fascia morta). In reduced i frame di scroll non alimentano l’adattamento.
- Save-Data/HUD: `main.ts` legge `readQualitySignals().saveData` e non importa `createJourney` finché non si preme `[data-scene-load]`; `createJourney({ ignoreSaveData: true })` ricalcola il tier; dopo import fallito il pulsante torna visibile con label retry. `devHud.ts` solo con `import.meta.env.DEV && ?debug=1`; verificare che `dist/assets` non contenga chunk/stringhe HUD.
- Lazy media: i test `renderStatic` si aspettano `data-lazy-src`/`data-lazy-poster` (non `src`/`poster`) nei dialoghi e `data-lazy-poster` nel video card; `projectDialog` idrata prima di `showModal`; `enhance` osserva i media card esclusi i dialoghi; senza JS le card restano usabili. I media reali #13 sono immagini WebP; il supporto video resta testato con fixture.
- Reduced motion/dialoghi/camera: `ScrollJourney` crea/disfà Lenis sul cambio `matchMedia`; scena/drive/camera usano `snap`, `dust.clear()`, `ambient.applyTime(0)`; `motion.ts` annulla le WAAPI e riarma il reveal sotto piega; nessun listener preferenza duplicato. `:active` dopo `@media (hover:hover)`; header desktop `min-height: calc(var(--header-height) - 1px)` + wrap; skip link `matrix(1,0,0,1,0,0)`; progress bar senza transizioni; `<dialog>` nativo, niente focus trap JS, chiusura `replaceState`, `data-lenis-prevent`, focus/scroll al rAF; `CAMERA_SHOTS` per ogni landmark; scatter/nuvole `frustumCulled=false`; `turn` positivo = destra (+X).

## Test e verifica #14 (risultati reali)

- Data: 2026-12-28. Ambiente: Windows, Node 22.23.5, npm 12.2.3, Chrome installato con GPU NVIDIA RTX 2070 SUPER; Playwright 1.66.1 Chromium headless shell (SwiftShader); Lighthouse 13.9.1.
- **Locale:** `npm ci`, `npm run typecheck`, `npm run lint`, `npm run lint:css`, `npm run test:run` (110/110 in 13 file), `npm run test:e2e` (36/36: 18 scenari × 2 progetti desktop/mobile), `npm run build` OK; Prettier sui file di progetto OK; limiti righe `.md` rispettati.
- **Base path produzione:** build con `VITE_BASE=/my-portfolio/` e preview dedicata: HTML prerenderizzato, CSS/JS/font, media WebP, CV, `og.png`, `favicon.svg`, `sitemap.xml`, `robots.txt` e `licenze` sotto `/my-portfolio/`; deep link `?progetto=it-helpdesk` e dialoghi funzionanti; nessun URL radice `/assets`, `/media`, `/cv` o `/og.png` nella build.
- **Live:** workflow CI e Deploy verdi sullo SHA del commit `ci: publish portfolio to github pages`; `https://grilloandrea.github.io/my-portfolio/` risponde HTTP 200; verifica desktop e mobile di titolo/contenuti, canvas e fallback WebGL, dialoghi, deep link progetto, download CV, licenze, canonical/OG/JSON-LD/sitemap assoluti, assenza placeholder, console senza errori e axe-core senza violazioni serie/critiche.
- **Asset live:** `og.png` 1200×630, `cv/cv.pdf` (`%PDF-`), `sitemap.xml`, `licenses/THIRD_PARTY_NOTICES.md` e file di licenza, CSS/JS referenziati dall’HTML: tutti HTTP 200 sotto `/my-portfolio/`.
- **Build #14 (base `/my-portfolio/`):** HTML 65,77 kB (12,68 gzip), CSS 51,52 kB (12,17 gzip), main 54,05 kB (16,85 gzip), `createJourney` 76,91 kB (28,31 gzip), `three` 583,02 kB (146,18 gzip); nessun HUD in `dist`; verifica preview produzione: 93 controlli superati, axe 0 violazioni su pagina e dialogo.

## Ultima verifica

- `git status --short --branch`: `main` allineato a `origin/main`, tag `v1.0.0` pubblicato su `origin`; unico elemento non tracciato `.vs/` (cache locale preesistente, non committata).
- CI e Deploy verdi sul commit di pubblicazione; verifica live completata prima del tag `v1.0.0`.

## Limiti residui

- Misure solo su questa macchina (Chrome headless/GPU locale, Playwright Chromium SwiftShader): Safari/Firefox, 120 Hz, GPU mobili e rete mobile reale non verificati; Lighthouse headless mostra variabilità del TBT; il percorso `KHR_parallel_shader_compile` non è coperto dagli E2E automatici.
- GitHub personale resta `null` (non presente nel CV); LinkedIn ed email sono pubblicati dal CV. LinkedIn risponde HTTP 999 ai bot (URL dal CV).
- `siteUrl` e `robots.txt` sono legati all’URL GitHub Pages attuale: un cambio di dominio o nome repository richiede aggiornamento di dati, test e workflow.
