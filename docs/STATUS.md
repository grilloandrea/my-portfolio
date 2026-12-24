# Stato

Fase attuale: **#5 Scroll engine, ancore e sincronizzazione del percorso completato**.
Prossimo prompt: **#6 Macchinina procedurale e dinamica veicolare**.
Repo: `https://github.com/grilloandrea/my-portfolio` (pubblico, `main` tracciato). URL produzione: non configurato.

## Roadmap

- [x] #1 Bootstrap, tooling, Git e documentazione
- [x] #2 Modello dati tipizzato e placeholder realistici
- [x] #3 Prerender HTML e design system editoriale responsive
- [x] #4 Fondazioni Three.js, route data-driven e fallback WebGL
- [x] #5 Scroll engine, ancore e sincronizzazione del percorso
- [ ] #6 Macchinina procedurale e dinamica veicolare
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
- #5 Scroll: `ScrollJourney` misura le ancore reali (`top − scrollMarginTop`), le mappa sugli `u` di `route.stops` con interpolazione lineare a tratti, clampa a `[0, maxScroll]` e ricalcola su resize, `ResizeObserver`, font e load. Snapshot `{ scrollY, maxScroll, progress, targetU, activeId, activeIndex }` dallo scroll reale.
- #5 Loop e Lenis: un solo loop RAF in `ScrollJourney` (`autoRaf: false`, `syncTouch: false`, `smoothKeyboard: false`, `lerp: 0.09`), pausa con `document.hidden`; in reduced motion Lenis non esiste e tutto è istantaneo. UI (menu, focus, barra header) segue lo scroll reale; solo il 3D è smorzato.
- #5 Drive e camera: `ScrollDriveSource` con smorzatore critico esatto (ω 3.6/s, nessun overshoot, indipendente dal frame rate, aggancio immediato all'avvio) → `DriveFrame` con `speed` firmata, `acceleration`, `steering`; `cameraRig` follow provvisoria con lato camera smorzato tra layout alterni (hero identica al #4).
- #5 Navigazione: click delegato su tutti i link `#id` → `scrollToAnchor`, `history.pushState`, focus su main/sezione; `aria-current="location"` sul link attivo; barra `.scroll-progress` iniettata nell'header. CSS `scroll-behavior: smooth` rimosso.

## Gotcha attivi

- `meta robots noindex` resta in `dist/index.html` fino a #13; le tavole SVG progetto sono fallback locali da sostituire con media reali in #13.
- `stylelint` gira solo su `src/**/*.css`; `tsconfig.json` include solo `src/` (`tests/` passa da Vitest, non da `tsc`/ESLint).
- I moduli importati da `vite.config.ts` usano import relativi con `.ts` esplicito. `package-lock.json` è versionato: niente `npm audit fix --force` o major non pianificati. Con npm 12 usare `npx vite --host ...`, non `npm run dev -- --host`.
- Three 0.188 ha rimosso `PCFSoftShadowMap`: usare `PCFShadowMap`. `chunkSizeWarningLimit` è 650 kB: il main ora pesa ~40 kB (Lenis + scroll engine), la scena lazy ~563 kB (Three).
- Non reintrodurre `scroll-behavior: smooth` CSS: rendeva animati refresh e scroll restoration e si sovrapponeva a Lenis. Lo smooth scroll è solo di Lenis/`navigation.ts`; senza JS i link `#id` restano ancore native.
- `ScrollJourney` parte con progressi uniformi di fallback; `createJourney` li sostituisce con `route.stops.progress` prima di creare il drive. La UI non legge `targetU`, quindi il fallback non è visibile.
- Su mobile l'ancora dell'ultima tappa può superare `maxScroll`: viene clampata sul fondo (Contatti attivo a fine pagina). Non hardcodare offset: tutto deriva da `scroll-margin-top` misurato.
- Lenis a fine animazione programma 2 rAF one-shot (`scrollend`): non sono un secondo loop. Il loop RAF è solo in `ScrollJourney` (0 rAF pendenti da fermo; stack verificati durante il wheel).
- La camera è follow provvisoria (#5): mancano auto (#6), landmark/scatter (#7), shot per tappa e lookahead (#8). Non rimuovere `[data-scene-fallback]`.
- La `route` del primo stop è ignorata (origine fissa); `turn` positivi girano verso destra (+X) guardando verso −Z.

## Ultima verifica

- Data: 2026-12-24. Node `v22.23.5`, npm `12.2.3`, Git `2.56.1`; `gh` autenticato (`grilloandrea`), `origin` = `https://github.com/grilloandrea/my-portfolio.git`, `main` allineato.
- Esito #5: typecheck, lint, lint:css, format:check, test:run (53/53: 13 contenuti + 7 prerender + 10 route + 8 anchors + 9 drive + 6 cameraRig) e build OK. Chunk: HTML 62.30 kB (14.14 kB gzip), CSS 34.72 kB (9.67 kB gzip), main JS 39.91 kB (12.33 kB gzip), scena lazy 563.17 kB (141.88 kB gzip).
- Chrome headless CDP su preview (1440×900 salvo mobile): scroll lento 5×110 → 550 px (u 0.125), veloce 3×900 → esperienze (u 0.750), reverse −1200 → 2050 px (u 0.510), sempre finiti e con menu/barra sincroni; salto da menu → Progetti animato (hash `#projects`, focus su `projects`, `aria-current`, u 0.775); back ripristina esperienze (2050 px, u 0.510).
- Refresh a metà pagina: con hash (`#experience`, 1898 px) e con scroll restoration (900 px) il primo snapshot dopo `ready` è già 0.479/0.204 con sezione attiva corretta e 0 rAF pendenti; nessuna animazione da 0.
- Resize 1440×900 → 1100×760 → 390×844 → 1440×900: ancore ricalcolate, fondo pagina → contatti con u 1.000; mobile 390×844 @2x: touch nativo (`window.lenis.touch` assente), 12 swipe fino a 5684 px (contatti, u 1.000), nessun overflow.
- Reduced motion: nessuna classe `lenis`, click → Progetti istantaneo (3377 px, u 0.775), rotella nativa, 0 rAF pendenti. Pausa tab nascosto: scrollY fermo a 57 px e 0 rAF pendenti, poi riprende fino a contatti (4702 px, u 1.000). Fallback WebGL: stato `fallback`, navigazione/barra/menu attivi (about a 900 px, u 0.189).
- RAF: da fermo 0 pendenti; durante wheel solo stack `ScrollJourney.schedule` (max 1 pendente); a fine animazione Lenis somma 2 one-shot (max 3). Dev server + HMR su `ScrollJourney.ts`: reload, scena `ready`, 1 sola barra, 0 errori/warning/eccezioni in tutti i test.
- Prossimo #6: `car/createCar.ts` + `car/animateCar.ts` alimentati da `DriveFrame` (`progress`, `speed`, `acceleration`, `steering`); niente fisica né guida libera.
