# Stato

Fase attuale: **#2 Modello dati tipizzato e placeholder realistici completato**.
Prossimo prompt: **#3 Prerender HTML e design system editoriale responsive**.
URL produzione: non configurato.

## Roadmap

- [x] #1 Bootstrap, tooling, Git e documentazione
- [x] #2 Modello dati tipizzato e placeholder realistici
- [ ] #3 Prerender HTML e design system editoriale responsive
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
- Styling: CSS custom properties + WAAPI, nessun framework CSS o libreria motion aggiuntiva.
- Hosting previsto: GitHub Pages con GitHub Actions; base path gestito da `VITE_BASE`.
- Font self-hosted via Fontsource: Fraunces Variable e Manrope Variable (OFL-1.1).
- Contenuti in `src/content/` con tipi, registry, dati e validazione runtime; `src/config.ts` centralizza base URL e `assetUrl`.
- Placeholder #2: 5 tappe, 4 progetti, 3 esperienze, 3 gruppi di competenze; email, social, sito, CV e link progetti = `null` (nessun URL finto).

## Gotcha attivi

- La pagina di bootstrap ha `meta robots noindex`: va rimossa in #13 quando i contenuti sono reali.
- `stylelint` gira solo su `src/**/*.css`; i file `.mjs` di config sono lintati da ESLint.
- `tsconfig.json` include solo `src/`: `tests/` viene eseguito da Vitest ma non passa da `tsc`/ESLint.
- Il remoto GitHub non è ancora collegato: i push vanno eseguiti solo dopo `origin` + auth.
- `package-lock.json` è versionato; non eseguire `npm audit fix --force` o upgrade major non pianificati.
- Con npm 12 `npm run dev -- --host ...` viene letto come flag npm: per opzioni Vite usare `npx vite --host ...`.

## Ultima verifica

- Data: 2026-12-24. Node `v22.23.5`, npm `12.2.3`, Git `2.56.1`; `gh` autenticato (`grilloandrea`), remoto non ancora creato.
- Esito #2: typecheck, lint, lint:css, format:check, test:run (15/15: 2 bootstrap + 13 contenuti) e build OK.
- Test negativi: bocciati slug/ID duplicati, hero/contact fuori posto, URL/email/CV non validi, categorie/landmark/accenti/layout/route invalidi, media non conformi e testi vuoti.
- Prossimo #3: `renderStatic` + plugin `transformIndexHtml` e stili editoriali responsive; ancora nessun Three.js.
