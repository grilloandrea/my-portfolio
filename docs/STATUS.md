# Stato

Fase attuale: **#6 Macchinina procedurale e dinamica veicolare completata**.
Prossimo prompt: **#7 Terreno, landmark data-driven e mondo vivo**.
Repo: `https://github.com/grilloandrea/my-portfolio` (pubblico, `main` tracciato). URL produzione: non configurato.

## Roadmap

- [x] #1 Bootstrap, tooling, Git e documentazione
- [x] #2 Modello dati tipizzato e placeholder realistici
- [x] #3 Prerender HTML e design system editoriale responsive
- [x] #4 Fondazioni Three.js, route data-driven e fallback WebGL
- [x] #5 Scroll engine, ancore e sincronizzazione del percorso
- [x] #6 Macchinina procedurale e dinamica veicolare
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
- #6 Auto: `car/createCar.ts` costruisce una coupé procedurale (10 mesh statiche fuse per materiale + 4 ruote × 4 mesh = 26 mesh, 7.720 tris, 22 caster) in terracotta, tetto carta, vetri blu-verde, cerchi crema a 5 razze, paraurti pietra, fari caldi e stop emissivi. `car/animateCar.ts` legge `DriveFrame` invariato: ruote `−distance/radius`, sterzo anteriori ±0,5 rad da `steering`, rollio ≤5,4°, beccheggio ≤2,4° (pendenza nella terna), stop in decelerazione, `snap` per reduced motion, nessuna allocazione per frame.
- #6 Polvere: `world/dust.ts` è un `InstancedMesh` fisso da 26 puff (80 tris ciascuno, 1 draw call) emesso solo oltre 2,2 u/s da ruote posteriori (avanti) o anteriori (retromarcia), con vita 0,45–0,8 s accorciata alle alte velocità; vuoto in qualità bassa e reduced motion; il loop RAF prosegue finché restano puff o lo stop si spegne.

## Gotcha attivi

