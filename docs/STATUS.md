# Stato

Fase attuale: **#3 Prerender HTML e design system editoriale responsive completato**.
Prossimo prompt: **#4 Fondazioni Three.js, route data-driven e fallback WebGL**.
URL produzione: non configurato.

## Roadmap

- [x] #1 Bootstrap, tooling, Git e documentazione
- [x] #2 Modello dati tipizzato e placeholder realistici
- [x] #3 Prerender HTML e design system editoriale responsive
- [ ] #4 Fondazioni Three.js, route data-driven e fallback WebGL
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

- Stack: Vite 8 + TypeScript 6 + Three vanilla + Lenis; UI statica prerenderizzata via plugin Vite.
- TypeScript fissato a `6.0.3`: `typescript-eslint@8.77` dichiara peer `<6.1.0`.
- Styling: CSS custom properties + WAAPI, nessun framework CSS o libreria motion aggiuntiva; BEM e breakpoint 68rem/40rem.
- Hosting previsto: GitHub Pages con GitHub Actions; base path gestito da `VITE_BASE`.
- Font self-hosted via Fontsource: Fraunces Variable e Manrope Variable (OFL-1.1).
- Contenuti in `src/content/` con tipi, registry, dati e validazione runtime; `src/config.ts` centralizza base URL e `assetUrl`.
- Placeholder #2: 5 tappe, 4 progetti, 3 esperienze, 3 gruppi di competenze; email, social, sito, CV e link progetti = `null` (nessun URL finto).
- #3 Prerender: plugin `transformIndexHtml` (`order: 'pre'`) in `vite.config.ts` → `injectPortfolioHtml` → `renderHeadTags` + `renderStatic`; `dist/index.html` è completo (~62 kB, ~14 kB gzip) senza dipendere dal JS.
- #3 UI: sotto 68rem header 5.25rem, scena fissa in alto `clamp(18rem, 42svh, 24rem)` con bordo carta e foglio sottostante; da 68rem scena fissa a viewport e pannelli alternati 41rem/47rem. Tavole SVG locali per progetto e fallback scena “Tavola 01”; canvas host presente ma opaco 0, nessun import Three.
- #3 Qualità: escaping in `html.ts`, skip link, focus 3px, smooth scroll solo senza `prefers-reduced-motion`, nessun modale o animazione avanzata. Estensioni `.ts` esplicite nei moduli raggiunti da `vite.config.ts`.
- #3 Test: 20/20 (13 contenuti + 7 `renderStatic`). Stylelint esteso per BEM; `no-descending-specificity` disattivata.

## Gotcha attivi

- `meta robots noindex` resta in `dist/index.html` fino a #13.
- `stylelint` gira solo su `src/**/*.css`; configurazione in `stylelint.config.mjs` (BEM ammesso).
- `tsconfig.json` include solo `src/`: `tests/` è eseguito da Vitest ma non passa da `tsc`/ESLint.
- I moduli importati da `vite.config.ts` (`src/content`, `src/ui`) devono usare import relativi con `.ts` esplicito per evitare warning del config loader nativo di Vite.
- Il remoto GitHub non è ancora collegato: i push vanno eseguiti solo dopo `origin` + auth.
- `package-lock.json` è versionato; non eseguire `npm audit fix --force` o upgrade major non pianificati.
- Con npm 12 `npm run dev -- --host ...` viene letto come flag npm: per opzioni Vite usare `npx vite --host ...`.
- Il canvas scena è ancora vuoto (opacità 0): non rimuovere il fallback SVG finché #4 non monta Three.
- Le tavole SVG progetto sono fallback editoriali locali, non screenshot: sostituirle con media reali in #13.

## Ultima verifica

- Data: 2026-12-24. Node `v22.23.5`, npm `12.2.3`, Git `2.56.1`; `gh` autenticato (`grilloandrea`), remoto non ancora creato.
- Esito #3: typecheck, lint, lint:css, format:check, test:run (20/20) e build OK; `Select-String -Path dist/index.html -Pattern "Andrea Rossi"` trova title, description e contenuti prerenderizzati; 5 sezioni, 1 `h1`, 4 `h2` presenti senza JS.
- Dev: `npx vite --port 5174` risponde 200 con hero, card progetto e title prerenderizzati; console browser senza errori.
- Viewport (Chrome headless via CDP): 1440×900, 1280×720, 768×1024, 390×844, 360×800. Nessun overflow orizzontale (`scrollWidth == clientWidth`), font Fraunces/Manrope caricati, testo selezionabile, 0 elementi con `backdrop-filter`, canvas opacità 0, console pulita.
- Focus: skip link visibile a 12px dal top con outline 3px terracotta; brand con outline 3px contenuto; hero interamente sopra la piega a 1280×720 (pannello 89–695px).
- Prossimo #4: import dinamico Three nello `scene-host`, `route.ts` data-driven, fallback WebGL/reduced-motion.
