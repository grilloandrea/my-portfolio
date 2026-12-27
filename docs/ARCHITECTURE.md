# Architettura

## Stato e principi

- **Presente (#1–#8):** `index.html`, `vite.config.ts`, `src/main.ts`, `src/content/*`, `src/config.ts`, `src/ui/{renderStatic,html,assets,navigation,progress}.ts`, `src/scroll/{ScrollJourney,anchors}.ts`, `src/drive/{DriveSource,ScrollDriveSource}.ts`, `src/scene/*` (route, renderer, qualità, materiali, lifecycle, `cameraRig`, `createWorld`, entry), `src/scene/car/{createCar,animateCar}.ts`, `src/scene/world/{road,terrain,dust,scatter,landmarks,ambient}.ts`, `src/styles/*`, `tests/{content,renderStatic,route,anchors,drive,cameraRig,car,dust,world}.test.ts`.
- **Previsto (#9+):** dialoghi progetto, motion UI, E2E/CI, deploy. Non assumere che esistano prima del prompt che li crea.
- `src/content` contiene dati, tipi e validazione: non importa Three.js, DOM o config. `src/scene` e `src/drive` non possiedono contenuti editoriali: leggono `stops`, la route e il registry landmark.
- `src/scroll/anchors.ts` è puro (niente DOM/Three). `src/ui` rende HTML statico e aggiunge interazioni progressive; `navigation.ts` e `progress.ts` leggono lo snapshot di `ScrollJourney`.
- `src/styles` è mobile-first: breakpoint desktop `68rem`, card/passaporto compatti da `40rem`. I moduli importati da `vite.config.ts` usano estensioni `.ts` esplicite; `src/content` e `src/ui` restano senza dipendenze DOM.

## Flussi

```text
template index.html (<!--app-head-->, <!--app-html-->) + content
  -> plugin Vite transformIndexHtml (order: 'pre') -> injectPortfolioHtml -> dist/index.html completo

src/main.ts (subito): font + CSS + ScrollJourney(stops) -> initNavigation + initScrollProgress
  -> dopo il primo paint (doppio rAF + requestIdleCallback): import('./scene/createJourney.ts')
     -> buildRoute(stops) -> scroll.setStopProgress(stop.progress) -> renderer + luci + createWorld(route, qualità, scope)
     -> createWorld: planLandmarks -> terrain(pads) -> road -> scatter -> landmarks -> ambient
     -> camper + dust + ScrollDriveSource + cameraRig + carAnimator + scroll.addFrameListener -> primo frame -> data-scene-state="ready"
     -> WebGL2 assente / contesto perso / import fallito -> resta [data-scene-fallback] (Tavola 01)

scroll -> drive -> camera, camper, polvere, atmosfera (loop RAF unico di ScrollJourney):
  ancore DOM [data-stop] --(top, scroll-margin-top)--> anchors.ts -> AnchorLayout (scrollY, progress)
  window.scrollY + AnchorLayout --mapScrollToU / findActiveAnchorIndex--> ScrollSnapshot
     { scrollY, maxScroll, progress, targetU, activeId, activeIndex }      [nessuno smorzamento]
        |-- subscribe --> navigation.ts (aria-current, hash, focus) + progress.ts (barra header)
        |-- targetU ----> ScrollDriveSource.getTargetU() -> DriveFrame { progress, targetProgress } -> rig + carAnimator + dust
        |                 -> cameraRig: shot da targetProgress/layout, posa da position/forward; world.update(dt, snap, motionActive) -> render
        `-- addFrameListener(dt) -> true finché drive, camera, camper, polvere o brezza non sono assestati
```

- **UI vs 3D:** menu, focus e barra seguono lo scroll reale; solo il movimento 3D (drive, camera, camper, atmosfera) è smorzato.
- **Loop RAF unico:** vive in `ScrollJourney`; parte su input/scroll e si ferma a riposo (nessun rAF pendente da fermo). `world.update` restituisce true solo mentre drive/camera/camper/polvere si muovono o per la coda di brezza (`AMBIENT.holdSeconds = 2,4 s`), poi l'atmosfera si spegne da sola; in reduced motion `snap` azzera subito tutto (0 rAF). `visibilitychange` cancella il RAF con tab nascosto e riallinea alla ripartenza. Lenis 1.3.32 è integrato con `autoRaf: false` e `raf(time)` nel loop; a fine animazione chiede solo 2 rAF one-shot (`scrollend`).
- **Lenis:** `smoothWheel: true`, `syncTouch: false`, `smoothKeyboard: false`, `anchors: false` (i click passano da `navigation.ts`), `lerp: 0.09`, `respectReducedMotion: true`. Touch e tastiera restano nativi. Con `prefers-reduced-motion` Lenis non viene creato: scroll e ancore istantanei, drive/camera si agganciano al target, atmosfera ferma; il toggle a runtime crea/disfa Lenis.
- **Niente `scroll-behavior: smooth` CSS:** lo smooth scroll è solo di Lenis/navigation; refresh, scroll restoration e ancore native restano immediati (senza JS i link `#id` funzionano nativamente).
- Deep link progetti: `?progetto=<slug>` via History API, senza router (#9).
- Base pubblica: `VITE_BASE` normalizzato in `vite.config.ts` (`/`, `/repo/`, `./`) e passato a Vite e `renderStatic`; `resolveAssetUrl(base, path)` risolve media e CV. `src/config.ts` espone `BASE_PATH`, `siteConfig` e `assetUrl()`.

## Scroll, drive e camera cinematografica (#5, #8)

- **`scroll/anchors.ts` (puro):** `createAnchorLayout(measurements, maxScroll)` usa `top − scrollMarginTop`, clampa in `[0, maxScroll]` e rende non decrescenti ancore e progressi; con una sola tappa aggiunge l'ancora terminale `maxScroll → u = 1`. `mapScrollToU` interpola linearmente a tratti tra le ancore (clamp agli estremi, non finiti → 0). `findActiveAnchorIndex`/`activeAnchorId` scelgono l'ultima ancora raggiunta con tolleranza 1 px. `anchorScrollFor`, `computeMaxScroll`.
- **`scroll/ScrollJourney.ts`:** snapshot dallo scroll reale, notificato solo quando cambia; `setStopProgress(route.stops.progress)` aggiorna la mappatura. Ricalcola le ancore su `resize`, `ResizeObserver` (body + sezioni), `document.fonts` (`loadingdone`/`ready`), `load`, `popstate`/`hashchange`. API: `subscribe`, `addFrameListener`, `scrollToAnchor(id)`, `scrollToY(px)`, `refresh`, `dispose`.
- **`scene/cameraRig.ts` (#8):** `createCameraRig(camera, route)` → `CameraRig { setViewport(v), update(frame, dt, snap?), isSettled }`. Input: `CameraViewport { width, height, overlay, safeFraction, wideSafeFraction }` (da `measureSafeFraction(width, rem, panelWidthRem)` pura: 41rem standard, 46rem effettivi Progetti), `DriveFrame` (`position`/`forward` per la posa del camper; `targetProgress` dello scroll per shot e layout; fallback su `progress`), `JourneyRoute`. Output: `camera.position` + `lookAt`, FOV 38/near/far mai toccati. `CAMERA_SHOTS` per `LandmarkKind`: `overlay { back, height, lateral, lookAhead, lookUp, lookSide, safeAim }` (lateral/lookSide verso il lato pannello da `layout`: left → −1, right → +1; pan di safe area; `fitReference 0.75`/`fitMax 1.8` arretra senza cambiare FOV su viewport stretto) e `compact { back, height, lateral, lookAhead, lookUp, lookSide }` (offset con segno lungo la strada, vista più alta). Blend smoothstep tra tappe sullo `shotProgress`, smorzamento esponenziale per parametro `1 − e^(−λ·dt)` (λ 3.6/s, `maxDelta` 0.1, `settle` 0.002, nessun overshoot); `snap` (init, reduced motion) e cambio viewport agganciano subito lo shot. `isSettled` ferma il loop.
- **`drive/DriveSource.ts` + `ScrollDriveSource.ts`:** `DriveFrame { position, forward, speed, acceleration, steering, progress, targetProgress? }`: `progress` è lo smorzatore critico esatto (ω 3.6/s, `maxDelta` 0.1 s, nessun overshoot; aggancio immediato alla creazione), `targetProgress` è il target dello scroll non smorzato per lo shot della camera. `speed` in unità/s (negativa in retromarcia), `acceleration` analitica, `steering` da imbardata normalizzata in [-1, 1]. `isSettled` ferma il loop; `reducedMotion()` aggancia a ogni update; `dispose()` idempotente.
- **`ui/navigation.ts`:** click delegato sui link `#id`: `preventDefault`, `scrollToAnchor`, `history.pushState` dell'hash, focus su main/sezione (`tabindex="-1"` temporaneo, `focus({ preventScroll: true })`). `aria-current="location"` segue `snapshot.activeId`; cleanup di listener, attributi e tabindex. **`ui/progress.ts`:** barra `aria-hidden` in `[data-site-header]` (`.scroll-progress__bar`, `scaleX` senza transizioni).
- **`main.ts`:** avvia `ScrollJourney`, `initNavigation`, `initScrollProgress` subito; la scena resta lazy e riceve `scroll`; `import.meta.hot.dispose` libera scena, UI e scroll engine.

## Camper e polvere (#6)

- **`car/createCar.ts`:** camper compatto procedurale (4,48×1,86×2,30; 2,01 con specchietti/tendalino e 4,64 con la ruota di scorta; passo 2,78, assi a −1,40/+1,38; ruote r 0,35, carreggiata 1,60). 11 mesh statiche fuse per materiale con `mergeGeometries` (`three/addons/utils/BufferGeometryUtils`) + 4 ruote × 4 mesh = 27 mesh, 9.896 tris (7.208 statici + 2.688 ruote), 23 caster, nessun `receiveShadow` sul veicolo. `CarRig { root, body, wheels[4], tailMaterial, wheelRadius }`; palette bicolore in `CAR_COLORS` (verde bosco `#355645` + crema `#f3ead7`, terracotta `#c65f3d`, vetri `#3a5d5c`), ingombri in `CAR_SPEC`, luci `CAR_LIGHTING`. Cornici con foro e vetri arretrati di 13 mm; gomme con un vertice a terra (270°).
- **`car/animateCar.ts`:** `createCarAnimator(car)` legge `DriveFrame` senza modificarlo. Posa a `position.y + ROAD.surfaceLift` con terna X=destra, Y=normale alla pendenza, Z=−forward; le ruote restano sulla radice, solo `body` riceve rollio e beccheggio. Ruote `wheelAngle = −distance / radius`; anteriori `−steering × 0,46 rad` (26,4°); rollio ≤6,0° (0,105 rad, 7.5/s), beccheggio ≤2,9° (0,05 rad, 7/s), stop (decelerazione >2,4 u/s², |speed| > 0,18, 12/s); `snap` aggancia tutto, `isSettled` ferma il loop. Nessuna allocazione per frame.
- **`world/dust.ts`:** `createDust({ seed, quality, scope, reducedMotion })` → `InstancedMesh` fisso (26 puff, icosaedro smooth 80 tris, 1 draw call, trasparente 0.40). Solo oltre 2,2 u/s; emissione 28/s satura a 12 u/s; vita 0,45–0,8 s ridotta fino a 0,28; assi e carreggiata da `CAR_SPEC`: dietro l'asse posteriore (+1,38) in avanti, davanti all'anteriore (−1,40) in retromarcia. Seed deterministico; `snap`/reducedMotion/qualità `low` → pool vuoto; `update()` true finché restano puff.
- **Integrazione (`createJourney.ts`):** camper, polvere e camera nello scope; `measure()` passa al rig `safeFraction`/`wideSafeFraction` e `applyFrame` aggiorna drive → rig → carAnimator → dust → `world.update(dt, snap, motionActive)` proseguendo il loop finché uno degli stati non è assestato; pubblica `data-scene-dust`, `data-car-braking` e `data-scene-progress` (solo su cambio). Dal #8 `ScrollDriveSource` espone solo `targetProgress`; camper e polvere restano invariati e `cameraRig` legge `DriveFrame.targetProgress`.

## Mondo, landmark e atmosfera (#7)

- **`createWorld.ts`:** orchestra `planLandmarks(route)` → `createTerrain(route, pads)` → `createRoad` → `createScatter` → `createLandmarks` → `createAmbient`; espone `group`, `plan`, `terrain`, `siteCount/padCount/signCount/flagCount/cloudCount`, `scatterCounts`, `update(dt, snap, motionActive)` e `isSettled`. Nessun loop proprio: l'atmosfera usa il frame listener unico.
- **`world/terrain.ts`:** griglia XZ con margine 30 u; piano a `yCurva − 0.04` entro corridoio+0.6 u, raccordo 10 u verso value-noise seedato (broad+ridge+detail, dislivello > 2 u); `TerrainPad { id, x, z, y, radius, feather }` livella le piazzole (il piano strada vince vicino all'asfalto tramite `padRoadGate`); `heightAt(x, z)` interpola la mesh per triangoli (stessa diagonale del winding) e `roadDistanceAt` usa la polilinea; input non finiti sanificati.
- **`world/road.ts`:** 3 mesh (superficie 4,8 u a +0.065; spalle 1,15 u con piega intermedia +0.016 e bordo esterno −0.072 infossato sotto il piano di posa; tratteggio 1,45 u ogni 3,4 u a +0.082). Superficie e spalle hanno colori per vertice (2 strisce per la superficie, 4 per le spalle, variazione deterministica) con materiali `vertexColors`; niente texture.
- **`world/landmarks.ts`:** `LANDMARK_REGISTRY` (`Record<LandmarkKind, { label, lead, side, archLead?, flag, build }>`): gate `lead 15, side right, archLead 5.6`; studio `10.5, right`; depot `12.5, left`; pavilion `16, left`; lookout `12.5, right`. `planLandmarks` campiona l'ancora `lead` u ad arco dopo la tappa (`sampleSiteAnchor`, estrapola l'ultima tangente oltre l'estensione finale), deriva base destrorsa (X=avanti×lato, Y=su, Z=lato), piazzola ellittica (`halfLength 4.8`, `halfWidth 2.25`, centro a `PAD_CENTER_Z 6.1675`, lastra a quota `pad.y + 0.035`, terreno piatto `radius 5.1` + `feather 3.2`), cartello all'ingresso (`ahead −2.3`, `z 4.1`, verso il camper in arrivo) e bandiera. L'arco del gate vive in una base propria campionata sulla curva ad `archLead` (piloni sempre fuori dall'asfalto). Builder fusi in 4 mesh: `landmarks-static` (piazzole+architetture+cartelli, colori per vertice, 1 draw call), `landmarks-glass` (vetri/vetrate), `landmark-signs` (pannelli con atlante canvas 256×320, 5 righe; fallback tinta unita senza DOM), `landmark-flags` (5 bandiere × 21 vertici, deformate dal vento con offset per bandiera).
- **`world/scatter.ts`:** seed `route.seed`; `SCATTER_BUDGETS`: high 84 alberi / 56 rocce / 520 ciuffi, medium 62/40/340, low 38/24/160. PRNG xorshift dedicato; rigetto da strada (`corridoio + 2.6/1.2/0.55`), dalle zone libere dei landmark (`+1.4/0.5/0.06`), da pendenza (`heightAt`) e spaziatura, con maschera di boschetto/radura. 4 `InstancedMesh` (`scatter-canopy` 80 tris, `scatter-trunk` 12, `scatter-rocks` 36, `scatter-grass` 8; colori per istanza): 13.904 tris in alta; chiome con `DynamicDrawUsage` e oscillazione in `setWind`.
- **`world/ambient.ts`:** `InstancedMesh` nuvole (140 tris, 1 draw call, crema emissivo `0xf4ecdc`), capienza 12/9/6 → 10/8/6 nuvole effettive; ogni nuvola nasce davanti a una tappa lungo la tangente (`ahead 26–52`, `lateral 3–19`, altezza `bounds.maxY + 3.8..5.1`, distanza minima dal percorso 13), deriva `0.42 u/s` lungo `AMBIENT_WIND` con avvolgimento. Orologio vento: `update(dt, snap, motionActive)` sveglia la brezza quando drive/camera/camper/polvere sono attivi, la mantiene per `holdSeconds 2.4` dopo l'assestamento, poi restituisce false; `snap`/reduced motion riportano tempo 0 e pose base.

## Scena 3D: route, qualità, lifecycle, budget (#4–#7)

- **Route (`route.ts`):** `buildRoute(stops)` puro. Prima tappa all'origine; hint `route` delle successive = tratto in arrivo: `length` (default 20), `turn` in radianti (default 0, positivo = destra/+X), `rise` (default 0); hint non validi → default. Catmull-Rom **centripeta** (`arcLengthDivisions = 64 × tratti`); stop frame con `position`, `tangent`, `right`, `heading`, `progress` ad arco, `distance`, `seed` = somma seed. Estensioni 9 u in ingresso e 10 u in uscita; `sampleAt`, `sampleAtDistance` (clamp + ricerca binaria + lerp), `getStop`, `bounds`. Una tappa → tratto rettilineo di default.
- **Renderer e luce (`renderer.ts`, `materials.ts`):** WebGL2 sul canvas; `SRGBColorSpace`, `ACESFilmicToneMapping` esposizione 1.0, `PCFShadowMap`; sfondo/nebbia `#dfe8e1` (`near = span·0.55+18`, `far = span·1.55+40`), sole `#ffe2ba` 2.3 + `HemisphereLight` 0.92; FOV 38, near 0.1, far 420; shadow camera orto dal bounds (estesa `span·0.62+10`, copre scatter a margine 14). Render su primo frame, frame del loop, resize e restore; `data-scene-progress` sul host per QA.
- **Qualità iniziale (`quality.ts`):** `low` (Save-Data, deviceMemory ≤2, core ≤2): DPR 1.25, no antialias/ombre, celle 4.0, 6 nuvole, scatter 38/24/160; `medium` (pointer coarse, viewport <68rem, memoria ≤4, core ≤4): DPR 1.5, ombre 1024, celle 3.2, 8 nuvole, scatter 62/40/340; `high`: DPR 1.75, ombre 2048, celle 2.6, 10 nuvole, scatter 84/56/520. Riduzione adattiva: #11.
- **Lifecycle (`resources.ts`, `createJourney.ts`):** `ResourceScope` LIFO, `dispose()` idempotente; `forceContextLoss` dopo `dispose`; `import.meta.hot.dispose` in `main.ts` e `createJourney.ts`. `data-scene-state`: `loading` → `ready` (crossfade 420ms) o `fallback`. `webglcontextlost` → fallback (drive aggiornato senza render), `restored` → nuovo render. Import scena fallito → fallback + `console.warn`.
- **Budget misurato (5 tappe):** route 89.15 u, 273 campioni. Mondo high: 13 mesh, 27.608 tris (terreno 4.900; strada 3.326; scatter 13.904; landmark 4.078; nuvole 1.400), 4 caster; medium 21.668 tris; low 15.996. Con camper (27 mesh, 9.896 tris, 23 caster) e polvere (26 puff, 2.080 tris potenziali): high 37.504 tris statici (39.584 con polvere), 40 draw call di scena (41 con polvere, ~67–68 col shadow pass); medium 31.564 (33.644 con polvere); low 25.892 senza polvere e senza ombre (40 draw call). Chunk: main 39.91 kB (12.33 kB gzip), scena lazy 656.76 kB (172.76 kB gzip); `chunkSizeWarningLimit` 700 kB.

## Prerender e UI statica (#3)

- `src/ui/html.ts`: `escapeHtml`, `renderAttributes`, `joinClassNames`. `renderStatic.ts`: funzioni pure senza DOM; `renderHeadTags` (`robots noindex` fino a #13), `renderStatic`, `injectPortfolioHtml` (errore se mancano i segnaposto).
- Semantica: un solo `h1` (hero), `h2` per le altre quattro tappe, `h3`/`h4` per timeline, card, competenze e contatti; ogni `<section>` ha `aria-labelledby`; skip link “Vai al contenuto” è il primo focusabile.
- Contenuti condizionali: link progetto, email, social e CV compaiono solo se valorizzati; con contatti `null` la tappa finale mostra “Recapiti in arrivo”. `media[0]` diventa `<img>` o `<video preload="none">`; senza media la card usa una tavola SVG per categoria (`src/ui/assets.ts`).
- Host scena: `[data-scene-host]` contiene `[data-scene-fallback]` (Tavola 01) e `<canvas data-scene-canvas>`. Il canvas è decorativo: header, sezioni, link e navigazione funzionano senza WebGL. Sotto `68rem` header 5.25rem, scena fissa in alto `clamp(18rem, 42svh, 24rem)` con bordo carta; da `68rem` scena fissa sotto header 4.5rem e pannelli alternati `data-layout`. Focus 3px `--color-focus` offset 3px; `.stop:focus` senza outline.

## Contratti principali

```text
DriveFrame     { position, forward, speed, acceleration, steering, progress, targetProgress? }
DriveSource    { update(deltaSeconds): DriveFrame; dispose(): void }
ScrollSnapshot { scrollY, maxScroll, progress, targetU, activeId, activeIndex }
JourneyRoute   { curve, length, stops, samples, sampleAt(u), sampleAtDistance(d), bounds, seed }
CameraViewport { width, height, overlay, safeFraction, wideSafeFraction }
CameraRig      { setViewport(viewport): void; update(frame, dt, snap?): void; readonly isSettled }
WorldSystem    { group, terrain, plan, ambient, siteCount, padCount, signCount, flagCount, cloudCount, scatterCounts, update(dt, snap?, motionActive?), isSettled }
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

| Area    | File                                                                                                                              | Responsabilità                                                                |
| ------- | --------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| content | `types.ts`, `profile.ts`, `experience.ts`, `projects.ts`, `journey.ts`, `index.ts`                                                | Tipi, registry, dati, validazione, export unico                               |
| config  | `src/config.ts`, `vite.config.ts`                                                                                                 | Base URL, prerender, alias, Vitest, limite chunk 700 kB                       |
| ui      | `renderStatic.ts`, `html.ts`, `assets.ts`, `navigation.ts`, `progress.ts`; `enhance.ts`, `projectDialog.ts`, `motion.ts` (#9–#10) | Prerender, SVG, ancore accessibili, barra avanzamento                         |
| styles  | `tokens.css`, `base.css`, `layout.css`, `components.css`; `motion.css` (#10)                                                      | Design system, layout responsive, nav attiva, barra, crossfade                |
| scroll  | `ScrollJourney.ts`, `anchors.ts`                                                                                                  | Misura ancore, mappatura scroll → u, snapshot, Lenis, RAF unico               |
| drive   | `DriveSource.ts`, `ScrollDriveSource.ts`                                                                                          | Contratto e inseguimento critico dello scroll                                 |
| scene   | `createJourney.ts`, `createWorld.ts`, `route.ts`, `renderer.ts`, `cameraRig.ts`, `quality.ts`, `resources.ts`, `materials.ts`     | Entry, orchestrazione mondo, curva, renderer, camera cinematografica, qualità |
| world   | `world/road.ts`, `world/terrain.ts`, `world/dust.ts`, `world/scatter.ts`, `world/landmarks.ts`, `world/ambient.ts`                | Strada, terreno, polvere, scatter, registry landmark, nuvole e vento          |
| car     | `car/createCar.ts`, `car/animateCar.ts`                                                                                           | Low-poly procedurale, ruote, sterzo, rollio, luci                             |
| tests   | `tests/{content,renderStatic,route,anchors,drive,cameraRig,car,dust,world}.test.ts`; E2E #12                                      | Unit contenuti, prerender, route, ancore, drive, camera, camper, mondo        |
| scripts | `scripts/copy-licenses.mjs`, `scripts/capture-og.mjs` (#12–#13)                                                                   | Licenze in build, OG image locale                                             |

## Scalabilità

- **Nuovo progetto:** aggiungi un oggetto a `projects.ts`; card, tavola di categoria (o media reale) e futuri dialoghi derivano dai dati. **Nuova categoria:** estendi `PROJECT_CATEGORIES`, `PROJECT_CATEGORY_LABELS` e la tavola in `assets.ts`. **Nuova esperienza:** aggiungi un oggetto a `experience.ts`.
- **Nuova tappa:** inserisci uno `JourneyStop` in `journey.ts` (prima di `contact`) con landmark registrato e hint `route`; HTML, menu, ancore, curva, campioni, strada, terreno, piazzola, cartello, landmark, scatter (zone libere) e camera (shot da `CAMERA_SHOTS`) seguono. Il test `world` con una tappa temporanea (6 tappe) verifica la crescita automatica; il numero di tappe non è assunto da nessun modulo.
- **Nuovo `kind`/landmark:** aggiungi dato e registry (`LANDMARK_KINDS` in `types.ts`, voce in `LANDMARK_REGISTRY` con `lead`, `side`, `flag`, `label`, `build`, ramo UI in `renderStopBody` e shot in `CAMERA_SHOTS`). **CV/media:** file in `public/` + percorso relativo nei dati; `resolveAssetUrl` applica la base.

## Rendering, performance e resilienza

- Import dinamico di Three dopo il primo paint; WebGL2 assente, contesto perso o import fallito lasciano la Tavola 01, mentre scroll, menu e barra restano attivi. `prefers-reduced-motion` e `Save-Data` guidano qualità, Lenis, inerzia 3D e atmosfera.
- DPR limitato dal tier (1.75 / 1.5 / 1.25); resize via ResizeObserver + `window.resize`: nuova proiezione, `rig.setViewport` con riaggancio dello shot, nuovo frame. Un solo loop RAF in `ScrollJourney`, pausa con `document.hidden`, coda di brezza 2,4 s; #11 aggiungerà riduzione adattiva e recupero.
- `InstancedMesh` per scatter, nuvole e polvere; landmark fusi in 4 mesh per materiale; materiali/geometrie condivisi, una shadow map, nessun post-processing. Budget: ~60 fps desktop integrato, ~30 fps mobile; ≤150k triangoli e ≤100 draw call in alta (oggi 37.504 triangoli statici, 39.584 con polvere, 40–41 draw call di scena, ~67–68 col shadow pass). `frustumCulled = false` sulle istanziate distribuite nel mondo.
- Cleanup di observer, listener, geometrie, materiali, texture canvas e renderer con `ResourceScope`/cleanup LIFO; `dispose()` idempotente e `import.meta.hot.dispose` per HMR.

## Test e verifiche

- `npm run typecheck`, `npm run lint`, `npm run lint:css`, `npm run format:check`, `npm run test:run`, `npm run build`.
- Unit (89 test): `content` (13), `renderStatic` (7), `route` (10), `anchors` (8), `drive` (9), `cameraRig` (14: safe fraction, shot desktop/compact, fit viewport stretti, targetProgress, damping frame-rate, salto/reverse senza overshoot, snap/resize, input invalidi), `car` (10), `dust` (6), `world` (12: plan/registry, terreno+piazzole+strada, scatter seeded/budget/vento, landmark+cartelli+bandiere, tappa temporanea, atmosfera/riposo/snap, reduced motion, determinismo/budget, `createAmbient`).
- Verifiche #5–#7: scroll lento/veloce/reverse, menu e barra sincroni, focus/hash, refresh a metà pagina, pausa tab, fallback WebGL; camper/polvere (15–17 puff, stop, low, reduced, contesto perso/ripristinato); mondo con 5 landmark in safe area, nuvole, scatter, 0 errori console (dettagli in `docs/STATUS.md`).
- Verifiche #8 (Chrome headless CDP, preview): 1440×900, 1366×768, 1280×720, 768×1024, 390×844 @2x, 360×800 @2x con le 5 tappe nella safe area (desktop) o nella finestra scena (compact), testi intatti, overflow 0; salti menu, rotella avanti/indietro e reverse con camper inquadrato, riposo a 0 rAF (2,6–3,1 s, stress 4,4 s), DOM/listener invariati; reduced motion con 0 rAF; 1100×760 stretto con fit; console pulita. Dettagli e metriche in `docs/STATUS.md`.
- Non dichiarare metriche non misurate; registrarle in `docs/STATUS.md` in modo sintetico.
