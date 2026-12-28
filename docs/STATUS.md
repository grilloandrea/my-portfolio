# Stato

Fase attuale: **#13 completata — contenuti reali, SEO, social card e polish finale**.
Prossimo prompt: **#14 Deploy GitHub Pages e verifica live**.
Repo: `https://github.com/grilloandrea/my-portfolio` (pubblico, `main` tracciato, tag `v0.1.0` e `v0.2.0` pubblicati). URL produzione: non configurato; `profile.siteUrl` resta `null`.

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
- [ ] #14 Deploy GitHub Pages e verifica live
- [ ] Bonus: Guida libera opzionale (dopo `v1.0.0`)

## Decisioni recenti

- Stack invariato: Vite 8.4.6 (Rolldown) + TypeScript 6.0.3 strict + Three 0.188 vanilla + Lenis 1.3.32; UI prerenderizzata via plugin Vite; font self-hosted Fraunces/Manrope (OFL-1.1); nessun post-processing. Node `>=22.19.0`. Nessuna nuova dipendenza #13.
- #13 contenuti: profilo, bio, competenze ed esperienze estratti localmente da `public/cv/cv.pdf` (pypdf in directory temporanea, nessun upload); nome **Andrea Grillo**, ruolo Junior Software Developer, Arluno (MI), email e LinkedIn dal CV; telefono, data di nascita e indirizzo privato non pubblicati. GitHub e `siteUrl` restano `null`; `cvUrl: 'cv/cv.pdf'`. `Experience.highlights`/`stack` sono opzionali per non inventare dettagli assenti dal CV.
- #13 progetti: **Arbiter Desk** (`app`, GitHub, nessuna demo), **IT Helpdesk** (`web-app`, featured, GitHub + demo Render/Neon con nota registrazione gratuita e standby), **R.M.P** (`web-app`, GitHub, nessuna demo). Label categoria `app` → “App”. Media reali in WebP (7 file, 24–64 KB) da JPG sorgente spostati in `artifacts/source-media/` (ignorata); `rmp-03.jpg` verticale non utilizzato e non pubblicato.
- #13 SEO/OG: `renderHeadTags` emette title, description, robots `index, follow`, Open Graph, Twitter card e JSON-LD `Person`; canonical, `og:url`, `og:image` assoluto, JSON-LD `url`/`image` e `sitemap.xml` (plugin Vite) compaiono solo con `siteUrl`. `public/og.png` 1200×630 generata da `npm run og` (`scripts/capture-og.mjs`, Playwright, font self-hosted, Tavola 01). `noindex` rimosso; `test:lighthouse` usa `--allow=performance` (SEO non più derogato).
- #13 licenze: `scripts/copy-licenses.mjs` eseguito da `npm run build` copia `THIRD_PARTY_NOTICES.md` e 21 file di licenza delle 20 dipendenze dirette in `dist/licenses/` (cartella generata, ignorata). `THIRD_PARTY_NOTICES.md` aggiornato con le versioni effettive.
- #13 polish: colonna media dei dialoghi desktop su carta (niente blocco beige vuoto sotto le immagini singole); nessun redesign, nessuna modifica a scena, camera, tier, motion o accessibilità.

## Gotcha attivi

