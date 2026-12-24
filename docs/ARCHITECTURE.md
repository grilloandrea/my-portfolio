# Architettura

## Stato e principi

- **Presente (#1–#4):** `index.html` (template con segnaposto), `vite.config.ts` (prerender, base, alias, Vitest, limite chunk), `src/main.ts` (font, CSS, import dinamico scena), `src/content/*`, `src/config.ts`, `src/ui/{renderStatic,html,assets}.ts`, `src/styles/*`, `src/scene/*` (route, renderer, qualità, materiali, lifecycle, strada, terreno, entry), `tests/{content,renderStatic,route}.test.ts`.
- **Previsto (#5+):** scroll, drive, macchinina, landmark/scatter, camera cinematografica, dialoghi, motion, E2E, workflow. Non assumere che esistano prima del prompt che li crea.
- `src/content` contiene dati, tipi e validazione: non importa Three.js, DOM o config. `src/scene` non possiede contenuti editoriali: legge `stops` da `src/content/journey.ts`.
- `src/ui` rende HTML statico e aggiunge interazioni progressive. `src/scroll` (#5) tradurrà documento e ancore in avanzamento normalizzato; nessuna coordinata di tappa fuori da `route.ts`.
- `src/styles` è mobile-first: breakpoint desktop `68rem`, card/passaporto compatti da `40rem`. I moduli importati da `vite.config.ts` usano estensioni `.ts` esplicite; `src/content` e `src/ui` restano senza dipendenze DOM.

## Flussi

```text
template index.html (<!--app-head-->, <!--app-html-->) + content
  -> plugin Vite transformIndexHtml (order: 'pre') -> injectPortfolioHtml
     -> renderHeadTags + renderStatic(content, { base }) -> dist/index.html completo
  -> src/main.ts: font Fontsource + tokens/base/layout/components + data-ready
  -> dopo il primo paint (doppio rAF + requestIdleCallback): import('./scene/createJourney.ts')
     -> createJourney() -> buildRoute(stops) -> renderer + luci + road + terrain -> data-scene-state="ready"
     -> WebGL2 assente / contesto perso / import fallito -> resta [data-scene-fallback] (Tavola 01)

content/stops -> buildRoute(stops) -> stop frame (posizione, tangente, right, progress, distanza)
                                    -> road + terrain (+ #7 scatter/landmark, #8 camera)
DOM anchors -> ScrollJourney (#5) -> targetU -> ScrollDriveSource (#5) -> DriveFrame -> car (#6) + cameraRig (#8)
```

- La lunghezza del documento è data dalle sezioni HTML; il canvas fixed non impone altezze. L'HTML attivo segue lo scroll reale; l'inerzia riguarderà solo il movimento 3D.
- Deep link progetti: `?progetto=<slug>` via History API, senza router (#9).
- Base pubblica: `VITE_BASE` (env/.env) normalizzato in `vite.config.ts` (`/`, `/repo/`, `./`) e passato sia a Vite sia a `renderStatic`; `resolveAssetUrl(base, path)` risolve media e CV. `src/config.ts` espone `BASE_PATH`, `siteConfig` e `assetUrl()` al codice browser.

## Scena 3D: route, lifecycle, budget (#4)

- **Route (`src/scene/route.ts`):** `buildRoute(stops)` è puro, senza DOM. La prima tappa è all'origine; gli hint `route` delle tappe successive descrivono il tratto che vi arriva: `length` = avanzamento orizzontale (default 20), `turn` = variazione di heading in radianti, positiva verso destra/+X (default 0), `rise` = dislivello Y (default 0). Hint non finiti o `length <= 0` cadono sui default. Curva `CatmullRomCurve3` **centripeta** (`arcLengthDivisions = 64 × tratti`); stop frame con `position`, `tangent`, `right` orizzontale (`tangent × up`), `heading`, `progress` ad arco (0..1), `distance`; `seed` = somma dei seed delle tappe.
- **Campionamento:** prolungamenti rettilinei di 9 u in ingresso e 10 u in uscita; `samples` = campioni curva + estensioni (5 tappe: 273) con `distance` negativa prima della prima tappa e oltre `length` dopo l'ultima. `sampleAt(progress)`, `sampleAtDistance(distance)` (clamp + ricerca binaria + lerp), `getStop(id)`, `bounds`. Con una sola tappa si aggiunge un tratto rettilineo di default.
- **Strada (`world/road.ts`):** 3 mesh da `route.samples`: superficie larga 4.8 u (lift +0.065), due spalle da 1.15 u (lift +0.05 → 0), tratteggio centrale (1.45 u ogni 3.4 u, lift +0.082). Winding antiorario verso +Y, UV con `v = distanza × 0.22`.
- **Terreno (`world/terrain.ts`):** griglia XZ con margine 30 u attorno a `bounds`; quota = piano di posa a `yCurva − 0.04` entro corridoio+0.6 u, poi blend di 10 u verso rilievo value-noise deterministico (seed route, hash `Math.imul`); colori per vertice (prato/salvia/profondo/paglia/sabbia vicino strada), `flatShading`.
- **Renderer e luce (`renderer.ts`, `materials.ts`, `createJourney.ts`):** contesto WebGL2 richiesto sul canvas; `SRGBColorSpace`, `ACESFilmicToneMapping` esposizione 1.0, `PCFShadowMap`; sfondo e nebbia `#dfe8e1` (near/far derivati dallo span), sole `#ffe2ba` intensità 2.3 + `HemisphereLight` 0.92, shadow camera orto calcolata dal bounds. FOV 38, near 0.1, far 420; nessun loop RAF (render su primo frame, resize, restore).
- **Camera iniziale:** statica sulla tappa hero; il soggetto è nella safe area opposta al pannello (41rem + gutter misurati) su desktop ≥68rem; sotto 68rem inquadratura più alta e centrata. Shot per tappa, lookahead e smorzamento arrivano nel #8.
- **Qualità iniziale (`quality.ts`):** `low` con Save-Data, deviceMemory ≤2 o core ≤2 (DPR 1.25, niente antialias/ombre, celle 4.0); `medium` con pointer coarse, viewport <68rem, memoria ≤4 o core ≤4 (DPR 1.5, ombre 1024, celle 3.2); altrimenti `high` (DPR 1.75, ombre 2048, celle 2.6). Riduzione adattiva con isteresi: #11.
- **Lifecycle (`resources.ts`, `createJourney.ts`):** `ResourceScope` registra renderer, geometrie, materiali, listener e ResizeObserver con cleanup LIFO e `dispose()` idempotente; `forceContextLoss` dopo `dispose`. `import.meta.hot.dispose` in `main.ts` e `createJourney.ts` libera tutto prima del reload. `data-scene-state`: `loading` → `ready` (crossfade canvas/Tavola 01, 420ms) oppure `fallback`. `webglcontextlost` → fallback, `webglcontextrestored` → nuovo render; import dinamico fallito → `main.ts` marca fallback e avvisa con `console.warn` senza eccezioni.
- **Budget misurato (5 tappe):** lunghezza 89.15 u, 273 campioni; high 6.594 triangoli (terreno 4.900 + strada 1.694), 4 draw call, 1 shadow map 2048; medium 4.974 triangoli; low 3.806. Chunk scena lazy ~560 kB min / ~141 kB gzip (Three), main 2.9 kB.

## Prerender e UI statica (#3)

- `src/ui/html.ts`: `escapeHtml`, `renderAttributes`, `joinClassNames`. `renderStatic.ts`: funzioni pure senza DOM; `renderHeadTags` (title, description, `robots noindex` fino a #13), `renderStatic`, `injectPortfolioHtml` (errore se mancano i segnaposto).
- Semantica: un solo `h1` (hero), `h2` per le altre quattro tappe, `h3`/`h4` per timeline, card, competenze e contatti; ogni `<section>` ha `aria-labelledby`; skip link “Vai al contenuto” è il primo focusabile.
- Contenuti condizionali: link progetto, email, social e CV compaiono solo se valorizzati; con contatti `null` la tappa finale mostra “Recapiti in arrivo”. `media[0]` diventa `<img>` o `<video preload="none">`; senza media la card usa una tavola SVG per categoria (`src/ui/assets.ts`, insieme a icone, “Tavola 01” e `resolveAssetUrl`).
- Host scena: `[data-scene-host]` contiene `[data-scene-fallback]` con la Tavola 01 e `<canvas data-scene-canvas>` (opacità 0 finché `data-scene-state` non diventa `ready`). Il canvas è decorativo: l'header, le sezioni e i link funzionano senza WebGL.
- Responsive: sotto `68rem` header compatto 5.25rem, scena fissa in alto `clamp(18rem, 42svh, 24rem)` con bordo carta; da `68rem` scena fissa sotto header 4.5rem e pannelli alternati `data-layout`. Focus 3px `--color-focus` offset 3px; smooth scroll solo senza `prefers-reduced-motion`.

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
interface JourneyRoute {
  curve: CatmullRomCurve3;
  length: number;
  stops: RouteStopFrame[];
  samples: RouteSample[];
  sampleAt(u): RouteSample;
  sampleAtDistance(d): RouteSample;
}
interface JourneyHandle {
  dispose(): void;
}
```

- V1: sola `ScrollDriveSource` (#5). `FreeDriveSource` è il gancio futuro, fuori perimetro V1.
- Schema dei contenuti: fonte unica in `src/content/types.ts`; export pubblico in `src/content/index.ts`. `PortfolioContent`: `profile`, `experiences`, `projects`, `stops`; `route?` è sullo stop.

## Schema e invarianti contenuti (#2)

- `src/content/index.ts` esporta dati, `content`, `validateContent`, `assertContentValid`, `ContentValidationError`; l'asserzione gira all'import e fallisce con l'elenco dei percorsi invalidi.
- Collezioni: 3 esperienze, 4 progetti, 5 tappe (`hero → about → experience → projects → contact`), 3 gruppi di competenze. `hero` solo in apertura, `contact` solo in chiusura.
- Slug/ID kebab-case e univoci: `projects[].slug`, `experiences[].id`, `stops[].id`, `profile.skills[].id`. Registry: `JOURNEY_STOP_KINDS`, `JOURNEY_LAYOUTS`, `LANDMARK_KINDS`, `SCENE_ACCENTS`, `PROJECT_CATEGORIES`, `PROJECT_CATEGORY_LABELS`.
- `scene.seed` intero ≥ 0; `route?` accetta `length?` finito > 0, `turn?`/`rise?` finiti; campi assenti = default di `route.ts`.
- URL `http(s)` assoluti o `null` per link/social/sito; email valida o `null`; percorsi relativi a `public/` per `media[].src`, `media[].poster`, `cvUrl`. `video` richiede `poster` e `preload: 'none'`; `alt`, testi e liste non vuoti; `year` 2000–2100.
- Placeholder #2: nessun link inventato; email, social, sito, CV e link progetti restano `null` finché non esistono valori reali.

## Mappa file

| Area    | File                                                                                                                                           | Responsabilità                                                   |
| ------- | ---------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------- |
| content | `types.ts`, `profile.ts`, `experience.ts`, `projects.ts`, `journey.ts`, `index.ts`                                                             | Tipi, registry, dati, validazione, export unico                  |
| config  | `src/config.ts`, `vite.config.ts`                                                                                                              | Base URL, prerender, alias, Vitest, limite chunk                 |
| ui      | `renderStatic.ts`, `html.ts`, `assets.ts` (presenti); `enhance.ts`, `navigation.ts`, `progress.ts`, `projectDialog.ts`, `motion.ts` (previsti) | Prerender statico, SVG, escaping; poi dialoghi e motion          |
| styles  | `tokens.css`, `base.css`, `layout.css`, `components.css` (presenti); `motion.css` (previsto)                                                   | Design system, layout responsive, crossfade scena                |
| scene   | `createJourney.ts`, `renderer.ts`, `route.ts`, `quality.ts`, `resources.ts`, `materials.ts`                                                    | Entry dinamico, renderer, curva, tier, lifecycle LIFO, materiali |
| world   | `world/road.ts`, `world/terrain.ts` (presenti); `createWorld.ts`, `scatter.ts`, `landmarks.ts`, `ambient.ts`, `dust.ts` (#7)                   | Strada con spalle, terreno low-poly; poi landmark e atmosfera    |
| camera  | `cameraRig.ts` (#8)                                                                                                                            | Shot di tappa, lookahead, smorzamento                            |
| drive   | `DriveSource.ts`, `ScrollDriveSource.ts` (#5)                                                                                                  | Contratto e inseguimento elastico dello scroll                   |
| car     | `car/createCar.ts`, `car/animateCar.ts` (#6)                                                                                                   | Low-poly procedurale, ruote, sterzo, rollio, luci                |
| scroll  | `ScrollJourney.ts`, `anchors.ts` (#5)                                                                                                          | Anchor di sezione, `targetU`, resize/font reflow                 |
| tests   | `tests/content.test.ts`, `tests/renderStatic.test.ts`, `tests/route.test.ts` (presenti); E2E #12                                               | Unit contenuti, prerender, route; poi scroll/E2E                 |
| scripts | `scripts/copy-licenses.mjs`, `scripts/capture-og.mjs` (#12–#13)                                                                                | Licenze in build, OG image locale                                |

## Scalabilità

- **Nuovo progetto:** aggiungi un oggetto a `projects.ts`; card, tavola di categoria (o media reale) e futuri dialoghi derivano dai dati. **Nuova categoria:** estendi `PROJECT_CATEGORIES`, `PROJECT_CATEGORY_LABELS` e la tavola in `assets.ts`. **Nuova esperienza:** aggiungi un oggetto a `experience.ts`.
- **Nuova tappa:** inserisci uno `JourneyStop` in `journey.ts` (prima di `contact`) con landmark registrato e hint `route`; HTML, menu, curva, campioni, strada, terreno e (dal #8) camera seguono. Il numero di tappe non è assunto da nessun modulo.
- **Nuovo `kind`/landmark:** aggiungi dato e registry, poi il ramo in `renderStopBody` e/o il builder dedicato. **CV/media:** file in `public/` + percorso relativo nei dati; `resolveAssetUrl` applica la base.

## Rendering, performance e resilienza

- Import dinamico di Three dopo il primo paint (doppio rAF + `requestIdleCallback`); WebGL2 assente, contesto perso o import fallito lasciano la Tavola 01 e tutti i contenuti. `prefers-reduced-motion` e `Save-Data` guidano qualità e (dal #5/#10) loop, inerzia e motion.
- DPR limitato dal tier (1.75 / 1.5 / 1.25); resize via ResizeObserver + `window.resize`, nuova proiezione e nuovo frame. Dal #5: pausa con `document.hidden` e un solo loop RAF; dal #11: riduzione adattiva con isteresi e recupero.
- `InstancedMesh` per scatter, materiali/geometrie condivisi, una shadow map, nessun post-processing. Budget: ~60 fps desktop integrato, ~30 fps mobile; ≤150k triangoli e ≤100 draw call in alta (oggi 6.594 triangoli e 4 draw call).
- Cleanup di observer, listener, geometrie, materiali e renderer con `ResourceScope`; `dispose()` idempotente e `import.meta.hot.dispose` per HMR.

## Test e verifiche

- `npm run typecheck`, `npm run lint`, `npm run lint:css`, `npm run format:check`, `npm run test:run`, `npm run build`.
- Unit: `tests/content.test.ts` (13 test: dati, link assenti, URL/asset/media/route, fallimenti); `tests/renderStatic.test.ts` (7 test: struttura, dati, link assenti, media/CV/base, escaping, iniezione, segnaposto); `tests/route.test.ts` (10 test: curva centripeta, stop ordinati, valori finiti/unitari, default, hint, 1–12 tappe, estensioni, campionamento, determinismo, hint invalidi).
- Verifiche #4 (Chrome headless via CDP, preview): 1440×900, 1280×720, 768×1024, 390×844, 360×800 con scena `ready`, canvas a opacità 1, nessun overflow; DPR 2 desktop → 2520×1449 (1.75), DPR 3 mobile → 585×405 (1.5); resize senza reload; context lost/restored; WebGL bloccato e chunk bloccato → fallback con 5 sezioni, 4 card, navigazione e click ancora funzionanti; console senza errori né warning. Dev server + HMR verificati.
- Non dichiarare metriche non misurate; registrarle in `docs/STATUS.md` in modo sintetico.
