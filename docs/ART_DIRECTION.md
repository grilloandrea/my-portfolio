# Direzione artistica — Atlante di fine estate

Diorama low-poly caldo e tattile, tra plastico da studio fotografico e atlante illustrato italiano.
Deve risultare solare, editoriale e riconoscibile; la macchinina è il filo conduttore, non un giocattolo generico.

## Palette (token in `src/styles/tokens.css`)

| Token                     | Hex       | Uso                               |
| ------------------------- | --------- | --------------------------------- |
| `--color-paper`           | `#f4efe5` | Sfondo UI e pannelli              |
| `--color-paper-light`     | `#fff9ef` | Card, passaporto, contatti        |
| `--color-ink`             | `#20302a` | Testo principale, header, bottoni |
| `--color-ink-muted`       | `#59665f` | Testo secondario (5.25 su carta)  |
| `--color-sage`            | `#71836a` | Vegetazione, dettagli             |
| `--color-forest`          | `#2f4a3d` | Tappa contatti, accenti forti     |
| `--color-terracotta`      | `#c65f3d` | Auto, accenti decorativi          |
| `--color-terracotta-dark` | `#9b432d` | Testo/link e focus su carta       |
| `--color-ochre`           | `#d9a441` | Segnali, numerazione, selezione   |
| `--color-sky`             | `#bfd4cf` | Atmosfera, luce ambiente          |
| `--color-stone`           | `#d7c7af` | Strada, rocce, architetture       |

- **Inchiostri derivati** (contrasto verificato su carta): `--color-ochre-ink #76530f`, `--color-sky-ink #2f5a55`, `--color-stone-ink #6a5536`.
- **Superfici tenui**: `--color-paper-deep #e9e0cf`, `--color-terracotta-soft #f2ddd3`, `--color-ochre-soft #f1e2bf`, `--color-sage-soft #dfe6d7`, `--color-sky-soft #dfe8e1`.
- **Solo tappa contatti**: fondo `--color-forest`, testo `--color-on-dark #fff9ef`, secondario `--color-on-dark-muted #d3ddd3`, etichetta `--color-ochre-on-dark #f0d08a` (6.50 su forest).
- **Linee e stati**: `--color-line` (14%), `--color-line-soft` (8%), `--color-line-strong` (28%) da ink; `--color-focus #9b432d` (5.67 su carta), `--color-selection #e7c77d`.
- Terracotta chiaro mai su testo piccolo; link e focus non dipendono dal solo colore. Niente tema dark.

## Tipografia

- **Fraunces Variable** (OFL-1.1): titoli, numeri editoriali, citazioni; pesi 500–600, `SOFT 45`, `WONK 0`.
- **Manrope Variable** (OFL-1.1): body, nav, label, pulsanti; pesi 450–750.
- Scala fluida: `--title-hero clamp(2.55rem, 4.5vw, 4.2rem)`, `--title-section clamp(2.1rem, 3.8vw, 3.35rem)`, `--text-lg clamp(1.04rem, 1.2vw, 1.16rem)`, `--measure 64ch`.
- h1 `line-height 1`, tracking `-0.035em`; h2 `1.04`, tracking `-0.028em`; prosa `1.72`, intro `1.64`, body 60–68ch.
- Label maiuscole 0.63–0.75rem, tracking 0.09–0.13em, con parsimonia. Drop cap Fraunces solo sul primo paragrafo di “Chi sono”.
- Font self-hosted via Fontsource, `font-display: swap`; una sola `h1`, gerarchia h1 → h2 → h3 → h4.

## UI editoriale (implementata in #3, crossfade scena in #4)

