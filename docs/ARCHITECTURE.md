# Architettura

## Stato e principi

- **Presente (#1–#6):** `index.html`, `vite.config.ts`, `src/main.ts`, `src/content/*`, `src/config.ts`, `src/ui/{renderStatic,html,assets,navigation,progress}.ts`, `src/scroll/{ScrollJourney,anchors}.ts`, `src/drive/{DriveSource,ScrollDriveSource}.ts`, `src/scene/*` (route, renderer, qualità, materiali, lifecycle, `cameraRig`, strada, terreno, entry), `src/scene/car/{createCar,animateCar}.ts`, `src/scene/world/dust.ts`, `src/styles/*`, `tests/{content,renderStatic,route,anchors,drive,cameraRig,car,dust}.test.ts`.
- **Previsto (#7+):** landmark/scatter, camera cinematografica, dialoghi, motion, E2E, workflow. Non assumere che esistano prima del prompt che li crea.
- `src/content` contiene dati, tipi e validazione: non importa Three.js, DOM o config. `src/scene` e `src/drive` non possiedono contenuti editoriali: leggono `stops` e la route.
- `src/scroll/anchors.ts` è puro (niente DOM/Three). `src/ui` rende HTML statico e aggiunge interazioni progressive; `navigation.ts` e `progress.ts` leggono lo snapshot di `ScrollJourney`.
- `src/styles` è mobile-first: breakpoint desktop `68rem`, card/passaporto compatti da `40rem`. I moduli importati da `vite.config.ts` usano estensioni `.ts` esplicite; `src/content` e `src/ui` restano senza dipendenze DOM.

## Flussi

```text
template index.html (<!--app-head-->, <!--app-html-->) + content
  -> plugin Vite transformIndexHtml (order: 'pre') -> injectPortfolioHtml -> dist/index.html completo

src/main.ts (subito): font + CSS + ScrollJourney(stops) -> initNavigation + initScrollProgress
  -> dopo il primo paint (doppio rAF + requestIdleCallback): import('./scene/createJourney.ts')
     -> buildRoute(stops) -> scroll.setStopProgress(stop.progress) -> renderer + luci + road + terrain + car + dust
     -> ScrollDriveSource + cameraRig + carAnimator + scroll.addFrameListener -> primo frame -> data-scene-state="ready"
     -> WebGL2 assente / contesto perso / import fallito -> resta [data-scene-fallback] (Tavola 01)

scroll -> drive -> camera, camper, polvere (loop RAF unico di ScrollJourney):
  ancore DOM [data-stop] --(top, scroll-margin-top)--> anchors.ts -> AnchorLayout (scrollY, progress)
  window.scrollY + AnchorLayout --mapScrollToU / findActiveAnchorIndex--> ScrollSnapshot
     { scrollY, maxScroll, progress, targetU, activeId, activeIndex }      [nessuno smorzamento]
        |-- subscribe --> navigation.ts (aria-current, hash, focus) + progress.ts (barra header)
        |-- targetU ----> ScrollDriveSource.getTargetU() -> DriveFrame -> rig + carAnimator + dust -> render
        `-- addFrameListener(dt) -> true finché drive, camera, camper o polvere non sono assestati (poi il loop si ferma)
```

- **UI vs 3D:** menu, focus e barra seguono lo scroll reale; solo il movimento 3D (drive, camera, camper) è smorzato.
- **Loop RAF unico:** vive in `ScrollJourney`; parte su input/scroll e si ferma a riposo (nessun rAF pendente da fermo). `visibilitychange` cancella il RAF con tab nascosto e riallinea alla ripartenza. Lenis 1.3.32 è integrato con `autoRaf: false` e `raf(time)` nel loop; a fine animazione chiede solo 2 rAF one-shot (`scrollend`).
- **Lenis:** `smoothWheel: true`, `syncTouch: false`, `smoothKeyboard: false`, `anchors: false` (i click passano da `navigation.ts`), `lerp: 0.09`, `respectReducedMotion: true`. Touch e tastiera restano nativi. Con `prefers-reduced-motion` Lenis non viene creato: scroll e ancore istantanei, drive e camera si agganciano al target; il toggle a runtime crea/disfa Lenis.
- **Niente `scroll-behavior: smooth` CSS:** lo smooth scroll è solo di Lenis/navigation; refresh, scroll restoration e ancore native restano immediati (senza JS i link `#id` funzionano nativamente).
- Deep link progetti: `?progetto=<slug>` via History API, senza router (#9).
- Base pubblica: `VITE_BASE` normalizzato in `vite.config.ts` (`/`, `/repo/`, `./`) e passato a Vite e `renderStatic`; `resolveAssetUrl(base, path)` risolve media e CV. `src/config.ts` espone `BASE_PATH`, `siteConfig` e `assetUrl()`.

## Scroll, drive e camera follow (#5)

- **`scroll/anchors.ts` (puro):** `createAnchorLayout(measurements, maxScroll)` usa `top − scrollMarginTop`, clampa in `[0, maxScroll]` e rende non decrescenti ancore e progressi; con una sola tappa aggiunge l'ancora terminale `maxScroll → u = 1`. `mapScrollToU` interpola linearmente a tratti tra le ancore (clamp agli estremi, non finiti → 0). `findActiveAnchorIndex`/`activeAnchorId` scelgono l'ultima ancora raggiunta con tolleranza 1 px. `anchorScrollFor`, `computeMaxScroll`.
- **`scroll/ScrollJourney.ts`:** snapshot dallo scroll reale, notificato solo quando cambia; `setStopProgress(route.stops.progress)` aggiorna la mappatura (prima della scena resta il fallback uniforme, mai usato dalla UI). Ricalcola le ancore su `resize`, `ResizeObserver` (body + sezioni), `document.fonts` (`loadingdone`/`ready`), `load`, `popstate`/`hashchange`. API: `subscribe`, `addFrameListener`, `scrollToAnchor(id)`, `scrollToY(px)`, `refresh`, `dispose`.
- **`scene/cameraRig.ts`:** follow provvisoria e riutilizzabile. Insegue il campione a `DriveFrame.progress` con vista posteriore/laterale rialzata (parametri #4: overlay 11.2/5.9/3.8, compatto 11.8/5.8/1.5; FOV 38); il lato segue il layout della tappa corrente con smorzamento 5.5/s (snap a init e in reduced motion). `measureSafeFraction(width, rem)` è pura. Shot per tappa e lookahead: #8.
- **`drive/DriveSource.ts` + `ScrollDriveSource.ts`:** `DriveFrame { position, forward, speed, acceleration, steering, progress }`. Smorzatore critico esatto (ω 3.6/s, `maxDelta` 0.1 s, nessun overshoot, indipendente dal frame rate); aggancio immediato alla creazione (refresh a metà pagina senza salti). `speed` in unità/s (negativa in retromarcia), `acceleration` analitica, `steering` da imbardata normalizzata in [-1, 1]. `isSettled` ferma il loop; `reducedMotion()` aggancia a ogni update; `dispose()` idempotente.
- **`ui/navigation.ts`:** click delegato sui link `#id` (menu, brand, CTA hero, skip link, footer): `preventDefault`, `scrollToAnchor`, `history.pushState` dell'hash, focus su main/sezione (`tabindex="-1"` temporaneo, `focus({ preventScroll: true })`). `aria-current="location"` segue `snapshot.activeId`; cleanup di listener, attributi e tabindex.
- **`ui/progress.ts`:** inietta in `[data-site-header]` una barra decorativa `aria-hidden` (`.scroll-progress > .scroll-progress__bar`, `scaleX` senza transizioni) guidata da `snapshot.progress`.
- **`main.ts`:** avvia `ScrollJourney`, `initNavigation`, `initScrollProgress` subito; la scena resta lazy e riceve `scroll`; `import.meta.hot.dispose` libera scena, UI e scroll engine.

## Camper e polvere (#6)

- **`car/createCar.ts`:** camper compatto procedurale (4,48×1,86×2,30; 2,01 con specchietti/tendalino e 4,64 con la ruota di scorta; passo 2,78, assi a −1,40/+1,38; ruote r 0,35, carreggiata 1,60). 11 mesh statiche fuse per materiale con `mergeGeometries` (`three/addons/utils/BufferGeometryUtils`) + 4 ruote × 4 mesh (gomma, cerchio a 5 razze, fondo, mozzo) = 27 mesh, 9.896 tris (7.208 statici + 2.688 ruote), 23 caster, nessun `receiveShadow` sul veicolo. `CarRig { root, body, wheels[4], tailMaterial, wheelRadius }`; palette bicolore in `CAR_COLORS` (verde bosco `#355645` + crema `#f3ead7`, terracotta `#c65f3d`, vetri `#3a5d5c`), ingombri in `CAR_SPEC`, luci `CAR_LIGHTING`. Cornici con foro e vetri arretrati di 13 mm; gomme con un vertice a terra (270°) così a riposo toccano il piano stradale.
- **`car/animateCar.ts`:** `createCarAnimator(car)` legge `DriveFrame` senza modificarlo. Posa a `position.y + ROAD.surfaceLift` con terna X=destra, Y=normale alla pendenza, Z=−forward; le ruote restano sulla radice, solo `body` riceve rollio e beccheggio. Ruote `wheelAngle = −distance / radius` (distanza integrata da `speed × dt`); anteriori `−steering × 0,46 rad` (26,4°); rollio ≤6,0° (0,105 rad, 7.5/s), beccheggio ≤2,9° (0,05 rad, 7/s), stop (decelerazione >2,4 u/s², |speed| > 0,18, 12/s); `snap` aggancia tutto, `isSettled` ferma il loop. Nessuna allocazione per frame.
- **`world/dust.ts`:** `createDust({ seed, quality, scope, reducedMotion })` → `InstancedMesh` fisso (26 puff, icosaedro smooth 80 tris, 1 draw call, trasparente 0.40). Solo oltre 2,2 u/s; emissione 28/s satura a 12 u/s; vita 0,45–0,8 s ridotta fino a 0,28 alle alte velocità; assi e carreggiata da `CAR_SPEC`: dietro l'asse posteriore (+1,38) in avanti, davanti all'asse anteriore (−1,40) in retromarcia. Seed deterministico; `snap`/reducedMotion/qualità `low` → pool vuoto; `update()` true finché restano puff.
- **Integrazione (`createJourney.ts`):** camper e polvere nello scope; `applyFrame` aggiorna drive → rig → carAnimator → dust e prosegue il loop finché uno non è assestato; pubblica `data-scene-dust` e `data-car-braking` (solo su cambio) oltre a `data-scene-progress`. `DriveFrame`, `DriveSource` e `cameraRig` invariati.

## Scena 3D: route, lifecycle, budget (#4–#6)

- **Route (`route.ts`):** `buildRoute(stops)` puro. Prima tappa all'origine; hint `route` delle successive = tratto in arrivo: `length` (default 20), `turn` in radianti (default 0, positivo = destra/+X), `rise` (default 0); hint non validi → default. Catmull-Rom **centripeta** (`arcLengthDivisions = 64 × tratti`); stop frame con `position`, `tangent`, `right`, `heading`, `progress` ad arco, `distance`, `seed` = somma seed. Estensioni 9 u in ingresso e 10 u in uscita; `sampleAt`, `sampleAtDistance` (clamp + ricerca binaria + lerp), `getStop`, `bounds`. Una tappa → tratto rettilineo di default.
- **Strada (`world/road.ts`):** 3 mesh dai campioni: superficie 4.8 u (lift +0.065), spalle 1.15 u (+0.05 → 0), tratteggio 1.45 u ogni 3.4 u (+0.082); UV `v = distanza × 0.22`. **Terreno (`world/terrain.ts`):** griglia XZ con margine 30 u; piano a `yCurva − 0.04` entro corridoio+0.6 u, blend 10 u verso value-noise deterministico (seed, hash `Math.imul`); colori per vertice, `flatShading`.
- **Renderer e luce (`renderer.ts`, `materials.ts`, `createJourney.ts`):** WebGL2 sul canvas; `SRGBColorSpace`, `ACESFilmicToneMapping` esposizione 1.0, `PCFShadowMap`; sfondo/nebbia `#dfe8e1`, sole `#ffe2ba` 2.3 + `HemisphereLight` 0.92; FOV 38, near 0.1, far 420; shadow camera orto dal bounds. Render su primo frame, frame del loop, resize e restore; `data-scene-progress` sul host per QA.
- **Qualità iniziale (`quality.ts`):** `low` (Save-Data, deviceMemory ≤2, core ≤2): DPR 1.25, no antialias/ombre, celle 4.0; `medium` (pointer coarse, viewport <68rem, memoria ≤4, core ≤4): DPR 1.5, ombre 1024, celle 3.2; `high`: DPR 1.75, ombre 2048, celle 2.6. Riduzione adattiva: #11.
- **Lifecycle (`resources.ts`, `createJourney.ts`):** `ResourceScope` LIFO, `dispose()` idempotente; `forceContextLoss` dopo `dispose`; `import.meta.hot.dispose` in `main.ts` e `createJourney.ts`. `data-scene-state`: `loading` → `ready` (crossfade 420ms) o `fallback`. `webglcontextlost` → fallback (drive aggiornato senza render), `restored` → nuovo render. Import scena fallito → fallback + `console.warn`.
- **Budget misurato (5 tappe):** route 89.15 u, 273 campioni; camper 27 mesh, 9.896 triangoli, 23 caster (11 draw call statiche + 16 ruote); polvere 26 puff, 2.080 triangoli potenziali, 1 draw call. High 16.490 triangoli statici (18.570 con pool piena), 31 draw call di scena (32 con polvere, ~54–55 col shadow pass), shadow map 2048; medium 14.870 (+2.080); low 13.702 senza polvere e senza ombre. Chunk: main 39.91 kB (12.33 kB gzip, con Lenis), scena lazy 619.64 kB (159.81 kB gzip, con Three, camper e polvere).

## Prerender e UI statica (#3)

- `src/ui/html.ts`: `escapeHtml`, `renderAttributes`, `joinClassNames`. `renderStatic.ts`: funzioni pure senza DOM; `renderHeadTags` (`robots noindex` fino a #13), `renderStatic`, `injectPortfolioHtml` (errore se mancano i segnaposto).
- Semantica: un solo `h1` (hero), `h2` per le altre quattro tappe, `h3`/`h4` per timeline, card, competenze e contatti; ogni `<section>` ha `aria-labelledby`; skip link “Vai al contenuto” è il primo focusabile.
- Contenuti condizionali: link progetto, email, social e CV compaiono solo se valorizzati; con contatti `null` la tappa finale mostra “Recapiti in arrivo”. `media[0]` diventa `<img>` o `<video preload="none">`; senza media la card usa una tavola SVG per categoria (`src/ui/assets.ts`).
- Host scena: `[data-scene-host]` contiene `[data-scene-fallback]` (Tavola 01) e `<canvas data-scene-canvas>`. Il canvas è decorativo: header, sezioni, link e navigazione funzionano senza WebGL. Sotto `68rem` header 5.25rem, scena fissa in alto `clamp(18rem, 42svh, 24rem)` con bordo carta; da `68rem` scena fissa sotto header 4.5rem e pannelli alternati `data-layout`. Focus 3px `--color-focus` offset 3px; `.stop:focus` senza outline (destinazione di focus programmatico).

## Contratti principali

```text
DriveFrame     { position, forward, speed, acceleration, steering, progress }
DriveSource    { update(deltaSeconds): DriveFrame; dispose(): void }
ScrollSnapshot { scrollY, maxScroll, progress, targetU, activeId, activeIndex }
JourneyRoute   { curve, length, stops, samples, sampleAt(u), sampleAtDistance(d) }
JourneyHandle  { dispose(): void }
```

- V1: sola `ScrollDriveSource` (#5). `FreeDriveSource` è il gancio futuro, fuori perimetro V1.
- Schema dei contenuti: fonte unica in `src/content/types.ts`; export pubblico in `src/content/index.ts`. `PortfolioContent`: `profile`, `experiences`, `projects`, `stops`; `route?` è sullo stop.

## Schema e invarianti contenuti (#2)

- `src/content/index.ts` esporta dati, `content`, `validateContent`, `assertContentValid`, `ContentValidationError`; l'asserzione gira all'import e fallisce con l'elenco dei percorsi invalidi.
- Collezioni: 3 esperienze, 4 progetti, 5 tappe (`hero → about → experience → projects → contact`), 3 gruppi di competenze. `hero` solo in apertura, `contact` solo in chiusura.
- Slug/ID kebab-case e univoci; registry: `JOURNEY_STOP_KINDS`, `JOURNEY_LAYOUTS`, `LANDMARK_KINDS`, `SCENE_ACCENTS`, `PROJECT_CATEGORIES`, `PROJECT_CATEGORY_LABELS`. `scene.seed` intero ≥ 0; `route?` accetta `length?` > 0 finito, `turn?`/`rise?` finiti.
- URL `http(s)` assoluti o `null` per link/social/sito; email valida o `null`; percorsi relativi a `public/` per `media[].src`, `media[].poster`, `cvUrl`. `video` richiede `poster` e `preload: 'none'`. Placeholder #2: nessun link inventato; email, social, sito, CV e link progetti restano `null`.

## Mappa file

| Area    | File                                                                                                                                         | Responsabilità                                                   |
| ------- | -------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------- |
| content | `types.ts`, `profile.ts`, `experience.ts`, `projects.ts`, `journey.ts`, `index.ts`                                                           | Tipi, registry, dati, validazione, export unico                  |
| config  | `src/config.ts`, `vite.config.ts`                                                                                                            | Base URL, prerender, alias, Vitest, limite chunk                 |
| ui      | `renderStatic.ts`, `html.ts`, `assets.ts`, `navigation.ts`, `progress.ts` (presenti); `enhance.ts`, `projectDialog.ts`, `motion.ts` (#9–#10) | Prerender, SVG, ancore accessibili, barra avanzamento            |
| styles  | `tokens.css`, `base.css`, `layout.css`, `components.css`; `motion.css` (#10)                                                                 | Design system, layout responsive, nav attiva, barra, crossfade   |
| scroll  | `ScrollJourney.ts`, `anchors.ts`                                                                                                             | Misura ancore, mappatura scroll → u, snapshot, Lenis, RAF unico  |
| drive   | `DriveSource.ts`, `ScrollDriveSource.ts`                                                                                                     | Contratto e inseguimento critico dello scroll                    |
| scene   | `createJourney.ts`, `route.ts`, `renderer.ts`, `cameraRig.ts`, `quality.ts`, `resources.ts`, `materials.ts`                                  | Entry dinamico, curva, renderer, follow camera, qualità, cleanup |
| world   | `world/road.ts`, `world/terrain.ts`, `world/dust.ts`; `createWorld.ts`, `scatter.ts`, `landmarks.ts`, `ambient.ts` (#7)                      | Strada, terreno e polvere; poi landmark e atmosfera              |
| car     | `car/createCar.ts`, `car/animateCar.ts`                                                                                                      | Low-poly procedurale, ruote, sterzo, rollio, luci                |
| tests   | `tests/{content,renderStatic,route,anchors,drive,cameraRig,car,dust}.test.ts`; E2E #12                                                       | Unit contenuti, prerender, route, ancore, drive, camera, auto    |
| scripts | `scripts/copy-licenses.mjs`, `scripts/capture-og.mjs` (#12–#13)                                                                              | Licenze in build, OG image locale                                |

## Scalabilità

- **Nuovo progetto:** aggiungi un oggetto a `projects.ts`; card, tavola di categoria (o media reale) e futuri dialoghi derivano dai dati. **Nuova categoria:** estendi `PROJECT_CATEGORIES`, `PROJECT_CATEGORY_LABELS` e la tavola in `assets.ts`. **Nuova esperienza:** aggiungi un oggetto a `experience.ts`.
- **Nuova tappa:** inserisci uno `JourneyStop` in `journey.ts` (prima di `contact`) con landmark registrato e hint `route`; HTML, menu, ancore, curva, campioni, strada, terreno e camera seguono. Il numero di tappe non è assunto da nessun modulo (test 1–12 tappe).
- **Nuovo `kind`/landmark:** aggiungi dato e registry, poi il ramo in `renderStopBody` e/o il builder dedicato. **CV/media:** file in `public/` + percorso relativo nei dati; `resolveAssetUrl` applica la base.

## Rendering, performance e resilienza

- Import dinamico di Three dopo il primo paint; WebGL2 assente, contesto perso o import fallito lasciano la Tavola 01, mentre scroll, menu e barra restano attivi. `prefers-reduced-motion` e `Save-Data` guidano qualità, Lenis e inerzia 3D.
- DPR limitato dal tier (1.75 / 1.5 / 1.25); resize via ResizeObserver + `window.resize`: nuova proiezione, nuovo viewport camera, nuovo frame. Un solo loop RAF in `ScrollJourney`, pausa con `document.hidden`; #11 aggiungerà riduzione adattiva e recupero.
- `InstancedMesh` per polvere e scatter, materiali/geometrie condivisi, una shadow map, nessun post-processing. Budget: ~60 fps desktop integrato, ~30 fps mobile; ≤150k triangoli e ≤100 draw call in alta (oggi 16.490 triangoli statici, 18.570 con polvere, 31–32 draw call di scena, ~54–55 col shadow pass).
- Cleanup di observer, listener, geometrie, materiali e renderer con `ResourceScope`/cleanup LIFO; `dispose()` idempotente e `import.meta.hot.dispose` per HMR.

## Test e verifiche

- `npm run typecheck`, `npm run lint`, `npm run lint:css`, `npm run format:check`, `npm run test:run`, `npm run build`.
- Unit (69 test): `content` (13), `renderStatic` (7), `route` (10), `anchors` (8), `drive` (9), `cameraRig` (6), `car` (10: struttura/palette/contatto ruote, ingombri e pop-top, posa e pendenza, ruote avanti/retro, sterzo, rollio/beccheggio, stop, snap, input invalidi/dispose, integrazione drive), `dust` (6: low, soglia/riposo, capacità, direzione avanti/retro, reduced/snap, determinismo/NaN).
- Verifiche #5 (Chrome headless CDP, preview): scroll lento/veloce/reverse con menu e barra sincroni, drive smorzato senza NaN; salto da menu con focus e hash; refresh a metà pagina istantaneo; resize e touch nativo mobile; reduced motion senza `lenis`; pausa tab nascosto; fallback WebGL; HMR dev; 0 rAF pendenti da fermo.
- Verifiche #6/camper (Chrome headless CDP, preview 1440×900 e 390×844 @2x): avanti/indietro con polvere fino a 15–17 puff e stop in decelerazione (30 campioni), riposo con `dust 0`, stop off e 0 rAF; salti a Esperienze/Progetti con polvere (10/12) e stop, camper interamente in quadro (tetto/pop-top non tagliati) su hero, Profilo, Esperienze, Progetti e mobile; qualità bassa senza polvere (stop attivo), reduced motion istantaneo senza polvere/stop; stress 8 sweep con DOM/listener invariati (6.942 nodi, 105 listener) e heap GC 10,1 → 11,1 MB; resize 1100×760 → 390×844 @2x → 1440×900 con canvas 1100×688 / 682×472 / 1440×828 e overflow 0; console senza errori né warning. Dettagli in `docs/STATUS.md`.
- Non dichiarare metriche non misurate; registrarle in `docs/STATUS.md` in modo sintetico.
