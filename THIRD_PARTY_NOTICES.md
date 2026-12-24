# Third-party notices

Dipendenze dirette installate e bloccate in `package-lock.json` (aggiornato il 2026-12-24).
Tutte sono gratuite e open source; nessun plugin o asset a pagamento. Le licenze dei pacchetti
transitivi sono nei rispettivi `package.json` dentro `node_modules`.

## Runtime

| Pacchetto                       | Versione | Licenza | Uso                                   |
| ------------------------------- | -------: | ------- | ------------------------------------- |
| `three`                         |  0.188.0 | MIT     | Rendering 3D, geometrie, materiali    |
| `lenis`                         |   1.3.32 | MIT     | Smooth wheel scroll desktop           |
| `@fontsource-variable/fraunces` |    5.3.2 | OFL-1.1 | Font variabile Fraunces (self-hosted) |
| `@fontsource-variable/manrope`  |    5.3.2 | OFL-1.1 | Font variabile Manrope (self-hosted)  |

Fraunces e Manrope sono distribuiti sotto SIL Open Font License 1.1; i pacchetti Fontsource
includono il testo della licenza. I font vengono serviti localmente dalla build.

## Sviluppo

| Pacchetto                   | Versione | Licenza    | Uso                                        |
| --------------------------- | -------: | ---------- | ------------------------------------------ |
| `vite`                      |    8.4.6 | MIT        | Dev server e build                         |
| `typescript`                |    6.0.3 | Apache-2.0 | Typecheck strict                           |
| `vitest`                    |    5.1.2 | MIT        | Test unitari                               |
| `eslint`                    |  10.17.0 | MIT        | Lint JavaScript/TypeScript                 |
| `@eslint/js`                |   10.0.1 | MIT        | Configurazione consigliata ESLint          |
| `typescript-eslint`         |   8.77.0 | MIT        | Parser e regole TypeScript                 |
| `eslint-config-prettier`    |   10.2.0 | MIT        | Disattiva regole in conflitto con Prettier |
| `globals`                   |  17.15.1 | MIT        | Globali browser/Node per ESLint            |
| `prettier`                  |   3.10.3 | MIT        | Formattazione                              |
| `stylelint`                 |   18.3.0 | MIT        | Lint CSS                                   |
| `stylelint-config-standard` |   41.0.0 | MIT        | Regole CSS standard                        |
| `@types/three`              |  0.188.0 | MIT        | Tipi per Three.js                          |
| `@types/node`               |  26.6.12 | MIT        | Tipi per config Node                       |

## Note

- Le licenze saranno riviste a ogni nuova dipendenza; i testi completi saranno copiati in
  `dist/licenses` dallo script di release (Prompt #13).
- Questo file elenca le dipendenze dirette; non sostituisce le licenze dei pacchetti transitivi.