- Carta e inchiostro, pannelli solidi, linee sottili, ombre morbide; niente vetro, blur o glow. Testo sempre selezionabile.
- **Desktop ≥68rem:** scena fissa a viewport sotto header solido da 4.5rem; pannelli carta alternati `data-layout="left|right"`, larghezza 41rem (47rem per Progetti), bordo, raggio 1.65rem, barra accento in alto. Safe area opposta libera per la scena.
- **Mobile/tablet <68rem:** header compatto 5.25rem (brand + nav a 5 voci), finestra scena fissa in alto `clamp(18rem, 42svh, 24rem)` con bordo carta ricurvo; il contenuto scorre sotto su foglio carta. Contatti come scheda bosco arrotondata.
- **Card progetto:** anteprima 16:10, poi meta categoria/anno, titolo, sommario, stack; orizzontali da 40rem, verticali sotto. Senza media reali usano tavole SVG editoriali per categoria (`assets.ts`), non screenshot finti.
- **Dettagli tattili:** passaporto hero con sigillo “AR”, indice competenze a righe, timeline con rail e diamond, cartolina contatti con bordo airmail e timbro. Hover −2px e ombra lieve, transizioni 180–320ms.
- Focus visibile 3px `--color-focus` con offset 3px; skip link “Vai al contenuto” sempre primo nel DOM; hover mai unico segnale.
- **Tappa attiva e avanzamento (#5):** il link corrente del menu ha `aria-current="location"` (testo ink, fondo `--color-paper-deep`, sottolineatura interna 2px terracotta: non solo colore). Una barra terracotta da 2px sul bordo inferiore dell'header (`scaleX`, senza transizioni, `aria-hidden`) segue l'avanzamento del documento sullo scroll reale.
- Icone SVG locali lineari, nessuna emoji. Niente modali o animazioni avanzate prima di #9–#10.

## Scena 3D

- **Stato #5:** scena WebGL2 con 4 draw call: strada in tre mesh (superficie crema `#efe1c9`, spalle in terra `#b9a382`, tratteggio `#927f63`), terreno low-poly a facce piatte, camera follow provvisoria lungo il percorso. La Tavola 01 resta il fallback (anche con WebGL bloccato o contesto perso) e sfuma in 420ms al primo frame riuscito; nessun landmark, scatter o auto ancora.
- **Cielo e luce:** sfondo e nebbia `#dfe8e1` (`--color-sky-soft`), sole direzionale caldo `#ffe2ba` intensità 2.3 da sinistra-retro, hemisphere cielo `#d9e7e2` / terra `#cbb28c` intensità 0.92; ACES Filmic esposizione 1.0, output sRGB; ombre PCF (mappa 2048 high / 1024 medium, assenti in low), shadow camera orto derivata dal bounds.
- **Materiali:** `MeshStandardMaterial` opachi/satinati (roughness 0.82–1.0, metalness 0), nessun bloom, SSAO o post-processing. Terreno con colori per vertice (prato `#a9bc90`, salvia `#7d997a`, profondo `#63826c`, paglia `#d8c08a`, sabbia `#d2bb95` vicino alla strada) e `flatShading`; strada liscia con spalle e segnaletica piatte.
- **Camera (#4–#5):** FOV 38 fisso, near 0.1, far 420. Dal #5 follow provvisoria e riutilizzabile (`cameraRig.ts`): vista posteriore/laterale rialzata sul punto a `DriveFrame.progress`, stessi parametri del #4 sulla tappa hero, soggetto nella metà opposta al pannello su desktop (≥68rem) e vista più alta e centrata su mobile; tra tappe con pannelli alterni il lato camera scivola con smorzamento 5.5/s (snap in reduced motion). Shot per tappa, lookahead e composizione definitiva: #8.
- **Previsto (#6–#7):** tappe 1) arco/ingresso e cipressi; 2) studio/officina; 3) deposito con targhe temporali; 4) padiglione/serra progetti; 5) belvedere e cassetta postale. Rilievo più ricco, scatter seeded (alberi, rocce, erba) con `InstancedMesh`, nuvole e movimento ambientale minimo; nessun testo principale in texture 3D.

## Macchinina

- Piccola coupé/utilitaria senza marchio: carrozzeria terracotta smussata, tetto carta, vetri blu-verde scuro, gomme opache, cerchi chiari, paraurti pietra.
- Fari caldi appena luminosi; luci posteriori legate a decelerazione/frenata; niente fari abbaglianti.
- 4 ruote separate: rotazione = distanza/raggio; anteriori sterzanti; rollio da curvatura, beccheggio da pendenza/accelerazione, sospensione minima smorzata.
- Polvere: pool limitato, solo oltre soglia di velocità, assente in qualità bassa e reduced motion.

## Camera e movimento

- FOV fisso 38°; dal #5 follow provvisorio posteriore/laterale rialzato con lato smorzato; dal #8 shot per tappa con lookahead.
- Shot di tappa derivati da `layout`: macchina/landmark nella metà opposta al testo; mobile con vista più alta.
- Smorzamento indipendente dal frame rate; niente shake, zoom o FOV animato.
- UI: hover −2px + ombra lieve; reveal future opacità + ≤24px, una volta, stagger breve; easing `cubic-bezier(.22,1,.36,1)`, 320–450ms.
- `prefers-reduced-motion`: niente Lenis, smooth scroll o inerzia 3D; drive e camera si agganciano al target, ancore istantanee; niente reveal, polvere, ambient; shot statici per tappa.

## Checklist anti-AI slop

Vietati: nero cosmico, gradienti viola/blu, neon, glow; glassmorphism e backdrop blur ovunque; card tutte uguali; pill button a pioggia; titoli enormi vuoti; particelle casuali; geometrie grezze senza luce; animazioni infinite; iframe nel canvas; copie letterali di Bruno Simon.

## QA visivo

Viewport: 1440×900, 1280×720, 768×1024, 390×844, 360×800. Verifica: gerarchia, contrasto, overflow, testo selezionabile, focus, scene leggibili, nessuna sovrapposizione testo-scena, console pulita.
