# Direzione artistica — Atlante di fine estate

Diorama low-poly caldo e tattile, tra plastico da studio fotografico e atlante illustrato italiano.
Deve risultare solare, editoriale e riconoscibile; la macchinina è il filo conduttore, non un giocattolo generico.

## Palette (token in `src/styles/tokens.css`)

| Token                     | Hex       | Uso                                |
| ------------------------- | --------- | ---------------------------------- |
| `--color-paper`           | `#f4efe5` | Sfondo UI                          |
| `--color-paper-light`     | `#fff9ef` | Modali e superfici                 |
| `--color-ink`             | `#20302a` | Testo principale, ombre            |
| `--color-ink-muted`       | `#59665f` | Testo secondario (verificare WCAG) |
| `--color-sage`            | `#71836a` | Vegetazione, dettagli              |
| `--color-forest`          | `#2f4a3d` | Alberi, titoli secondari           |
| `--color-terracotta`      | `#c65f3d` | Auto, accenti decorativi           |
| `--color-terracotta-dark` | `#9b432d` | Testo/pulsanti con contrasto       |
| `--color-ochre`           | `#d9a441` | Segnali, numerazione, selezione    |
| `--color-sky`             | `#bfd4cf` | Atmosfera, luce ambiente           |
| `--color-stone`           | `#d7c7af` | Strada, rocce, architetture        |

Terracotta chiaro mai su testo piccolo; link e focus non dipendono dal solo colore. Niente tema dark.

## Tipografia

- **Fraunces Variable** (OFL-1.1): titoli, numeri editoriali, citazioni; peso 450–600, optical sizing, leggero `SOFT`.
- **Manrope Variable** (OFL-1.1): body, nav, label, pulsanti; peso 400–750.
- Titoli fluidi con `clamp()`, body `60–68ch`, interlinea ~1.6, una sola `h1`, gerarchia chiara.
- Label maiuscole piccole con moderazione; font self-hosted via Fontsource, `font-display: swap`.

## UI editoriale

- Carta e inchiostro, pannelli solidi, linee sottili, ombre morbide e contenute; niente vetro o glow.
- Desktop: canvas fixed a viewport, contenuti alternati con safe area; testo e scena non si coprono.
- Mobile: finestra scena ~40–44svh in alto, contenuti sotto su superficie carta; nessun testo sopra dettagli critici.
- Card progetto: anteprima, titolo, categoria/anno, sommario, stack; hover/pressed tattili, non “floating glass”.
- Dialogo progetto: `<dialog>` nativo, desktop due colonne, mobile bottom sheet; focus visibile e ritorno al trigger.
- Icone SVG locali semplici e coerenti; niente emoji come iconografia.

## Scena 3D

- Luce direzionale calda + hemisphere cielo/carta, ACES, output sRGB, nebbia chiara discreta; ombre morbide.
- Materiali opachi/satinati, roughness calibrata; nessun bloom, SSAO o post-processing.
- Tappe: 1) arco/ingresso e cipressi; 2) studio/officina; 3) deposito con targhe temporali; 4) padiglione/serra progetti; 5) belvedere e cassetta postale.
- Terreno con rumore deterministico leggero, appiattito vicino alla strada; scatter seeded (alberi, rocce, erba) con `InstancedMesh`.
- Nuvole e movimento ambientale lento e minimo; nessun testo principale in texture 3D.

## Macchinina

- Piccola coupé/utilitaria senza marchio: carrozzeria terracotta smussata e sagomata, tetto carta, vetri blu-verde scuro, gomme opache, cerchi chiari, paraurti pietra.
- Fari caldi appena luminosi; luci posteriori legate a decelerazione/frenata; niente fari abbaglianti.
- 4 ruote separate: rotazione = distanza/raggio; anteriori sterzanti; rollio da curvatura, beccheggio da pendenza/accelerazione, sospensione minima smorzata.
- Polvere: pool limitato, solo oltre soglia di velocità, assente in qualità bassa e reduced motion.

## Camera e movimento

- FOV stabile 35–42°; durante il moto vista posteriore/laterale rialzata con lookahead.
- Shot di tappa derivati da `layout`: macchina/landmark nella metà opposta al testo; mobile con vista più alta.
- Smorzamento indipendente dal frame rate; niente shake, zoom o FOV animato.
- UI: hover −1/2px + ombra lieve; reveal opacità + ≤24px, una volta, stagger breve; easing `cubic-bezier(.22,1,.36,1)`, 320–450ms.
- `prefers-reduced-motion`: niente smooth scroll, inerzia, reveal, polvere, ambient; shot statici per tappa.

## Checklist anti-AI slop

Vietati: nero cosmico, gradienti viola/blu, neon, glow; glassmorphism e backdrop blur ovunque; card tutte uguali; pill button a pioggia; titoli enormi vuoti; particelle casuali; geometrie grezze senza luce; animazioni infinite; iframe nel canvas; copie letterali di Bruno Simon.

## QA visivo

Viewport: 1440×900, 1366×768, 1280×720, 768×1024, 390×844, 360×800. Verifica: gerarchia, contrasto, overflow, testo selezionabile, auto/landmark visibili, nessuna sovrapposizione testo-scena, console pulita.
