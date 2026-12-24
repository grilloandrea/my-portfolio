# Stato

Fase attuale: **#6 completata — il camper compatto sostituisce la coupé come veicolo del diorama**.
Prossimo prompt: **#7 Terreno, landmark data-driven e mondo vivo**.
Repo: `https://github.com/grilloandrea/my-portfolio` (pubblico, `main` tracciato). URL produzione: non configurato.

## Roadmap

- [x] #1 Bootstrap, tooling, Git e documentazione
- [x] #2 Modello dati tipizzato e placeholder realistici
- [x] #3 Prerender HTML e design system editoriale responsive
- [x] #4 Fondazioni Three.js, route data-driven e fallback WebGL
- [x] #5 Scroll engine, ancore e sincronizzazione del percorso
- [x] #6 Veicolo procedurale (camper compatto) e dinamica veicolare
- [ ] #7 Terreno, landmark data-driven e mondo vivo
- [ ] #8 Camera cinematografica e composizione per tappa
- [ ] #9 Progetti, modali accessibili, deep link e contatti
- [ ] #10 Micro-interazioni, motion UI e accessibilità del movimento
- [ ] #11 Performance adattiva e resilienza WebGL
- [ ] #12 Test automatici, axe, Lighthouse e release candidate
- [ ] #13 Contenuti reali, SEO, social card e polish finale
- [ ] #14 Deploy GitHub Pages e verifica live
- [ ] Bonus: Guida libera opzionale (dopo `v1.0.0`)

## Decisioni recenti

- Stack: Vite 8 + TypeScript 6 (`6.0.3`) strict + Three vanilla + Lenis; UI prerenderizzata via plugin Vite. Hosting previsto: GitHub Pages con GitHub Actions e base `VITE_BASE`.
- Styling: CSS custom properties + WAAPI, BEM, breakpoint 68rem/40rem; font self-hosted Fraunces Variable e Manrope Variable (OFL-1.1). Contenuti in `src/content/` con validazione runtime; placeholder #2 con link, email, social, sito e CV = `null`.
- #3 Prerender: `injectPortfolioHtml` → `renderHeadTags` + `renderStatic`; sotto 68rem header 5.25rem e scena in alto `clamp(18rem, 42svh, 24rem)`; da 68rem scena fissa e pannelli alternati; tavole SVG locali per i progetti.
- #4 Route: `buildRoute(stops)` → Catmull-Rom centripeta; hint `length`/`turn`/`rise`; stop frame con `progress` ad arco; estensioni 9 u + 10 u; scena WebGL2 con import dinamico, `PCFShadowMap`, `ResourceScope`, fallback `data-scene-state`.
- #5 Scroll, drive e camera: `ScrollJourney` mappa le ancore reali sugli `u` di `route.stops` con un solo loop RAF (Lenis `autoRaf: false`, `syncTouch: false`, `lerp: 0.09`); `ScrollDriveSource` è uno smorzatore critico esatto (ω 3.6/s) → `DriveFrame`; `cameraRig` è una follow provvisoria con lato smorzato; UI, menu e barra seguono lo scroll reale, il 3D è smorzato; reduced motion senza Lenis e con aggancio istantaneo. CSS `scroll-behavior: smooth` rimosso.
- #6 Camper: `car/createCar.ts` costruisce un camper compatto procedurale (11 mesh statiche fuse per materiale + 4 ruote × 4 mesh = 27 mesh, 9.896 tris, 23 caster; 4,48×1,86×2,30, passo 2,78, ruote r 0,35). Palette bicolore verde bosco `#355645` + crema calda `#f3ead7` con terracotta `#c65f3d` (pop-top, fascia di cintura, tendalino destro, emblema, mozzi) e vetri `#3a5d5c`; nessun giallo né tetto scuro. Dettagli: pop-top su bordo crema, parabrezza e finestrini con cornice forata e vetro arretrato di 13 mm, ruota di scorta posteriore, paraurti in pietra, specchietti, fari tondi e stop. `car/animateCar.ts` legge `DriveFrame` invariato: ruote `−distance/radius`, sterzo anteriori ±0,46 rad (26,4°), rollio ≤6,0° (7.5/s), beccheggio ≤2,9° (7/s), stop in decelerazione, `snap` per reduced motion, nessuna allocazione per frame; solo `body` rolla/beccheggia, le ruote restano sulla radice. `materials.ts`, `cameraRig.ts`, `DriveSource` e `createJourney.ts` non sono stati modificati.
- #6 Polvere: `world/dust.ts` è un `InstancedMesh` fisso da 26 puff (80 tris ciascuno, 1 draw call) emesso solo oltre 2,2 u/s da ruote posteriori (avanti) o anteriori (retromarcia), con vita 0,45–0,8 s accorciata alle alte velocità; vuoto in qualità bassa e reduced motion; il loop RAF prosegue finché restano puff o lo stop si spegne. Assi e carreggiata arrivano da `CAR_SPEC` (logica invariata).

