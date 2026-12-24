# Architettura

## Stato e principi

- **Presente (#1–#2):** `index.html`, `src/main.ts` (font + stili), `src/shared/bootstrap.ts`, `src/styles/tokens.css`, `src/styles/base.css`, `src/content/*`, `src/config.ts`, `tests/content.test.ts`.
- **Previsto (#3+):** UI, scroll, scena 3D, test E2E, workflow. Non assumere che esistano prima del prompt che li crea.
- `src/content` contiene dati, tipi e validazione: non importa Three.js, DOM o config.
- `src/ui` rende HTML statico e aggiunge interazioni progressive; `src/scene` non possiede contenuti editoriali.
- `src/scroll` traduce documento e ancore in avanzamento normalizzato; nessuna coordinata di tappa fuori da `route.ts`.

## Flussi

```text
content/index -> assertContentValid -> renderStatic + transformIndexHtml -> index.html (in dist)
content/stops -> buildRoute(stops) -> stop frame (posizione, tangente, piazzola)
                                    -> road/terrain/scatter/landmarks/camera
DOM anchors -> ScrollJourney -> targetU -> ScrollDriveSource -> DriveFrame -> car + cameraRig
```

- La lunghezza del documento è data dalle sezioni HTML; il canvas fixed non impone altezze.
- L'HTML attivo segue lo scroll reale; l'inerzia riguarda solo il movimento 3D.
- Deep link progetti: `?progetto=<slug>` via History API, senza router.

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
- `src/config.ts`: `BASE_PATH` normalizzato da `import.meta.env.BASE_URL`, `assetUrl(path)` e `siteConfig` (`lang`, `locale`, `themeColor`, `projectQueryParam`).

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

## Mappa file (prevista)

| Area    | File                                                                                                                     | Responsabilità                                    |
| ------- | ------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------- |
| content | `types.ts`, `profile.ts`, `experience.ts`, `projects.ts`, `journey.ts`, `index.ts`                                       | Tipi, registry, dati, validazione, export unico   |
| config  | `src/config.ts`                                                                                                          | Base URL, `assetUrl`, costanti sito               |
| tests   | `tests/content.test.ts`                                                                                                  | Unit: dati validi, link assenti, validazione      |
| scroll  | `ScrollJourney.ts`, `anchors.ts`                                                                                         | Anchor di sezione, `targetU`, resize/font reflow  |
| scene   | `createJourney.ts`, `renderer.ts`, `route.ts`, `quality.ts`, `resources.ts`, `materials.ts`                              | Bootstrap scena, curva, tier, lifecycle           |
| camera  | `cameraRig.ts`                                                                                                           | Shot di tappa, lookahead, smorzamento             |
| drive   | `DriveSource.ts`, `ScrollDriveSource.ts`                                                                                 | Contratto e inseguimento elastico dello scroll    |
| car     | `car/createCar.ts`, `car/animateCar.ts`                                                                                  | Low-poly procedurale, ruote, sterzo, rollio, luci |
| world   | `world/createWorld.ts`, `terrain.ts`, `road.ts`, `scatter.ts`, `landmarks.ts`, `ambient.ts`, `dust.ts`                   | Strada, terreno, instancing, landmark, atmosfera  |
| ui      | `renderStatic.ts`, `enhance.ts`, `html.ts`, `assets.ts`, `navigation.ts`, `progress.ts`, `projectDialog.ts`, `motion.ts` | Prerender, dialoghi, navigazione, reveal          |
| styles  | `tokens.css`, `base.css`, `layout.css`, `components.css`, `motion.css`                                                   | Design system e responsive                        |
| scripts | `scripts/copy-licenses.mjs`, `capture-og.mjs`                                                                            | Licenze in build, OG image locale                 |

## Scalabilità

- **Nuovo progetto:** aggiungi un oggetto a `projects.ts`; card, filtri e dialogo si generano dai dati.
- **Nuova categoria:** estendi `PROJECT_CATEGORIES` e `PROJECT_CATEGORY_LABELS` in `types.ts`; i filtri derivano dai dati.
- **Nuova esperienza:** aggiungi un oggetto a `experience.ts`; timeline e conteggi seguono.
- **Nuova tappa:** inserisci uno `JourneyStop` in `journey.ts` (prima di `contact`) con landmark già registrato; HTML, menu, curva, piazzole, segnali e camera seguono.
- **Nuovo `kind`/landmark:** aggiungi il dato e registra il renderer HTML e/o il builder nel registry dedicato.
- **CV:** file in `public/cv/cv.pdf` + `profile.cvUrl = 'cv/cv.pdf'`; se `null`, il pulsante non appare.
- `buildRoute(stops)` usa `route.length/turn/rise` o default deterministici; rigenera i frame a ogni modifica.

## Rendering, performance e resilienza

- Import dinamico di Three dopo il primo paint; `prefers-reduced-motion`, `Save-Data`, WebGL assente o contesto perso portano a fallback/qualità statici.
- DPR max 1.75 desktop / 1.5 mobile, riduzione adattiva con isteresi; pausa con `document.hidden`.
- Un solo loop RAF condiviso con Lenis; `dt` limitato; zero allocazioni evitabili nel frame.
- `InstancedMesh` per scatter, materiali/geometrie condivisi, una shadow map, nessun post-processing.
- Budget: ~60 fps desktop integrato, ~30 fps mobile; <=150k triangoli e <=100 draw call in alta.
- Cleanup di RAF, observer, listener, geometrie, materiali e texture anche in HMR.

## Test e verifiche

- `npm run typecheck`, `npm run lint`, `npm run lint:css`, `npm run format:check`, `npm run test:run`, `npm run build`.
- Unit (#2): `tests/content.test.ts` copre dati, link assenti, URL/asset/media/route e fallimenti (slug/ID duplicati, hero/contact, riferimenti).
- Unit successive: route (stop ordinati, niente NaN), mapping scroll, resize. E2E (#12): Chromium desktop/mobile, dialoghi, deep link, reduced motion, no-WebGL, console pulita, axe.
- Non dichiarare metriche non misurate; registrarle in `docs/STATUS.md` in modo sintetico.
