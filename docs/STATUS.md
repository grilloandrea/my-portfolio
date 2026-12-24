# Stato

Fase attuale: **#4 Fondazioni Three.js, route data-driven e fallback WebGL completato**.
Prossimo prompt: **#5 Scroll engine, ancore e sincronizzazione del percorso**.
Repo: `https://github.com/grilloandrea/my-portfolio` (pubblico, `main` tracciato). URL produzione: non configurato.

## Roadmap

- [x] #1 Bootstrap, tooling, Git e documentazione
- [x] #2 Modello dati tipizzato e placeholder realistici
- [x] #3 Prerender HTML e design system editoriale responsive
- [x] #4 Fondazioni Three.js, route data-driven e fallback WebGL
- [ ] #5 Scroll engine, ancore e sincronizzazione del percorso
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

- Stack: Vite 8 + TypeScript 6 + Three vanilla + Lenis; UI statica prerenderizzata via plugin Vite. TypeScript fissato a `6.0.3` (peer `typescript-eslint`).
- Styling: CSS custom properties + WAAPI, nessun framework CSS o libreria motion aggiuntiva; BEM e breakpoint 68rem/40rem. Hosting previsto: GitHub Pages con GitHub Actions e base `VITE_BASE`.
- Font self-hosted via Fontsource: Fraunces Variable e Manrope Variable (OFL-1.1).
- Contenuti in `src/content/` con tipi, registry, validazione runtime; placeholder #2: 5 tappe, 4 progetti, 3 esperienze; link, email, social, sito e CV = `null`.
- #3 Prerender: plugin `transformIndexHtml` (`order: 'pre'`) → `injectPortfolioHtml` → `renderHeadTags` + `renderStatic`; HTML completo (~62 kB, ~14 kB gzip) senza JS. Sotto 68rem header 5.25rem e scena fissa in alto `clamp(18rem, 42svh, 24rem)`; da 68rem scena fissa e pannelli alternati 41rem/47rem; tavole SVG locali per i progetti.
- #4 Route: `buildRoute(stops)` puro → Catmull-Rom centripeta; hint `length` (default 20), `turn` in radianti (default 0, positivo = destra/+X), `rise` (default 0); stop frame con progresso ad arco (0..1); estensioni 9 u in ingresso e 10 u in uscita; `sampleAt`/`sampleAtDistance`; nessuna coordinata hardcoded.
- #4 Scena: import dinamico di Three dopo il primo paint (chunk separato ~560 kB min / 141 kB gzip); WebGL2, ACES, sRGB, `PCFShadowMap`; sole caldo 2.3 + hemisphere 0.92; strada a 3 mesh, terreno low-poly; qualità iniziale high/medium/low da device, viewport e Save-Data. Camera statica sulla tappa hero con soggetto nella safe area opposta al pannello; nessun loop RAF.
- #4 Robustezza: `ResourceScope` LIFO + `dispose()` idempotente + `import.meta.hot.dispose`; `data-scene-state` (`loading`/`ready`/`fallback`); `webglcontextlost` → Tavola 01, `webglcontextrestored` → nuovo render; WebGL assente o import fallito → fallback senza eccezioni.

## Gotcha attivi

- `meta robots noindex` resta in `dist/index.html` fino a #13.
- `stylelint` gira solo su `src/**/*.css`; `tsconfig.json` include solo `src/` (`tests/` passa da Vitest, non da `tsc`/ESLint).
- I moduli importati da `vite.config.ts` usano import relativi con `.ts` esplicito (config loader nativo di Vite).
- `package-lock.json` è versionato; non eseguire `npm audit fix --force` o upgrade major non pianificati.
- Con npm 12 `npm run dev -- --host ...` viene letto come flag npm: usare `npx vite --host ...`.
- Three 0.188 ha rimosso `PCFSoftShadowMap`: usare `PCFShadowMap` per evitare warning in console.
- `vite.config.ts` alza `chunkSizeWarningLimit` a 650 kB: lo chunk lazy della scena (Three) è ~560 kB min, il main resta ~2.9 kB.
- La scena è statica sulla tappa hero: mancano scroll (#5), auto (#6), landmark (#7), shot per tappa (#8). Non rimuovere `[data-scene-fallback]`.
- La `route` del primo stop è ignorata (origine fissa); gli hint `turn` positivi girano verso destra (+X) guardando verso −Z.
- Le tavole SVG progetto sono fallback editoriali locali, non screenshot: sostituirle con media reali in #13.

## Ultima verifica

- Data: 2026-12-24. Node `v22.23.5`, npm `12.2.3`, Git `2.56.1`; `gh` autenticato (`grilloandrea`), remoto `origin` collegato e `main` pushato (`f44a69e`).
- Esito #4: typecheck, lint, lint:css, format:check, test:run (30/30: 13 contenuti + 7 prerender + 10 route) e build OK. Chunk: HTML 62.30 kB (14.13 kB gzip), CSS 33.89 kB (9.46 kB gzip), main JS 2.92 kB (1.39 kB gzip), scena lazy 559.90 kB (141.14 kB gzip).
- Chrome headless via CDP su preview, viewport 1440×900, 1280×720, 768×1024, 390×844, 360×800: scena `ready`, canvas opacità 1, Tavola 01 opacità 0, nessun overflow, 0 errori/warning/eccezioni.
- DPR: 1440×900 @2x → buffer 2520×1449 (cap 1.75); 390×844 @3x → buffer 585×405 (cap 1.5). Resize 1440×900 → 1100×760 → 390×844 → 1280×720 senza reload: canvas e stato aggiornati.
- Resilienza: `loseContext()` → `fallback` con Tavola 01; `restoreContext()` → `ready`; WebGL bloccato → `fallback`, 5 sezioni, 4 card, 10 link, testo selezionabile, click “Esplora i progetti” → `#projects` in cima; chunk scena bloccato → `fallback` con 1 warning e contenuti intatti.
- Dev server + HMR: modifica a `materials.ts` → reload, scena di nuovo `ready`, nessun errore. Budget high: 6.594 triangoli (terreno 4.900 + strada 1.694), 4 draw call, 1 shadow map 2048; route 89.15 u, 273 campioni.
- Prossimo #5: `ScrollJourney`/`anchors`, `ScrollDriveSource`, loop RAF condiviso e pausa `document.hidden`; camera ancora statica fino al #8.
