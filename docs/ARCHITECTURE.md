# Architettura

## Stato e principi

- **Presente (#1):** `index.html`, `src/main.ts` (font + stili), `src/shared/bootstrap.ts`, `src/styles/tokens.css`, `src/styles/base.css`.
- **Previsto (#2+):** contenuti, UI, scroll, scena 3D, test E2E, workflow. Non assumere che esistano prima del prompt che li crea.
- `src/content` contiene dati e testi: non importa Three.js né DOM.
- `src/ui` rende HTML statico e aggiunge interazioni progressive; `src/scene` non possiede contenuti editoriali.
- `src/scroll` traduce documento e ancore in avanzamento normalizzato; nessuna coordinata di tappa fuori da `route.ts`.

## Flussi

```text
content/stops -> renderStatic + plugin transformIndexHtml -> index.html (in dist)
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
- `JourneyStop`: `id`, `kind`, `navLabel`, `eyebrow`, `title`, `intro`, `layout`, `scene.landmark`, `scene.accent`, `scene.seed`, `route?`.
- `Project`: `slug`, `title`, `category`, `year`, `summary`, `problem`, `solution`, `stack`, `media?`, `links`, `featured`.
- `Experience`: `id`, `role`, `company`, `period`, `location`, `summary`, `highlights`, `stack`.
- `profile`: identità, competenze, contatti, social, `siteUrl`, `cvUrl`; valori assenti = `null`.

## Mappa file (prevista)

| Area    | File                                                                                                                     | Responsabilità                                    |
| ------- | ------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------- |
| content | `types.ts`, `profile.ts`, `experience.ts`, `projects.ts`, `journey.ts`, `index.ts`                                       | Dati tipizzati, validazione, export unico         |
| config  | `src/config.ts`                                                                                                          | Base URL, helper asset, costanti sito             |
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
- **Nuova categoria:** estendi l'unione TypeScript e la mappa label italiane; i filtri derivano dai dati.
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
- Unit: validazione contenuti, route (stop ordinati, niente NaN), mapping scroll, resize.
- E2E (#12): Chromium desktop/mobile, dialoghi, deep link, reduced motion, no-WebGL, console pulita, axe.
- Non dichiarare metriche non misurate; registrarle in `docs/STATUS.md` in modo sintetico.
