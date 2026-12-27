# Architettura

## Stato e principi

- **Presente (#1–#11):** `index.html`, `vite.config.ts`, `src/main.ts`, `src/content/*`, `src/config.ts`, `src/ui/{renderStatic,html,assets,navigation,progress,enhance,projectDialog,motion,lazyMedia}.ts`, `src/scroll/{ScrollJourney,anchors}.ts`, `src/drive/{DriveSource,ScrollDriveSource}.ts`, `src/scene/*` (route, renderer, qualità, `adaptiveQuality`, `devHud`, materiali, lifecycle, `cameraRig`, `createWorld`, entry), `src/scene/car/{createCar,animateCar}.ts`, `src/scene/world/{road,terrain,dust,scatter,landmarks,ambient}.ts`, `src/styles/*` (incluso `motion.css`), `tests/{content,renderStatic,projectDialog,motion,quality,adaptiveQuality,route,anchors,drive,cameraRig,car,dust,world}.test.ts`.
- **Previsto (#12+):** E2E/CI, deploy. Non assumere che esistano prima del prompt che li crea.
- `src/content` contiene dati, tipi e validazione: non importa Three.js, DOM o config. `src/scene` e `src/drive` non possiedono contenuti editoriali: leggono `stops`, la route e il registry landmark.
- `src/scroll/anchors.ts` è puro (niente DOM/Three). `src/ui` rende HTML statico e aggiunge interazioni progressive; `navigation.ts` e `progress.ts` leggono lo snapshot di `ScrollJourney`. `src/styles` è mobile-first (breakpoint 68rem, card da 40rem); i moduli importati da `vite.config.ts` usano estensioni `.ts` esplicite.

## Flussi

```text
template index.html (<!--app-head-->, <!--app-html-->) + content
  -> plugin Vite transformIndexHtml (order: 'pre') -> injectPortfolioHtml -> dist/index.html completo (media dialoghi con data-lazy-src/poster)

src/main.ts: font + CSS + ScrollJourney(stops) -> initMotion + initNavigation + initScrollProgress + initEnhancements
  -> motion.ts: html[data-motion] + reveal una tantum; enhance.ts: filtri/stato vuoto + copia email + lazy card media + projectDialog
  -> Save-Data attivo: data-scene-state="static", Tavola 01 + pulsante hero [data-scene-load] "Carica la scena 3D" (nessun import scena)
  -> altrimenti dopo il primo paint (doppio rAF + idle) o al click esplicito: import('./scene/createJourney.ts') (chunk app + chunk vendor three)
     -> buildRoute(stops) -> scroll.setStopProgress -> renderer + luci + createWorld(route, qualità, scope)
     -> createWorld: planLandmarks -> terrain(pads) -> road -> scatter -> landmarks -> ambient -> setTier a runtime
     -> camper + dust + ScrollDriveSource + cameraRig + carAnimator + adaptiveQuality + scroll.addFrameListener -> primo frame -> data-scene-state="ready"
     -> import fallito / WebGL2 assente / errore render -> data-scene-state="fallback" (Tavola 01); con Save-Data il pulsante diventa "Riprova la scena 3D"

scroll -> drive -> camera, camper, polvere, atmosfera (loop RAF unico di ScrollJourney):
  ancore DOM [data-stop] --(top, scroll-margin-top)--> anchors.ts -> AnchorLayout (scrollY, progress)
  window.scrollY + AnchorLayout --mapScrollToU / findActiveAnchorIndex--> ScrollSnapshot
     { scrollY, maxScroll, progress, targetU, activeId, activeIndex }      [nessuno smorzamento, nessuna allocazione se invariato]
        |-- subscribe --> navigation.ts (aria-current) + progress.ts (barra header)
        |-- targetU ----> ScrollDriveSource.getTargetU() -> DriveFrame { progress, targetProgress } -> rig + carAnimator + dust
        |                 -> world.update(dt, snap, motionActive) -> renderFrame -> publish dataset -> adaptive.record(dt)
        `-- addFrameListener(dt) -> true finché drive, camera, camper, polvere o brezza non sono assestati
```

- **UI vs 3D:** menu, focus e barra seguono lo scroll reale; solo il movimento 3D (drive, camera, camper, atmosfera) è smorzato. **Loop RAF unico:** vive in `ScrollJourney`; parte su input/scroll e si ferma a riposo (0 rAF da fermo). `world.update` restituisce true solo mentre drive/camera/camper/polvere si muovono o per la coda di brezza (`AMBIENT.holdSeconds = 2,4 s`); in reduced motion `snap` azzera subito tutto. `visibilitychange` cancella il RAF con tab nascosta, azzera `lastTickTime` (al ritorno il primo dt è `1/60`, mai il buco) e `adaptive.reset()`; Lenis 1.3.32 usa `autoRaf: false`/`raf(time)` nel loop (a fine animazione 2 rAF one-shot `scrollend`). Reveal WAAPI/IO e transizioni CSS restano fuori dal loop.
- **Hot path senza allocazioni:** `ScrollJourney.sync()` riusa lo snapshot e salta i calcoli se layout e `scrollY` non cambiano; listener iterati senza `Array.from`; `ScrollDriveSource` campiona con `route.writeSampleAt(progress, target)` (stessi valori di `sampleAt`, zero oggetti per frame); `navigation.ts` tocca il DOM solo al cambio tappa; `createJourney` pubblica stringhe/dataset solo su cambio (progresso quantizzato a 3 decimali); camper, camera, polvere, scatter, bandiere e nuvole non allocano per frame.
- **Lenis e ancore:** `smoothWheel: true`, `syncTouch: false`, `smoothKeyboard: false`, `anchors: false`, `lerp: 0.09`, `respectReducedMotion: true`; touch e tastiera restano nativi; con `prefers-reduced-motion` Lenis non nasce e il toggle live lo crea/disfà. Niente `scroll-behavior: smooth` CSS. Deep link `?progetto=<slug>` via History API (apertura `pushState`, chiusura `replaceState`, `popstate` apre/chiude). `VITE_BASE` normalizzato in `vite.config.ts` e passato a Vite, `renderStatic` e `resolveAssetUrl`.

## Scroll, drive e camera cinematografica (#5, #8)

- **`scroll/anchors.ts`:** `createAnchorLayout` (top − scrollMarginTop, clamp, monotono), `mapScrollToU` (interpolazione lineare a tratti), `findActiveAnchorIndex`/`activeAnchorId` (ultima ancora raggiunta, tolleranza 1 px), `anchorScrollFor`, `computeMaxScroll`.
- **`scroll/ScrollJourney.ts`:** snapshot dallo scroll reale, notificato solo se cambia; `setStopProgress(route.stops.progress)`; ricalcolo ancore su `resize`, `ResizeObserver` (body + sezioni), `document.fonts`, `load`, `popstate`/`hashchange`; API `subscribe`, `addFrameListener`, `scrollToAnchor`, `scrollToY`, `refresh`, `setScrollLocked`, `dispose`.
- **`scene/cameraRig.ts`:** `CAMERA_SHOTS` per `LandmarkKind` (overlay/compact) e `CAMERA_FRAMING` (`panelWidthRem 41`, `panelWideWidthRem 46`, `fitReference 0.75`, `fitMax 1.8`, `damping 3.6/s`, `settle 0.002`); `measureSafeFraction` pura; shot/layout da `DriveFrame.targetProgress`, posa da `progress`; blend smoothstep, smorzamento `1 − e^(−λ·dt)`, `snap` a init/resize/reduced; FOV 38/near/far invariati.
- **`drive/DriveSource.ts` + `ScrollDriveSource.ts`:** `DriveFrame { position, forward, speed, acceleration, steering, progress, targetProgress }`; smorzatore critico esatto (ω 3.6/s, `maxDelta` 0.1 s, aggancio alla creazione, nessun overshoot); `reducedMotion()` aggancia a ogni update; `dispose()` idempotente.
- **`ui/navigation.ts` + `progress.ts`:** click delegato sui link `#id` (`preventDefault`, `scrollToAnchor`, `pushState`, focus con `preventScroll`); `aria-current="location"`; barra `aria-hidden` in header (`scaleX` senza transizioni) e punta ocra via `--scroll-progress`.

## Camper e polvere (#6, #11)

- **`car/createCar.ts`:** 11 mesh statiche fuse per materiale + 4 ruote × 4 mesh = 27 mesh, 9.896 tris, 23 caster, nessun `receiveShadow`; `CarRig { root, body, wheels[4], tailMaterial, wheelRadius }`; palette in `CAR_COLORS`, ingombri `CAR_SPEC`, luci `CAR_LIGHTING`.
- **`car/animateCar.ts`:** posa a `position.y + ROAD.surfaceLift`, terna X=destra/Y=normale/Z=−forward; ruote `−distance/radius`, sterzo ±0,46 rad, rollio ≤6°, beccheggio ≤2,9°, stop (decelerazione >2,4 u/s², |speed| >0,18); `snap`, `isSettled`, nessuna allocazione per frame.
- **`world/dust.ts`:** `InstancedMesh` pooled (icosaedro smooth 80 tris, 1 draw call, trasparente 0.40); `DUST_BUDGETS` high 26 / medium 18 / low 0; solo oltre 2,2 u/s, ritmo 28/s saturo a 12 u/s, vita 0,45–0,8 s; dietro l'asse posteriore in avanti, davanti all'anteriore in retromarcia; `setTier(tier)` riduce il budget (0 svuota e spegne, `mesh.count` aggiornato subito), `clear()`/`snap`/reduced svuotano; `capacity` = budget allocato al tier iniziale.

## Mondo, landmark e atmosfera (#7, #11)

- **`createWorld.ts`:** `planLandmarks` → `createTerrain` → `createRoad` → `createScatter` → `createLandmarks` → `createAmbient`; espone `group`, `plan`, `terrain`, `ambient`, conteggi, `scatterCounts`, `update`, `setTier(tier)` (scatter + nuvole; terreno e landmark restano quelli iniziali) e `isSettled`. `cloudCount` è un getter sulle nuvole attive.
- **`world/terrain.ts`:** griglia XZ (margine 30 u), piano strada a `yCurva − 0.04` entro corridoio+0.6, raccordo 10 u, value-noise seedato, piazzole livellate con `padRoadGate`, `heightAt` per triangoli, `roadDistanceAt`.
- **`world/road.ts`:** 3 mesh (superficie 4,8 u a +0.065, spalle 1,15 u con piega a +0.016 e bordo −0.072, tratteggio 1,45 u ogni 3,4 u a +0.082), colori per vertice, niente texture.
- **`world/landmarks.ts`:** `LANDMARK_REGISTRY` (gate `lead 15, side right, archLead 5.6`; studio `10.5, right`; depot `12.5, left`; pavilion `16, left`; lookout `12.5, right`); piazzole ellittiche 4,8×2,25, cartello con atlante canvas 256×320 (fallback tinta), bandiere con `vertexOffset`; landmark fusi in 4 mesh (`landmarks-static`, `-glass`, `landmark-signs`, `landmark-flags`).
- **`world/scatter.ts`:** `SCATTER_BUDGETS` high 84/56/520, medium 62/40/340, low 38/24/160; PRNG xorshift seedato, rigetto da strada/piazzole/pendenze/spaziatura; 4 `InstancedMesh` (`scatter-canopy`, `-trunk`, `-rocks`, `-grass`, colori per istanza, chiome `DynamicDrawUsage`); `setTier` limita `count` (mai oltre le istanze generate) e il vento aggiorna solo le chiome attive.
- **`world/ambient.ts`:** `InstancedMesh` nuvole (140 tris, 1 draw call, crema emissivo), `cloudBudgets` 12/9/6 → 10/8/6 effettive; deriva 0.42 u/s lungo `AMBIENT_WIND`; orologio `update(dt, snap, motionActive)` con `holdSeconds 2.4`; `setTier` riduce `cloudMesh.count` (≤ budget e ≤ generate), le matrici di tutte le generate restano pronte per la risalita.

## Scena 3D: route, qualità adattiva, WebGL e budget (#4–#11)

- **Route (`route.ts`):** `buildRoute(stops)` puro; Catmull-Rom centripeta, estensioni 9 u + 10 u, stop frame con progresso ad arco, 273 campioni; `sampleAt`, `writeSampleAt` (stessi valori, target mutabile), `sampleAtDistance`, `bounds`, `seed`.
- **Renderer e luce (`renderer.ts`, `materials.ts`):** WebGL2, `SRGBColorSpace`, `ACESFilmicToneMapping` esposizione 1.0, `PCFShadowMap`; sfondo/nebbia `#dfe8e1`, sole `#ffe2ba` 2.3 + `HemisphereLight` 0.92, FOV 38, near 0.1, far 420; nessun post-processing. `acquireContext` senza eccezioni; `disposeRenderer` con `forceContextLoss`.
- **Tier qualità (`quality.ts`, `DUST_BUDGETS`, `SCATTER_BUDGETS`, `cloudBudgets`):**

| Tier   | DPR max | AA  | Ombre (PCF) | Terreno (cella/segmenti) | Scatter alberi/rocce/ciuffi | Nuvole | Polvere |
| ------ | ------: | --- | ----------- | ------------------------ | --------------------------- | -----: | ------: |
| high   |    1.75 | sì  | 2048        | 2.6 / 128                | 84 / 56 / 520               |     10 |      26 |
| medium |    1.50 | sì  | 1024        | 3.2 / 104                | 62 / 40 / 340               |      8 |      18 |
| low    |    1.25 | no  | assenti     | 4.0 / 80                 | 38 / 24 / 160               |      6 |       0 |

Il DPR effettivo è `min(max(devicePixelRatio, 1), DPR max)` (limita solo display HiDPI). Scelta iniziale: `low` se Save-Data, `deviceMemory ≤2` o core `≤2`; `medium` se pointer coarse, viewport `<68rem`, memoria `≤4` o core `≤4`; altrimenti `high`. `resolveInitialQuality({ ignoreSaveData: true })` serve al caricamento esplicito.

- **Adattamento (`adaptiveQuality.ts`, puro):** `createAdaptiveQuality({ ceiling })` misura solo frame attivi (delta loop ×1000, clampato a 50 ms dal loop; `maxSampleMs 250`); fascia morta 22 ms (≈45 fps) / 14,5 ms (≈69 fps): a 60 fps (16,7 ms) non cambia nulla. Finestre con ≥30 frame e ≥900 ms; 2 finestre lente consecutive per scendere di un tier, 4 veloci consecutive per risalire, cooldown 2500 ms di frame attivi, `reset()` su tab nascosta. Un tier recuperato una volta e poi riabbandonato viene bloccato: niente oscillazioni. Non scende sotto `low` né sale oltre `ceiling`. `onFrame` applica il nuovo tier: `world.setTier` + `dust.setTier`, ombre (toggle con `material.needsUpdate`; cambio risoluzione con dispose della shadow map perché Three la ricrea solo se `map === null`), DPR via `resizeRenderer` e render immediato; pubblica `data-scene-tier`, `data-scene-dpr`, `data-scene-calls`, `data-scene-triangles`.
- **HUD (`devHud.ts`):** import dinamico solo se `import.meta.env.DEV && ?debug=1`; pannello fisso `aria-hidden` con tier/ceiling, DPR, dimensioni, frame time reale (gap tra frame <500 ms, non il delta clampato), draw call, triangoli, polvere, geometrie, texture, programmi, stato, cambi tier, contesti persi; ridisegno ogni 250 ms, `pointer-events: none`. In produzione il ramo è eliminato (nessun chunk né stringa HUD in `dist`).
- **Recovery WebGL:** `webglcontextlost` chiama `preventDefault()` → `contextLost`, `adaptive.reset()`, `data-scene-state="fallback"`: il CSS nasconde subito il canvas (`opacity 0`, `transition: none`) e mostra la Tavola 01, senza flash neri; il loop smette di chiedere frame. `webglcontextrestored` scarta il riferimento `sun.shadow.map = null` senza `dispose()` (evita warning `delete` sul nuovo contesto), forza `shadowMap.needsUpdate`, `measure(true)` ridisegna e riporta `ready`. `renderer.render` in `try/catch`: un errore imposta fallback e un solo `console.warn`. Import scena fallito in `main.ts`: fallback + warning gestito, UI viva; con Save-Data il pulsante riappare come “Riprova la scena 3D” e il click successivo ricarica. Listener registrati una sola volta in `ResourceScope` (LIFO, `dispose()` idempotente), nessuna ri-registrazione su restore/resize.
- **Save-Data:** `main.ts` legge `readQualitySignals().saveData`; se true non importa la scena, imposta `data-scene-state="static"`, mostra il pulsante `[data-scene-load]` (nell’hero, `hidden` nel prerender, ≥44 px, icona compass) e al click/Enter chiama `startScene({ ignoreSaveData: true })` (import + `createJourney`); stato `loading` → `ready`/`fallback`.
- **Budget:** route 89.15 u. Triangoli statici (senza shadow pass): mondo high 27.608 / medium 21.668 / low 15.996; con camper (9.896) 37.504 / 31.564 / 25.892; con polvere piena (80 tris × puff) 39.584 / 33.004 / 25.892. Draw call di scena 40 statiche (41 con polvere; 40 in low). `renderer.info.render` osservato include lo shadow pass: high 67 call / 60.556 tri a riposo (68 / 61.036 con polvere), medium 67 / 52.016 (mobile e desktop), low 40 / 25.892. Chunk #11: HTML 100.19 kB (19.49 gzip), CSS 51.38 kB (12.16 gzip), main 53.87 kB (16.77 gzip), `createJourney` 76.51 kB (28.15 gzip), vendor `three` 583.02 kB (146.18 gzip) → scena lazy 659.53 kB (174.33 gzip) in 2 chunk cacheabili; `chunkSizeWarningLimit` 700 kB.

## Prerender e UI statica e interattiva (#3, #9–#11)

- `src/ui/html.ts`: `escapeHtml`, `renderAttributes`, `joinClassNames`. `renderStatic.ts` è puro: `renderHeadTags` (`robots noindex` fino a #13), `renderStatic`, `injectPortfolioHtml` (errore se mancano i segnaposto). Un solo `h1`, `h2` per le altre tappe, `aria-labelledby` per sezione, skip link primo focusabile; host scena `[data-scene-host]` `aria-hidden` con `[data-scene-fallback]` (Tavola 01) e canvas; sotto 68rem header 6rem e scena `clamp(18rem, 42svh, 24rem)` in alto, da 68rem header a `min-height` con wrap (zoom testo 200%) e pannelli alternati; focus 3px, target ≥44px; `[data-reveal]` gestito da `motion.ts` (pending solo con JS full motion).
- **Progetti (#9):** card con trigger `?progetto=<slug>`, filtri derivati (`hidden` finché `enhance.ts` non li attiva, `aria-pressed`, conteggio `aria-live`, stato vuoto), un `<dialog>` prerenderizzato per progetto (`data-project-dialog`, `data-lenis-prevent`, `aria-labelledby`, chiusura `autofocus`) con problema, soluzione, stack, media e soli link reali; senza link nota “Demo e codice non pubblici al momento.”; senza media tavola SVG locale.
- **Media lazy (#11):** `renderStatic` scrive i media dei dialoghi senza `src`/`poster` ma con `data-lazy-src`/`data-lazy-poster` (`loading="lazy"`, `decoding="async"`, video `preload="none"` senza autoplay); le card mantengono `src` (immagini lazy native, video `preload="none"`) e differiscono il solo poster con `data-lazy-poster`. `ui/lazyMedia.ts` promuove gli attributi (`hydrateLazyMedia`/`hydrateLazyElement`); `projectDialog.ts` idrata il dialogo all’apertura (anche da deep link), `enhance.ts` osserva i media delle card con `IntersectionObserver` (`rootMargin: 300px 0px`, fallback immediato senza IO) escludendo i dialoghi. Il video non viene scaricato finché non si avvia.
- **Dialoghi (`projectDialog.ts`, `enhance.ts`):** `showModal`, focus nativo e ripristino al rAF dopo `close()`, Escape/backdrop/X, `popstate`, helper puri `resolveProjectParam`/`updateProjectUrl`; apertura `pushState`, chiusura `replaceState`; scroll lock con `ScrollJourney.setScrollLocked(true)` (classe `html.is-scroll-locked`, Lenis stop/start, compensazione scrollbar); copia email con clipboard + fallback + `role="status"`; CV solo con `cvUrl`. Contatti `null` → “Recapiti in arrivo”.

## Contratti principali

```text
DriveFrame     { position, forward, speed, acceleration, steering, progress, targetProgress? }
DriveSource    { update(deltaSeconds): DriveFrame; dispose(): void }
ScrollSnapshot { scrollY, maxScroll, progress, targetU, activeId, activeIndex }
JourneyRoute   { curve, length, stops, samples, sampleAt(u), writeSampleAt(u, target), sampleAtDistance(d), bounds, seed }
CameraRig      { setViewport(viewport): void; update(frame, dt, snap?): void; readonly isSettled }
WorldSystem    { group, terrain, plan, ambient, counts, update(dt, snap?, motionActive?), setTier(tier), isSettled }
DustSystem     { mesh, capacity, budget, activeCount, update(frame, dt, snap?), setTier(tier), clear(), isSettled }
AdaptiveQuality{ tier, ceiling, changes, lastAverageMs, record(frameMs): QualityTier|null, reset() }
JourneyHandle  { dispose(): void }
ProjectDialogsHandle { open(slug): boolean; close(): void; activeSlug: string | null; dispose(): void }
```

- V1: sola `ScrollDriveSource`; `FreeDriveSource` è il gancio futuro (bonus, fuori perimetro V1). Schema contenuti: fonte unica `src/content/types.ts`, export in `src/content/index.ts`; `PortfolioContent { profile, experiences, projects, stops }`.

## Schema e invarianti contenuti (#2)

- `src/content/index.ts` esporta dati, `content`, `validateContent`, `assertContentValid`, `ContentValidationError`; collezioni: 3 esperienze, 4 progetti, 5 tappe (`hero → about → experience → projects → contact`), 3 gruppi di competenze; `hero` solo in apertura, `contact` solo in chiusura.
- Slug/ID kebab-case univoci; registry `JOURNEY_STOP_KINDS`, `JOURNEY_LAYOUTS`, `LANDMARK_KINDS`, `SCENE_ACCENTS`, `PROJECT_CATEGORIES`, `PROJECT_CATEGORY_LABELS`; `scene.seed` intero ≥0; hint `route` (`length>0`, `turn`/`rise` finiti). URL `http(s)` assoluti o `null`; email valida o `null`; percorsi relativi a `public/` per media/poster/`cvUrl`; `video` richiede `poster` e `preload: 'none'`. Placeholder #2: nessun link inventato; email, social, sito, CV e link progetti restano `null`.

## Mappa file

| Area    | File                                                                                                                                                             | Responsabilità                                                             |
| ------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| content | `types.ts`, `profile.ts`, `experience.ts`, `projects.ts`, `journey.ts`, `index.ts`                                                                               | Tipi, registry, dati, validazione, export unico                            |
| config  | `src/config.ts`, `vite.config.ts`                                                                                                                                | Base URL, prerender, alias, Vitest, split chunk three, limite 700 kB       |
| ui      | `renderStatic.ts`, `html.ts`, `assets.ts`, `navigation.ts`, `progress.ts`, `enhance.ts`, `projectDialog.ts`, `motion.ts`, `lazyMedia.ts`                         | Prerender, SVG, ancore, barra, filtri/copia/dialoghi, motion, media lazy   |
| styles  | `tokens.css`, `base.css`, `layout.css`, `components.css`, `motion.css`                                                                                           | Design system, layout responsive, token moto, reveal/dialoghi, fallback    |
| scroll  | `ScrollJourney.ts`, `anchors.ts`                                                                                                                                 | Misura ancore, scroll → u, snapshot, Lenis, RAF unico, pausa/ripresa       |
| drive   | `DriveSource.ts`, `ScrollDriveSource.ts`                                                                                                                         | Contratto e inseguimento critico dello scroll senza allocazioni            |
| scene   | `createJourney.ts`, `createWorld.ts`, `route.ts`, `renderer.ts`, `cameraRig.ts`, `quality.ts`, `adaptiveQuality.ts`, `devHud.ts`, `resources.ts`, `materials.ts` | Entry, mondo, curva, renderer, camera, tier, adattamento, HUD dev, cleanup |
| world   | `world/road.ts`, `world/terrain.ts`, `world/dust.ts`, `world/scatter.ts`, `world/landmarks.ts`, `world/ambient.ts`                                               | Strada, terreno, polvere, scatter, registry landmark, nuvole e vento       |
| car     | `car/createCar.ts`, `car/animateCar.ts`                                                                                                                          | Low-poly procedurale, ruote, sterzo, rollio, luci                          |
| tests   | `tests/{content,renderStatic,projectDialog,motion,quality,adaptiveQuality,route,anchors,drive,cameraRig,car,dust,world}.test.ts`; E2E #12                        | Unit contenuti, prerender, media lazy, motion, qualità, adattamento, mondo |
| scripts | `scripts/copy-licenses.mjs`, `scripts/capture-og.mjs` (#12–#13)                                                                                                  | Licenze in build, OG image locale                                          |

## Scalabilità

- **Nuovo progetto:** aggiungi un oggetto a `projects.ts`; card, filtro, dialogo, tavola/media e deep link derivano dai dati. **Nuova categoria:** `PROJECT_CATEGORIES`, `PROJECT_CATEGORY_LABELS`, tavola in `assets.ts`. **Nuova esperienza:** oggetto in `experience.ts`.
- **Nuova tappa:** `JourneyStop` in `journey.ts` (prima di `contact`) con landmark registrato e hint `route`; HTML, menu, ancore, curva, strada, terreno, piazzola, cartello, landmark, scatter e camera (`CAMERA_SHOTS`) seguono; test `world` con 6 tappe verifica la crescita.
- **Nuovo `kind`/landmark:** dato + registry (`LANDMARK_KINDS`, `LANDMARK_REGISTRY` con `lead`/`side`/`flag`/`label`/`build`, ramo UI, shot in `CAMERA_SHOTS`). **CV/media:** file in `public/` + percorso relativo nei dati; `resolveAssetUrl` applica la base.

## Verifiche e QA

- Comandi: `npm run typecheck`, `lint`, `lint:css`, `format:check`, `test:run`, `build`. Unit (109 test): `content` 13, `renderStatic` 10, `projectDialog` 2, `motion` 5, `quality` 2, `adaptiveQuality` 5, `route` 11, `anchors` 8, `drive` 9, `cameraRig` 14, `car` 10, `dust` 7, `world` 13.
- Verifiche #5–#10 (dettagli in `docs/STATUS.md`): scroll lento/veloce/reverse, menu e barra sincroni, focus/hash, refresh, pausa tab, fallback WebGL; camper/polvere/mondo/camera; dialoghi, deep link, filtri; tastiera, zoom 200% viewport e testo, contrasto 123 testi, reveal, reduced motion live full↔reduce, 390/360/768 e desktop senza overflow, console pulita.
- Verifiche #11 (Chrome headless CDP, preview e dev): tier e DPR su desktop 1440×900@2, mobile emulato 390×844@2 touch, low 2 core; `renderer.info` e frame time rAF; adattamento high→medium→low sotto carico simulato e stabilità a 60 Hz; contesto perso/ripristinato ×3 anche a metà pagina; tab nascosta e ripresa senza salti; 30 resize + 60 resize sintetici con listener/heap invariati; import fallito (con e senza Save-Data + retry), rete lenta `none→loading→ready`; lazy media su variante ricca temporanea (poi ripristinata); HUD solo dev con `?debug=1`; regressioni #9/#10. Dettagli e numeri in `docs/STATUS.md`.
- Non dichiarare metriche non misurate; registrarle in `docs/STATUS.md` in modo sintetico.