- `meta robots noindex` resta in `dist/index.html` fino a #13; le tavole SVG progetto sono fallback locali da sostituire con media reali in #13.
- `stylelint` gira solo su `src/**/*.css`; `tsconfig.json` include solo `src/` (`tests/` passa da Vitest, non da `tsc`/ESLint). I moduli importati da `vite.config.ts` usano `.ts` esplicito. `package-lock.json` è versionato: niente `npm audit fix --force` o major non pianificati. Con npm 12 usare `npx vite --host ...`, non `npm run dev -- --host`.
- Three 0.188 usa `PCFShadowMap` (non `PCFSoftShadowMap`). `mergeGeometries` arriva da `three/addons/utils/BufferGeometryUtils` (stessa dipendenza MIT): fondere solo geometrie non indicizzate con gli stessi attributi (`position`, `normal`, `uv`); in `createCar.ts` se ne occupa `bake()`. `chunkSizeWarningLimit` è 650 kB: main ~39,9 kB, scena lazy ~616,3 kB (158,8 kB gzip).
- Non reintrodurre `scroll-behavior: smooth` CSS: lo smooth scroll è solo di Lenis/`navigation.ts`; senza JS i link `#id` restano ancore native.
- `ScrollJourney` parte con progressi uniformi di fallback; `createJourney` li sostituisce con `route.stops.progress` prima del drive. Su mobile l'ancora dell'ultima tappa può superare `maxScroll` e viene clampata sul fondo. Lenis a fine animazione programma 2 rAF one-shot (`scrollend`): non è un secondo loop.
- La camera resta una follow provvisoria (#5): dopo salti di menu lunghi il lato camera cambia solo quando il drive supera il progresso della tappa, quindi per alcuni secondi l'auto può finire sotto il pannello in arrivo. Shot per tappa, lookahead e composizione definitiva arrivano nel #8; landmark e scatter nel #7. Non rimuovere `[data-scene-fallback]`.
- Auto: `DriveFrame`/`DriveSource` non sono cambiati. La radice poggia a `frame.position.y + ROAD.surfaceLift`; la terna locale è X=destra, Y=normale alla pendenza, Z=−forward. Le mesh dell'auto non ricevono ombre (`receiveShadow = false`, proiettano soltanto) per evitare acne sui bordi smussati; il bounding box supera `CAR_SPEC` per specchietti (2,04), scarico (4,18) e bordo inferiore dei passaruota.
- Polvere e stop: `data-scene-dust` e `data-car-braking` sul host sono aggiornati solo quando cambiano (QA). In qualità bassa `createDust` non alloca nulla; con `snap`/reduced motion il pool si svuota subito. Con `prefers-reduced-motion` disattivato a runtime, il pool riparte solo oltre soglia.
- La `route` del primo stop è ignorata (origine fissa); `turn` positivi girano verso destra (+X) guardando verso −Z.

## Ultima verifica

- Data: 2026-12-24. Node `v22.23.5`, npm `12.2.3`, Git `2.56.1`; `gh` autenticato (`grilloandrea`), `origin` = `https://github.com/grilloandrea/my-portfolio.git`, `main` allineato.
- Esito #6: `typecheck`, `lint`, `lint:css`, `format:check`, `test:run` (69/69: 13 contenuti + 7 prerender + 10 route + 8 anchors + 9 drive + 6 cameraRig + 10 car + 6 dust) e `build` OK. Chunk: HTML 62.30 kB (14.13 kB gzip), CSS 34.72 kB (9.67 kB gzip), main JS 39.91 kB (12.32 kB gzip), scena lazy 616.34 kB (158.76 kB gzip).
- Geometria misurata (5 tappe): auto 26 mesh / 7.720 tris / 22 caster (10 draw call statiche + 16 ruote); polvere 26 puff / 2.080 tris potenziali / 1 draw call. High 14.314 tris statici (16.394 con pool piena), 30 draw call di scena (31 con polvere, ~52–53 col shadow pass); medium 12.694 (+2.080); low 11.526 senza polvere.
- Chrome headless CDP su preview (1440×900 salvo note), log sempre senza errori/warning/eccezioni: rotella avanti 5×140 → 700 px (u 0.041→0.159, polvere max 16, stop in 30/67 campioni) poi riposo `dust 0`, stop off, 0 rAF; indietro 5×−140 → 0 px (u 0.114→0.000, polvere max 17, stop 29/67) e riposo pulito.
- Salti di menu: Esperienze u 0.479 (polvere max 10, stop 38/67), Progetti u 0.775 (polvere max 12, stop 34/58), entrambi assestati con 0 rAF; Profilo + due spinte (230 px): u 0.221→0.247, polvere 3→9, stop attivo, poi u 0.268 con `dust 0` e 0 rAF. Auto visibile in hero, Profilo, Progetti e mobile 390×844 @2x (canvas 682×472, ratio 1.749, nessun overflow).
- Reduced motion: nessuna classe `lenis`, click Progetti istantaneo (3377 px, u 0.775, 0 rAF), rotella nativa (u 0.703) senza polvere/stop e 0 rAF. Qualità bassa (core/memoria 2): canvas 1800×1035 su CSS 1440×828 (DPR 1.25), u 0.05→0.243 con stop attivo ma polvere sempre 0; riposo 0 rAF.
- Stress e allocazioni: 3 round di 6 sweep (48 frame ciascuno) + salto a Profilo; heap dopo GC 18.992 KB → 19.512 → 19.555 → 19.595 KB (plateau +40 KB/round), DOM 16.065 nodi / 168 listener / 7 documenti invariati. Resize 1100×760 → 390×844 @2x → 1440×900: heap 19.596 → 19.589 → 19.589 KB, nodi/listener invariati, canvas 1100×688 / 682×472 / 1440×828, overflow 0, 0 rAF e `dust 0` a riposo.
- HMR dev: modificati e ripristinati `animateCar.ts`, `createCar.ts`, `dust.ts` (6 reload): sempre 1 canvas, 1 barra, 1 solo link attivo, 0 rAF da fermo, 0 errori; DOM 16.079 nodi / 173 listener costanti; heap 20.184 KB → ~24,6 MB dopo il primo reload (una tantum) poi piatto (±1 KB). Dopo HMR: resize ok, rotella → u 0.073, polvere 13, stop attivo, riposo u 0.109 con `dust 0` e 0 rAF.
- Prossimo #7: `world/createWorld.ts`, `scatter.ts`, `landmarks.ts`, `ambient.ts` con seed da route; `DriveFrame` invariato.
