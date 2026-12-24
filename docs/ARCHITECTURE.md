# Architettura

## Stato e principi

- **Presente (#1–#3):** `index.html` (template con segnaposto), `vite.config.ts` (plugin prerender, base, alias, Vitest), `src/main.ts` (font + CSS), `src/content/*`, `src/config.ts`, `src/ui/{renderStatic,html,assets}.ts`, `src/styles/{tokens,base,layout,components}.css`, `tests/{content,renderStatic}.test.ts`.
- **Previsto (#4+):** scroll, scena 3D, camera, drive, dialoghi, motion, E2E, workflow. Non assumere che esistano prima del prompt che li crea.
- `src/content` contiene dati, tipi e validazione: non importa Three.js, DOM o config.
- `src/ui` rende HTML statico e aggiunge interazioni progressive; `src/scene` non possiede contenuti editoriali.
- `src/scroll` traduce documento e ancore in avanzamento normalizzato; nessuna coordinata di tappa fuori da `route.ts`.
- `src/styles` è mobile-first: breakpoint desktop `68rem`, card/passaporto compatti da `40rem`.
- I moduli importati da `vite.config.ts` usano estensioni `.ts` esplicite (config loader nativo di Vite); `src/content` e `src/ui` restano senza dipendenze DOM.

## Flussi

```text
template index.html (<!--app-head-->, <!--app-html-->) + content
  -> plugin Vite transformIndexHtml (order: 'pre') -> injectPortfolioHtml
     -> renderHeadTags + renderStatic(content, { base }) -> dist/index.html completo
  -> src/main.ts: font Fontsource + tokens/base/layout/components + data-ready
  -> (dal #4) scene-host: canvas + fallback SVG, poi Three in import dinamico

content/stops -> buildRoute(stops) -> stop frame (posizione, tangente, piazzola)
                                    -> road/terrain/scatter/landmarks/camera
DOM anchors -> ScrollJourney -> targetU -> ScrollDriveSource -> DriveFrame -> car + cameraRig
```

- La lunghezza del documento è data dalle sezioni HTML; il canvas fixed non impone altezze.
- L'HTML attivo segue lo scroll reale; l'inerzia riguarda solo il movimento 3D.
- Deep link progetti: `?progetto=<slug>` via History API, senza router.
- Base pubblica: `VITE_BASE` (env/.env) normalizzato in `vite.config.ts` (`/`, `/repo/`, `./`) e passato sia a Vite sia a `renderStatic`; `resolveAssetUrl(base, path)` risolve media e CV. `src/config.ts` espone `BASE_PATH`, `siteConfig` e `assetUrl()` al codice browser.

## Prerender e UI statica (#3)

- `src/ui/html.ts`: `escapeHtml` per testo e attributi, `renderAttributes` (omette `null`/`false`, supporta booleani), `joinClassNames`.
- `src/ui/renderStatic.ts`: funzioni pure senza DOM. `renderHeadTags` genera title, description e `robots noindex`; `renderStatic` genera skip link, scene host, header/nav, cinque sezioni e footer; `injectPortfolioHtml` sostituisce i segnaposto e lancia errore se mancano.
- Semantica: un solo `h1` (hero), `h2` per le altre quattro tappe, `h3`/`h4` per timeline, card, competenze e contatti; ogni `<section>` ha `aria-labelledby`; skip link “Vai al contenuto” è il primo focusabile.
- Contenuti condizionali: link progetto, email, social e CV compaiono solo se valorizzati; con tutti i contatti `null` la tappa finale mostra “Recapiti in arrivo”. `media[0]` diventa `<img>` o `<video preload="none">`; senza media la card usa una tavola SVG per categoria.
- `src/ui/assets.ts`: icone SVG locali, illustrazione statica “Tavola 01” (colline, strada, cinque landmark, auto, rosa dei venti), quattro tavole progetto (web-app, tool, app, experiment) e `resolveAssetUrl`.
- `index.html` contiene solo meta base, favicon, segnaposto e `main.ts`; `dist/index.html` è completo senza JavaScript (~62 kB, ~14 kB gzip). `meta robots noindex` resta fino a #13.
- Host scena: `[data-scene-host]` con `<canvas data-scene-canvas>` (opacità 0, pronto per Three) sopra `[data-scene-fallback]` con l'SVG statico; nessun import Three.js.
- CSS importati in ordine da `src/main.ts`: `tokens.css` → `base.css` → `layout.css` → `components.css`; classi BEM. Stylelint consente BEM e disattiva `no-descending-specificity`.
- Responsive: sotto `68rem` header compatto 5.25rem, scena fissa in alto `clamp(18rem, 42svh, 24rem)` con bordo carta e foglio sottostante; da `68rem` scena fissa a viewport e pannelli alternati `data-layout`. Da `40rem` card orizzontali e fatti passaporto su due colonne; su desktop con altezza ≤48rem la hero si compatta.
- Focus: outline 3px `--color-focus` offset 3px; smooth scroll solo senza `prefers-reduced-motion`; nessun listener, RAF o observer ancora registrato.

## Contratti principali

```ts
interface DriveFrame {
  position: THREE.Vector3;
  forward: THREE.Vector3;
  speed: number;
  acceleration: number;
  steering: number;
  progress: number;
}
interface DriveSource {
  update(deltaSeconds: number): DriveFrame;
  dispose(): void;
}
```

- V1: sola `ScrollDriveSource`. `FreeDriveSource` è il gancio futuro, fuori perimetro V1.
- Schema dei contenuti: fonte unica in `src/content/types.ts`; export pubblico in `src/content/index.ts`.
- `PortfolioContent`: `profile`, `experiences`, `projects`, `stops`. `profile` include `skills`, `contacts.email`, `socials`, `siteUrl`, `cvUrl`; `Project` include `links.live|github` e `media?`; `route?` è sullo stop.

## Schema e invarianti contenuti (#2)

- `src/content/index.ts` esporta dati, `content`, `validateContent`, `assertContentValid` e `ContentValidationError`; l'asserzione gira all'import e fallisce con l'elenco dei percorsi invalidi.
- Collezioni: 3 esperienze, 4 progetti, 5 tappe (`hero → about → experience → projects → contact`), 3 gruppi di competenze. `hero` solo in apertura, `contact` solo in chiusura.
- Slug/ID kebab-case e univoci nella rispettiva collezione: `projects[].slug`, `experiences[].id`, `stops[].id`, `profile.skills[].id`.
- Riferimenti validi: `kind` in `JOURNEY_STOP_KINDS`, `layout` in `JOURNEY_LAYOUTS`, `landmark` in `LANDMARK_KINDS`, `accent` in `SCENE_ACCENTS`, `category` in `PROJECT_CATEGORIES`; label italiane in `PROJECT_CATEGORY_LABELS`.
- `scene.seed` intero ≥ 0; `route?` accetta `length?` finito > 0, `turn?` e `rise?` finiti; campi assenti = default di `route.ts`.
- URL: `links.live|github`, `socials.github|linkedin`, `siteUrl` = URL `http(s)` assoluto o `null`; `contacts.email` = email valida o `null`.
- Asset: `media[].src`, `media[].poster`, `cvUrl` = percorsi relativi a `public/` (no slash iniziale, schema, query o `..`) oppure `null` per `cvUrl`.
- Media: `image | video`, lista non vuota; `alt` non vuoto, `width`/`height` interi positivi; `video` richiede `poster` e `preload: 'none'`.
- Testi e liste (`bio`, `highlights`, `stack`, `items`, campi editoriali) non vuoti; `year` intero 2000–2100; `availability` può essere `null`.
- Placeholder #2: nessun link inventato; email, social, sito, CV e link progetti restano `null` finché non esistono valori reali.

## Mappa file

| Area    | File                                                                                                                                           | Responsabilità                                               |
| ------- | ---------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| content | `types.ts`, `profile.ts`, `experience.ts`, `projects.ts`, `journey.ts`, `index.ts`                                                             | Tipi, registry, dati, validazione, export unico              |
| config  | `src/config.ts`, `vite.config.ts`                                                                                                              | Base URL browser, plugin prerender, alias, Vitest            |
| ui      | `renderStatic.ts`, `html.ts`, `assets.ts` (presenti); `enhance.ts`, `navigation.ts`, `progress.ts`, `projectDialog.ts`, `motion.ts` (previsti) | Prerender statico, SVG, escaping; poi dialoghi e motion      |
| styles  | `tokens.css`, `base.css`, `layout.css`, `components.css` (presenti); `motion.css` (previsto)                                                   | Design system, layout responsive, componenti                 |
| tests   | `tests/content.test.ts`, `tests/renderStatic.test.ts` (presenti); unit/E2E successivi                                                          | Unit contenuti, prerender, validazione; poi route/scroll/E2E |
| scroll  | `ScrollJourney.ts`, `anchors.ts`                                                                                                               | Anchor di sezione, `targetU`, resize/font reflow             |
| scene   | `createJourney.ts`, `renderer.ts`, `route.ts`, `quality.ts`, `resources.ts`, `materials.ts`                                                    | Bootstrap scena, curva, tier, lifecycle                      |
| camera  | `cameraRig.ts`                                                                                                                                 | Shot di tappa, lookahead, smorzamento                        |
| drive   | `DriveSource.ts`, `ScrollDriveSource.ts`                                                                                                       | Contratto e inseguimento elastico dello scroll               |
| car     | `car/createCar.ts`, `car/animateCar.ts`                                                                                                        | Low-poly procedurale, ruote, sterzo, rollio, luci            |
| world   | `world/createWorld.ts`, `terrain.ts`, `road.ts`, `scatter.ts`, `landmarks.ts`, `ambient.ts`, `dust.ts`                                         | Strada, terreno, instancing, landmark, atmosfera             |
| scripts | `scripts/copy-licenses.mjs`, `scripts/capture-og.mjs`                                                                                          | Licenze in build, OG image locale (previsti)                 |

## Scalabilità

- **Nuovo progetto:** aggiungi un oggetto a `projects.ts`; card, tavola di categoria (o media reale) e futuri dialoghi derivano dai dati.
- **Nuova categoria:** estendi `PROJECT_CATEGORIES` e `PROJECT_CATEGORY_LABELS` in `types.ts` e aggiungi la tavola in `assets.ts`.
- **Nuova esperienza:** aggiungi un oggetto a `experience.ts`; timeline e conteggi seguono.
- **Nuova tappa:** inserisci uno `JourneyStop` in `journey.ts` (prima di `contact`) con landmark registrato; HTML, menu, curva, piazzole, segnali e camera seguono.
- **Nuovo `kind`/landmark:** aggiungi dato e registry, poi il ramo in `renderStopBody` e/o il builder nel registry dedicato.
- **CV:** file in `public/cv/cv.pdf` + `profile.cvUrl = 'cv/cv.pdf'`; se `null`, il canale non appare.
- **Media:** file in `public/media/projects/`, percorso relativo in `media[].src`; `resolveAssetUrl` applica la base.
- `buildRoute(stops)` userà `route.length/turn/rise` o default deterministici; rigenera i frame a ogni modifica.

## Rendering, performance e resilienza

- Import dinamico di Three dopo il primo paint; `prefers-reduced-motion`, `Save-Data`, WebGL assente o contesto perso portano a fallback/qualità statici.
- DPR max 1.75 desktop / 1.5 mobile, riduzione adattiva con isteresi; pausa con `document.hidden`.
- Un solo loop RAF condiviso con Lenis; `dt` limitato; zero allocazioni evitabili nel frame.
- `InstancedMesh` per scatter, materiali/geometrie condivisi, una shadow map, nessun post-processing.
- Budget: ~60 fps desktop integrato, ~30 fps mobile; <=150k triangoli e <=100 draw call in alta.
- Cleanup di RAF, observer, listener, geometrie, materiali e texture anche in HMR.

## Test e verifiche

- `npm run typecheck`, `npm run lint`, `npm run lint:css`, `npm run format:check`, `npm run test:run`, `npm run build`.
- Unit #2: `tests/content.test.ts` (13 test) copre dati, link assenti, URL/asset/media/route e fallimenti (slug/ID duplicati, hero/contact, riferimenti).
- Unit #3: `tests/renderStatic.test.ts` (7 test) copre struttura, dati, link assenti, link/media/CV/base, escaping, iniezione head/body, errore segnaposto.
- Unit successive: route (stop ordinati, niente NaN), mapping scroll, resize. E2E (#12): Chromium desktop/mobile, dialoghi, deep link, reduced motion, no-WebGL, console pulita, axe.
- Verifiche #3: 1440×900, 1280×720, 768×1024, 390×844, 360×800 senza overflow, focus visibile, testo selezionabile, console pulita.
- Non dichiarare metriche non misurate; registrarle in `docs/STATUS.md` in modo sintetico.
