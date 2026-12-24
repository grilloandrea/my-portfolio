# Portfolio — entrypoint agente

Stack: Vite 8, TypeScript 6 strict, Three.js vanilla, Lenis, CSS/WAAPI. UI in italiano.
Direzione: **Atlante di fine estate** — diorama low-poly caldo, editoriale, mai AI slop.

## Leggi solo ciò che serve

- Sempre: `AGENTS.md` + `docs/STATUS.md`.
- Dati e contenuti: `docs/CONTENT.md`.
- Scena, scroll, build, test: `docs/ARCHITECTURE.md`.
- UI, motion, materiali, camera: `docs/ART_DIRECTION.md`.
- Licenze e dipendenze: `THIRD_PARTY_NOTICES.md`.
- Non scansionare `node_modules`, `dist`, `coverage`, `artifacts`, report o l'intero repo.
- Ogni prompt elenca i file esatti: leggi quelli e i soli file di codice coinvolti.

## Comandi

```powershell
npm run dev          # sviluppo
npm run build        # typecheck + build produzione
npm run preview      # anteprima build
npm run typecheck    # app + config Node
npm run lint         # ESLint flat
npm run lint:css     # Stylelint
npm run format:check # Prettier
npm run test:run     # Vitest
```

## Invarianti

- Flusso dati: `content -> renderStatic -> index.html`; `stops -> route -> DriveSource -> car/camera`.
- Niente coordinate di tappa hardcoded fuori da `route.ts`; nuovi `kind`/landmark passano da registry.
- Canvas decorativo: HTML, testi, link e navigazione funzionano senza WebGL.
- Niente iframe, motori fisici, asset commerciali, link finti o placeholder spacciati per reali.
- Touch scroll nativo; `prefers-reduced-motion` rispettato; cleanup di RAF, observer, listener e GPU.
- `main` sempre buildabile. Un prompt = un blocco logico = un commit Conventional Commits.
- Nuova dipendenza solo se gratuita/open source, con licenza verificata e notices aggiornate.

## Documentazione e limiti

| File                     | Righe max | Ruolo                                |
| ------------------------ | --------: | ------------------------------------ |
| `AGENTS.md`              |        80 | Entrypoint, regole, indice           |
| `docs/ARCHITECTURE.md`   |       140 | Flussi, mappa file, contratti, test  |
| `docs/ART_DIRECTION.md`  |       110 | Palette, tipo, scena, camera, motion |
| `docs/CONTENT.md`        |       110 | Dati, media, CV, sostituzione testi  |
| `docs/STATUS.md`         |        90 | Fase, roadmap, decisioni, gotcha     |
| `README.md`              |       100 | Avvio, comandi, deploy per umani     |
| `THIRD_PARTY_NOTICES.md` |       100 | Dipendenze dirette e licenze         |

Aggiorna solo i documenti pertinenti, in modo sintetico. La storia sta nei commit, non in `STATUS.md`.

## Chiusura di ogni prompt

1. Esegui le verifiche richieste e correggi prima di dichiarare completato.
2. Aggiorna i `.md` pertinenti senza superare i limiti.
3. `git status --short` e `git diff --stat`, staging selettivo senza file generati.
4. Commit Conventional Commits; `git push` se `origin` è configurato e autenticato.
5. Se manca il remote, fermati dopo il commit e mostra i comandi esatti di collegamento/push.