- `siteUrl` è `null`: in `dist/index.html` non devono comparire `rel="canonical"`, `og:url`, `og:image`, `twitter:image` né `sitemap.xml`; al #14 impostare l'URL GitHub Pages reale, aggiornare `robots.txt` con `Sitemap:` e rigenerare la build. `public/og.png` esiste già e va rigenerata con `npm run og` se cambiano nome, ruolo o progetti.
- `dist/licenses/` è generata da `npm run build`; non versionarla. I JPG sorgente e `rmp-03.jpg` stanno in `artifacts/source-media/` (ignorata) e non devono entrare nello staging. `public/media/projects/` contiene solo i 7 WebP usati.
- `e2e/content.spec.ts` contiene stringhe negative (“Andrea Rossi”, “Taccuino di viaggio”, “example.com”) per verificare l'assenza dei vecchi placeholder nel body; i test unitari usano URL `example.org` come fixture di validazione/SEO. Nessuno raggiunge `dist/`. `tests/motion.test.ts` usa dati sintetici “4 progetti” per `formatProjectCount`, non contenuti del sito.
- Prettier globale fallisce sulla cache `.vs/` non tracciata (lasciata intatta): usare il check sui file di progetto. `stylelint` solo `src/**/*.css`; test unit via Vitest (node). Con npm 12 usare `npx vite --host ...`; niente `npm audit fix --force`. `artifacts/`, `playwright-report/`, `test-results/` sono ignorati; non committare report né browser.
- Playwright/Vite #12: `npm run test:e2e` fallisce se la porta 4173 è occupata (`reuseExistingServer:false`) e Vite 8 rifiuta un secondo preview sullo stesso progetto senza `--bypass-lock`; Playwright headless shell usa SwiftShader e NON espone `KHR_parallel_shader_compile`, quindi gli E2E coprono il percorso sincrono; il percorso `compileAsync` va verificato su Chrome hardware (Lighthouse e QA manuale #12). I warning `GL Driver Message` del driver GL headless non sono dell'app. `page.goto`/`expect` Playwright hanno timeout 30 s/10 s (test 60 s): con WebGL software le azioni sono lente. `test:lighthouse` richiede `dist/` aggiornata (`npm run build`).
- Lighthouse #13: `test:lighthouse` (con `--allow=performance`) ha dato Performance 91–93, A11y 100, BP 100, SEO 100; `test:lighthouse:strict` ha dato Performance 79 (TBT 910 ms) per la nota variabilità del processo GPU/compilazione headless. La deviazione performance resta documentata; non dichiarare un punteggio stabile senza ripetere la misura.
- Tre 0.188: `PCFShadowMap`; `mergeGeometries` solo geometrie non indexed con stessi attributi; `WebGLShadowMap` ricrea la shadow map solo se `shadow.map === null` → al cambio `mapSize` disporre depthTexture + map e azzerare `shadow.map`; al toggle ombre marcare `material.needsUpdate = true`; dopo `webglcontextrestored` non chiamare `dispose()` sulla vecchia shadow map (solo `sun.shadow.map = null`). `compileAsync` non precompila i depth material dello shadow pass; `finishCompile` chiama `measure(true)`.
- Loop/scroll: niente `scroll-behavior: smooth` CSS; `ScrollJourney.sync()` salta tutto se `layout === syncedLayout` e `scrollY` invariato; `visibilitychange` azzera `lastTickTime` e `adaptive.reset()`; a riposo 0 rAF (coda brezza 2,4 s); in headless lento la simulazione avanza a dt clampato 0,05 s. L'adattamento usa `deltaSeconds*1000` clampato dal loop (≤50 ms): frame peggiori di 20 fps saturano a 50 ms; cooldown in tempo attivo; carico lieve high→medium e poi 60 fps resta medium (fascia morta). In reduced i frame di scroll non alimentano l'adattamento.
- Save-Data/HUD: `main.ts` legge `readQualitySignals().saveData` e non importa `createJourney` finché non si preme `[data-scene-load]`; `createJourney({ ignoreSaveData: true })` ricalcola il tier; dopo import fallito il pulsante torna visibile con label retry. `devHud.ts` solo con `import.meta.env.DEV && ?debug=1`; verificare che `dist/assets` non contenga chunk/stringhe HUD. In QA `navigator.connection.saveData` si emula con `addInitScript`, `hardwareConcurrency` con `Emulation.setHardwareConcurrencyOverride`.
- Lazy media: i test `renderStatic` si aspettano `data-lazy-src`/`data-lazy-poster` (non `src`/`poster`) nei dialoghi e `data-lazy-poster` nel video card; `projectDialog` idrata prima di `showModal`; `enhance` osserva i media card esclusi i dialoghi; senza JS le card restano usabili (img `src` lazy, video `preload=none`). I media reali #13 sono immagini WebP; il supporto video resta testato con fixture.
- Reduced motion/dialoghi/camera: `ScrollJourney` crea/disfà Lenis sul cambio `matchMedia`; scena/drive/camera usano `snap`, `dust.clear()`, `ambient.applyTime(0)`; `motion.ts` annulla le WAAPI e riarma il reveal sotto piega; nessun listener preferenza duplicato. `:active` dopo `@media (hover:hover)`; header desktop `min-height: calc(var(--header-height) - 1px)` + wrap; skip link `matrix(1,0,0,1,0,0)`; progress bar senza transizioni; `<dialog>` nativo, niente focus trap JS, chiusura `replaceState`, `data-lenis-prevent`, focus/scroll al rAF; `CAMERA_SHOTS` per ogni landmark; scatter/nuvole `frustumCulled=false`; `turn` positivo = destra (+X).

## Test e Lighthouse #13 (risultati reali)