## Gotcha attivi

- `meta robots noindex` resta in `dist/index.html` fino a #13; le tavole SVG progetto sono fallback locali da sostituire con media reali in #13.
- `stylelint` gira solo su `src/**/*.css`; `tsconfig.json` include solo `src/` (`tests/` passa da Vitest, non da `tsc`/ESLint). I moduli importati da `vite.config.ts` usano `.ts` esplicito. `package-lock.json` è versionato: niente `npm audit fix --force` o major non pianificati. Con npm 12 usare `npx vite --host ...`, non `npm run dev -- --host`.
- Three 0.188 usa `PCFShadowMap` (non `PCFSoftShadowMap`). `mergeGeometries` arriva da `three/addons/utils/BufferGeometryUtils` (stessa dipendenza MIT): fondere solo geometrie non indicizzate con gli stessi attributi (`position`, `normal`, `uv`); in `createCar.ts` se ne occupa `bake()`. `chunkSizeWarningLimit` è 650 kB: main ~39,9 kB, scena lazy ~619,6 kB (159,8 kB gzip).
- Non reintrodurre `scroll-behavior: smooth` CSS: lo smooth scroll è solo di Lenis/`navigation.ts`; senza JS i link `#id` restano ancore native.
- `ScrollJourney` parte con progressi uniformi di fallback; `createJourney` li sostituisce con `route.stops.progress` prima del drive. Su mobile l'ancora dell'ultima tappa può superare `maxScroll` e viene clampata sul fondo. Lenis a fine animazione programma 2 rAF one-shot (`scrollend`): non è un secondo loop.
- La camera resta la follow provvisoria (#5), invariata: dopo salti di menu lunghi il lato camera cambia solo quando il drive supera il progresso della tappa, quindi a Contatti il camper può restare dietro il pannello in arrivo. Il camper più alto (2,30) resta interamente in quadro su desktop e mobile senza ritocchi a `CAMERA_FRAMING`. Shot per tappa e lookahead arrivano nel #8; landmark e scatter nel #7. Non rimuovere `[data-scene-fallback]`.
- Camper: `DriveFrame`/`DriveSource` invariati. La radice poggia a `frame.position.y + ROAD.surfaceLift`; la terna locale è X=destra, Y=normale alla pendenza, Z=−forward. Le gomme hanno un vertice del battistrada a 270°: a riposo toccano esattamente il piano stradale (pivot a `y = 0,35 = raggio`). Le mesh non ricevono ombre (`receiveShadow = false`, proiettano soltanto) per evitare acne sui bordi smussati; il bounding box supera `CAR_SPEC` per specchietti/tendalino (2,01), ruota di scorta (4,64) e bordo inferiore dei passaruota (−0,08). Nessun residuo giallo/antracite del tentativo precedente in codice, materiali o documentazione (guardia in `tests/car.test.ts`).
- Polvere e stop: `data-scene-dust` e `data-car-braking` sul host sono aggiornati solo quando cambiano (QA). In qualità bassa `createDust` non alloca nulla; con `snap`/reduced motion il pool si svuota subito. Con `prefers-reduced-motion` disattivato a runtime, il pool riparte solo oltre soglia.
- La `route` del primo stop è ignorata (origine fissa); `turn` positivi girano verso destra (+X) guardando verso −Z.

## Ultima verifica

- Data: 2026-12-24. Node `v22.23.5`, npm `12.2.3`, Git `2.56.1`; `gh` autenticato (`grilloandrea`), `origin` = `https://github.com/grilloandrea/my-portfolio.git`, `main` allineato.
- Esito: `typecheck`, `lint`, `lint:css`, `test:run` (69/69: 13 contenuti + 7 prerender + 10 route + 8 anchors + 9 drive + 6 cameraRig + 10 car + 6 dust) e `build` OK; Prettier pulito su `src`, `tests`, `docs` e file di root (la cache IDE `.vs/`, non tracciata, resta fuori dal repo). Chunk: HTML 62.30 kB (14.13 kB gzip), CSS 34.72 kB (9.67 kB gzip), main JS 39.91 kB (12.33 kB gzip), scena lazy 619.64 kB (159.81 kB gzip).
- Geometria misurata (5 tappe): camper 27 mesh / 9.896 tris (7.208 statici in 11 mesh + 2.688 ruote) / 23 caster (11 draw call statiche + 16 ruote); polvere 26 puff / 2.080 tris potenziali / 1 draw call. High 16.490 tris statici (18.570 con pool piena), 31 draw call di scena (32 con polvere, ~54–55 col shadow pass); medium 14.870 (+2.080); low 13.702 senza polvere. Bounding box statico 2,01×2,40×4,64 (pop-top a 2,316; passaruota fino a −0,08).
- Chrome headless CDP su preview (1440×900 salvo note), log sempre senza errori/warning/eccezioni: rotella avanti 5×140 → 700 px (u 0.046→0.159, polvere max 15, stop in 30/67 campioni) poi riposo `dust 0`, stop off, 0 rAF; indietro 5×−140 → 0 px (u 0.116→0.000, polvere max 17, stop 30/67) e riposo pulito.
- Salti di menu: Esperienze u 0.479 (polvere max 10, stop 39/67), Progetti u 0.775 (polvere max 12, stop 34/58), entrambi assestati con 0 rAF; Profilo + due spinte (400 px): u 0.204→0.315, polvere max 11, stop attivo, poi riposo `dust 0`, stop off e 0 rAF. Camper interamente in quadro (pop-top non tagliato) in hero, Profilo, Esperienze, Progetti e mobile 390×844 @2x (canvas 682×472, ratio 1.749, nessun overflow); a Contatti vale la nota sovrapposizione col pannello della camera provvisoria.
- Reduced motion: nessuna classe `lenis`, click Progetti istantaneo (3377 px, u 0.775, 0 rAF), rotella nativa (u 0.703) senza polvere/stop e 0 rAF. Qualità bassa (core/memoria 2): canvas 1800×1035 su CSS 1440×828 (DPR 1.25), u 0.047→0.243 con stop attivo (34 campioni) ma polvere sempre 0; riposo 0 rAF.
- Stress e resize: 8 sweep di scroll (48 frame ciascuno) + riposo; DOM 6.942 nodi / 105 listener / 5 documenti invariati, heap dopo GC 10.074 → 10.952 KB. Resize 1100×760 → 390×844 @2x → 1440×900: canvas 1100×688 / 682×472 / 1440×828, overflow 0, DOM e listener invariati.
- Prossimo #7: `world/createWorld.ts`, `scatter.ts`, `landmarks.ts`, `ambient.ts` con seed da route; `DriveFrame` invariato.