- Data: 2026-12-28. Ambiente: Windows, Node 22.23.5, npm 12.2.3, Chrome installato `C:\Program Files\Google\Chrome\Application\chrome.exe` con GPU NVIDIA RTX 2070 SUPER (ANGLE D3D11, `KHR_parallel_shader_compile`); Playwright 1.66.1 Chromium headless shell (SwiftShader); Lighthouse 13.9.1 su preview locale (`127.0.0.1:4183`).
- **Unit (`npm run test:run`):** 110/110 in 13 file (`content` 13, `renderStatic` 11, `projectDialog` 2, `motion` 5, `quality` 2, `adaptiveQuality` 5, `route` 11, `anchors` 8, `drive` 9, `cameraRig` 14, `car` 10, `dust` 7, `world` 13). Coprono contenuti reali, link, media, SEO/JSON-LD/sitemap condizionati a `siteUrl`, escaping e validazione.
- **E2E (`npm run test:e2e`):** 36/36 (18 scenari × 2 progetti: desktop 1440×900, mobile 390×844 touch DSF 2) in due esecuzioni consecutive (~1,8 min ciascuna). Copertura: smoke, navigazione, filtri/dialoghi/deep link/cronologia, reduced motion live, assenza WebGL, Save-Data, download CV reale (`%PDF-`, `cv.pdf`), metadati/JSON-LD/OG 1200×630, licenze in `dist/licenses`, assenza placeholder, axe-core (0 violazioni), console pulita e overflow.
- **Lighthouse mobile:** `npm run test:lighthouse` (con `--allow=performance`) → report finale salvato **Performance 91, Accessibility 100, Best Practices 100, SEO 100**; FCP 0,8 s, LCP 0,8 s, TBT 390 ms, CLS 0, Speed Index 1,4 s (run precedente: Performance 93, TBT 320 ms, SI 1,5 s). `npm run test:lighthouse:strict` → Performance 79 (TBT 910 ms), A11y/BP/SEO 100: la variabilità del TBT headless resta la sola deviazione documentata. Report in `artifacts/lighthouse/mobile.report.{html,json}` (ignorati).
- **Link e asset:** GitHub `arbiter-desk`, `IT-Helpdesk`, `rmp-mini-dam` → HTTP 200; demo Render → HTTP 200 (senza creare account); LinkedIn → HTTP 999 (blocco bot, URL dal CV); `public/og.png` 1200×630 (145,6 KB); `public/cv/cv.pdf` 594.155 byte; `dist/cv/cv.pdf` presente; `dist/licenses` con notices + 21 file.
- **Build #13:** HTML 64,76 kB (12,55 gzip), CSS 51,41 kB (12,16 gzip), main 53,99 kB (16,81 gzip), `createJourney` 76,91 kB (28,31 gzip), `three` 583,02 kB (146,18 gzip); nessun HUD in `dist`; nessun `noindex`, canonical, `og:url`, `og:image` o sitemap con `siteUrl` null.

## Ultima verifica

- `npm run typecheck`, `lint`, `lint:css`, `test:run` (110/110), `build` OK; Prettier sui file di progetto OK; limiti righe `.md` rispettati.
- `npm run test:e2e`: 36/36 in due esecuzioni consecutive; `npm run test:lighthouse` esce 0 con report finale 91/100/100/100; `npm run test:lighthouse:strict` fallisce come atteso sulla sola performance (79).
- QA visiva desktop/mobile: hero, progetti, dialoghi IT Helpdesk/R.M.P, contatti; nessun overflow; colonna media dialoghi su carta.

## Limiti residui e prossimo #14

- Misure solo su questa macchina (Chrome headless/GPU locale, Playwright Chromium SwiftShader): Safari/Firefox, 120 Hz, GPU mobili e rete mobile reale non verificati; Lighthouse headless mostra variabilità del TBT; il percorso `KHR_parallel_shader_compile` non è coperto dagli E2E automatici.
- `siteUrl` resta `null`: canonical, `og:url`, `og:image` assoluto, JSON-LD `url`/`image`, `sitemap.xml` e riga `Sitemap:` in `robots.txt` saranno attivati al #14 con l'URL GitHub Pages reale. GitHub personale resta `null` (non presente nel CV); LinkedIn ed email sono pubblicati dal CV.
- Prossimo #14: workflow GitHub Pages, `siteUrl` reale, verifica live di build/asset/SEO/OG, tag `v1.0.0` solo quando richiesto.
