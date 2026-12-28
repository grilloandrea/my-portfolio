# Direzione artistica — Atlante di fine estate

Diorama low-poly caldo e tattile, tra plastico da studio fotografico e atlante illustrato italiano.
Deve risultare solare, editoriale e riconoscibile; il camper compatto è il filo conduttore, non un giocattolo generico.

## Palette (token in `src/styles/tokens.css`)

| Token                     | Hex       | Uso                               |
| ------------------------- | --------- | --------------------------------- |
| `--color-paper`           | `#f4efe5` | Sfondo UI e pannelli              |
| `--color-paper-light`     | `#fff9ef` | Card, passaporto, contatti        |
| `--color-ink`             | `#20302a` | Testo principale, header, bottoni |
| `--color-ink-muted`       | `#59665f` | Testo secondario (5.25 su carta)  |
| `--color-sage`            | `#71836a` | Vegetazione, dettagli             |
| `--color-forest`          | `#2f4a3d` | Tappa contatti, accenti forti     |
| `--color-terracotta`      | `#c65f3d` | Accenti decorativi, avanzamento   |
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
- **Mobile/tablet <68rem:** header compatto 6rem (brand + nav a 5 voci, target ≥44px), finestra scena fissa in alto `clamp(18rem, 42svh, 24rem)` con bordo carta ricurvo; il contenuto scorre sotto su foglio carta. Contatti come scheda bosco arrotondata.
- **Card progetto:** anteprima 16:10 con screenshot reali WebP (primo media) oppure tavole SVG editoriali di fallback per categoria (`assets.ts`), numero catalogo, meta categoria/anno, titolo, sommario, stack e trigger “Apri la scheda”; orizzontali da 40rem, verticali sotto. Filtri categoria come chip carta/inchiostro con conteggio ocra, derivati dai dati; se un filtro non trova card compare lo stato vuoto tratteggiato “Nessun progetto in questa categoria.”.
- **Dialoghi progetto (#9–#10):** da 48rem dialogo carta centrato a due colonne (media a sinistra, testo e azioni a destra); sotto 48rem bottom sheet a tutta larghezza con maniglia, header sticky e scroll interno. Backdrop inchiostro trasparente 64%, nessun blur; focus nativo, chiusura con X/Chiudi, Escape o backdrop. Ingresso 360ms (`dialog-enter`, opacità + 1.1rem + scala 0.985) e backdrop 280ms (`dialog-backdrop-enter`); chiusura immediata, mai in attesa di `animationend`. Pulsanti link solo se reali; senza link una nota sobria. Copia email con feedback testuale e icona check (pop 280ms); CV solo se presente.
- **Dettagli tattili:** passaporto hero con sigillo “AG”, indice competenze a righe, timeline con rail e diamond, cartolina contatti con bordo airmail e timbro. Hover −2px e ombra lieve solo con `(hover: hover)`; stato premuto scala 0.96–0.99; sottolineature `.link-underline` 1px → 2px terracotta in 360ms; micro-transizioni 110–280ms. Social card `public/og.png` 1200×630: carta, Fraunces/Manrope, Tavola 01 e accento terracotta.
- Focus visibile 3px `--color-focus` con offset 3px, outline rimosso solo sul focus programmatico di `main`/sezioni; skip link “Vai al contenuto” sempre primo nel DOM, visibile da tastiera (target 44px, reduced motion istantaneo); tutti i controlli interattivi ≥44×44px; hover mai unico segnale.
- **Tappa attiva e avanzamento (#5, #10):** il link corrente del menu ha `aria-current="location"` (testo ink, fondo `--color-paper-deep`, sottolineatura animata 2px terracotta via `::after` `scaleX` 0→1 in 280ms: non solo colore). Una barra terracotta da 2px sul bordo inferiore dell'header (`scaleX`, senza transizioni, `aria-hidden`) segue l'avanzamento del documento sullo scroll reale, con punta ocra a diamante (`.scroll-progress__head`, solo transform, nascosta in reduced motion).
- Icone SVG locali lineari (`arrow*`, `pin`, `mail`, `code`, `contact`, `download`, `compass`, `close`, `copy`, `check`), nessuna emoji. Solo CSS + WAAPI, nessuna libreria di animazione: niente parallasse sul testo, effetti magnetici o loop decorativi continui.

## Movimento UI (#10)

- **Token (`tokens.css`, unica fonte per CSS e fallback WAAPI):** easing `--ease-standard cubic-bezier(.2,0,0,1)` per colori/opacità, `--ease-out-expo cubic-bezier(.22,1,.36,1)` per trasformazioni e reveal, `--ease-press cubic-bezier(.3,0,.2,1)` per il rilascio; durate `--duration-instant 110ms`, `--duration-fast 180ms`, `--duration-medium 280ms`, `--duration-base 360ms`, `--duration-scene 420ms`, `--duration-reveal 460ms`; `--reveal-distance 1.25rem` (20px), `--reveal-stagger 60ms` (max 4 passi = 240ms), `--lift-hover -0.125rem`, `--scale-press 0.98`. Nessuna durata/easing raw fuori dai token (salvo la regola globale reduced a 0.01ms).
- **Reveal una tantum (`ui/motion.ts` + `motion.css`):** `[data-reveal]` su header tappa, blocchi hero, prosa/competenze, item timeline, indice e card progetti, scheda contatti (18 blocchi). IntersectionObserver (`rootMargin 0 0 -8% 0`, soglia 0.12) + WAAPI opacità 0→1 e `translateY` 20px→0 con `fill: backwards`; blocchi già in viewport animati all'avvio con stagger, quelli sotto la piega restano in `data-reveal-state="pending"` (nascosti solo con JS attivo e `html[data-motion='full']`). `shown` viene scritto prima dell'animazione: nessuna funzione dipende da `animationend`; senza JS, senza `animate`/IntersectionObserver o in reduced motion tutto è visibile.
- **Feedback e stati:** `ui/motion.ts` sincronizza `html[data-motion='full|reduced']`; `progress.ts` espone `--scroll-progress` per la punta; filtri con contatore `aria-live="polite"` + `aria-atomic="true"`, `aria-controls="progetti-elenco"` e stato vuoto gestito da `enhance.ts`; annunci solo su azione (filtri, copia email, dialoghi nativi), mai sullo scroll.
- **Reduced motion (statico e live):** `@media (prefers-reduced-motion: reduce)` + `motion.css` azzerano reveal, hover/press transform, animazioni dialogo, transizioni skip link/crossfade scena e punta progresso; `motion.ts` annulla le WAAPI in corso e mostra i blocchi; `ScrollJourney` disfa/ricrea Lenis sul cambio preferenza; scena, drive e camera usano `snap` (aggancio al target), polvere svuotata, atmosfera a tempo 0. Il toggle prima/dopo il caricamento e in entrambe le direzioni è live, senza reload e senza perdere dialoghi o filtri.

## Performance e fedeltà visiva (#11)

- **Tier:** alto = riferimento artistico invariato (DPR 1.75, ombre PCF 2048, scatter 84/56/520, 10 nuvole, polvere 26 puff); medio DPR 1.5, ombre 1024, scatter 62/40/340, 8 nuvole, polvere 18; basso DPR 1.25, senza antialias/ombre, scatter 38/24/160, 6 nuvole, senza polvere. Nessun post-processing, bloom o SSAO.
- **Adattamento:** solo riduzione di densità, DPR e ombre con isteresi (fascia morta 22/14,5 ms, 2 finestre lente per scendere, 4 veloci per risalire, cooldown, tier recuperato una volta poi bloccato); non cambia palette, luce calda, shot, FOV 38 o composizione. Il tier alto resta il riferimento a cui tornare quando l'hardware lo consente.
- **Risparmio dati e fallback:** con Save-Data si vede subito la Tavola 01 con pulsante esplicito “Carica la scena 3D” nell'hero; caricamento, import fallito e contesto perso mostrano la Tavola 01 senza flash neri (canvas nascosto subito), poi il 3D rientra in 420 ms. HUD `?debug=1` solo in sviluppo, mai nell'interfaccia pubblica.

## Scena 3D

- **Stato #8/#11:** scena WebGL2 con strada in tre mesh (superficie crema `#efe1c9` sfumata sui bordi, spalle in terra battuta `#b9a382`–`#a68f6f` con bordo infossato, tratteggio `#927f63`), terreno low-poly a facce piatte con rilievo collinare e piazzole ellittiche in pietra chiara, camper compatto procedurale, polvere pooled, landmark delle cinque tappe, scatter seeded, nuvole e camera cinematografica per tappa. In alta: 13 mesh di mondo, 27.608 triangoli (37.504 con camper, 39.584 con polvere piena), 40–41 draw call di scena (~67–68 col shadow pass). La Tavola 01 resta il fallback e sfuma in 420ms al primo frame riuscito.
- **Cielo e luce:** sfondo e nebbia `#dfe8e1` (`--color-sky-soft`), sole direzionale caldo `#ffe2ba` intensità 2.3 da sinistra-retro, hemisphere cielo `#d9e7e2` / terra `#cbb28c` intensità 0.92; ACES Filmic esposizione 1.0, output sRGB; ombre PCF (mappa 2048 high / 1024 medium, assenti in low), shadow camera orto derivata dal bounds.
- **Materiali:** `MeshStandardMaterial` senza bloom, SSAO o post-processing; mondo opaco (roughness 0.82–1.0, metalness 0), camper satinato (dettagli in “Camper”). Terreno con colori per vertice (prato `#a9bc90`, salvia `#7d997a`, profondo `#63826c`, paglia `#d8c08a`, sabbia `#d2bb95` vicino a strada e piazzole) e `flatShading`; strada e spalle con colori per vertice (superficie liscia, spalle flat); landmark in un unico materiale opaco con colori per vertice (`flatShading`), vetri/vetrate in mesh separata satinata; nuvole crema `#fffaf0` con emissive caldo `#f4ecdc` (0.36) per non scurire i sottosuoli.
- **Camera (#4–#8):** FOV 38 fisso, near 0.1, far 420, nessun post-processing, zoom o shake. Dal #8 `cameraRig.ts` usa `CAMERA_SHOTS` (uno per landmark, varianti overlay e compact) e `CAMERA_FRAMING`; lo shot è derivato da `layout` (lato pannello e safe area) e fuso tra tappe con smoothstep; smorzamento esponenziale λ 3.6/s indipendente dal frame rate, `snap` a init/resize/reduced motion.
- **Breakpoint e composizione:** desktop ≥68rem (overlay): pannello 41rem (Progetti 46rem effettivi), camera sul lato del pannello (`left` → sinistra, `right` → destra), pan di safe area (`safeAim` 0.5–0.8) e arretramento fino a 1.8× su viewport stretto senza cambiare FOV; camper e landmark restano nella metà opposta al testo. Mobile/tablet <68rem (compact): finestra scena in alto `clamp(18rem, 42svh, 24rem)` meno header 6rem; camera più alta (7.4–8.9 u contro 5.6–7.4 u) e più inclinata (pitch medio ~21.7° contro ~16.3°), offset con segno lungo la strada, nessun pan.
- **Shot per tappa (overlay / compact: back, height, lateral, lookAhead, lookUp, lookSide, safeAim):**
  - **00 Inizio — gate:** establishing largo oltre l'arco, 14.6/6.8/4.2/4.2/2.4/0/0.5 — vista alta centrale 12.6/7.4/−1.2/5.9/0.45/1.1.
  - **01 Profilo — studio:** tre quarti rialzato sullo studio, 12.2/7.4/4.3/5.2/0.4/0.4/0.7 — 12.8/8.0/−0.4/5.8/0.45/0.5.
  - **02 Esperienze — depot:** 12.2/5.6/4.0/4.8/1.3/0.8/0.6 — 12.9/8.1/−0.1/4.3/1.0/0.7.
  - **03 Progetti — pavilion:** 12.8/5.6/4.3/8.2/0.4/0.1/0.7 — 13.0/7.5/−0.4/6.4/0.5/0.9.
  - **04 Contatti — lookout:** 11.5/6.1/3.6/5.4/0.5/0/0.6 — 13.4/8.9/1.3/6.0/0.4/−0.4.
- **Landmark e atmosfera (#7):** cinque landmark low-poly originali, uno per tappa, ciascuno su una piazzola ellittica in pietra con cartello numerato e bandiera:
  - **00 · Inizio — gate:** arco d'ingresso sulla strada con piloni in intonaco crema, fasce e coronamento terracotta, medaglioni tondi, cipressi scuri ai lati, pietra miliare con cappello terracotta e bandiera terracotta.
  - **01 · Profilo — studio:** casetta in intonaco crema con zoccolo in pietra, tetto a due falde salvia, comignolo, vetrata a quattro riquadri con infissi crema, porta terracotta con pensilina salvia, oblò sulle testate, vasi con arbusti e bandiera salvia.
  - **02 · Esperienze — depot:** deposito con tetto ocra, baia aperta scura con saracinesca avvolta e casse ocra/crema/terracotta, porta scorrevole in legno su binario ocra, colonna di quattro targhe temporali crema con testata e borchia ocra/terracotta, oblò e bandiera ocra.
  - **03 · Progetti — pavilion:** serra con basamento in pietra, intelaiatura terracotta (montanti, architravi, trave di colmo, puntoni e gronda), vetrate blu-verde e falde vetrate più chiare, porta a vetri con maniglia ocra, fioriere terracotta con arbusti e bandiera terracotta.
  - **04 · Contatti — lookout:** belvedere in legno su pedana a doghe con gradini in pietra, ringhiere crema, pergola a listelli chiari, panca, cannocchiale ocra, cassetta postale blu-verde con tetto terracotta e placca crema e bandiera color cielo.
  - **Piazzole e segnaletica:** lastre ellittiche (4,8×2,25 u) a 30 cm dalla spalla, con bordo inclinato e variazione cromatica seedata; cartelli secondari con indice e label in un atlante canvas locale 256×320 (fallback tinta unita senza DOM). Nessun testo principale vive in texture 3D: titoli e testi restano HTML.
  - **Scatter e nuvole:** alberi a chioma a quattro lobi (verdi salvia/bosco), tronchi bruni, rocce in pietra calda e ciuffi d'erba piegati, tutti con colori per istanza e posizioni seedate (rigettate da strada, piazzole, versanti ripidi); nuvole facettate crema davanti alle tappe che scorrono lente lungo il vento. Chiome e bandiere ondeggiano solo mentre la scena è in movimento (più 2,4 s di coda).

## Camper

- **Sagoma e proporzioni:** camper compatto senza marchio, 4,48×1,86×2,30 (2,01 con specchietti e tendalino, 4,64 con la ruota di scorta); passo 2,78 (assi a −1,40/+1,38), carreggiata 1,60, ruote Ø 0,70 (raggio 0,35, gomme 0,276). Van a una volumetria con muso arrotondato, parabrezza inclinato, spalle del tetto morbide e pop-top rialzato; muso verso −Z, origine a terra, poggia sulla strada a `y + 0,065`. Le gomme toccano il piano stradale (un vertice del battistrada a 270°).
- **Geometria:** 27 mesh, 9.896 triangoli: 11 mesh statiche fuse per materiale (fasce inferiore e superiore a loft, bordo e calotta del pop-top, cornici con foro e vetri incassati di 13 mm, fascia di cintura, tendalino destro, ruota di scorta, paraurti, emblema, fari) + 4 ruote × 4 parti (gomma tornita, cerchio a 5 razze, fondo scuro, mozzo). 23 caster, nessun auto-ricevimento d'ombra.
- **Palette bicolore:** fascia inferiore verde bosco `#355645` satinata (roughness 0.54, metalness 0.05) e passaruota `#274437`; fascia superiore, bordo del pop-top e specchietti crema calda `#f3ead7` (0.56, metalness 0.03); calotta del pop-top, fascia di cintura, tendalino, emblema e mozzi in terracotta `#c65f3d` (0.60, metalness 0.03). Vetri blu-verde profondo `#3a5d5c` (0.22, metalness 0.06), cornici e telaio `#2b3430`, paraurti pietra `#cbb79b`, cerchi e cornici dei fari crema `#eadfc8` (0.50, metalness 0.16), gomme `#252b27` flat (0.96). Fari caldi `#fff1d2` emissivi `#ffb457` (1.3), stop `#872017` emissivi `#ff3d1e` (0.35 a riposo → 3.1 in frenata). Nessun giallo né tetto scuro.
- **Dettagli:** pop-top terracotta su bordo crema, tendalino laterale chiuso sul lato destro, finestrino cabina inclinato e finestra abitativa (più lunga a sinistra, corta a destra), lunotto posteriore, ruota di scorta con disco crema e mozzo terracotta, paraurti in pietra, specchietti crema su stelo scuro, maniglie, emblema tondo con anello e baffi crema, fari tondi e stop con cornice crema, tergicristalli.
- **Dinamica:** ruote = −distanza/raggio (firmata, retromarcia inclusa); anteriori sterzano ±0,46 rad (26,4°) da `DriveFrame.steering` (positivo = destra); rollio max 6,0° da `speed × steering` (smorzamento 7.5/s), beccheggio max 2,9° da accelerazione (7/s, la pendenza è già nella terna); stop acceso se decelerazione > 2,4 u/s² e |speed| > 0,18 (12/s). In reduced motion tutto si aggancia al target senza inerzia.
- **Polvere (#6):** pool fisso di 26 puff `InstancedMesh` (icosaedro smooth, 2.080 triangoli massimi, 1 draw call), solo oltre 2,2 u/s, ritmo 28/s saturo a 12 u/s, vita 0,45–0,8 s accorciata alle alte velocità; dietro le ruote posteriori (asse a +1,38) in avanti, davanti alle anteriori (asse a −1,40) in retromarcia. Assente in qualità bassa e reduced motion; si esaurisce da sola a veicolo fermo.

## Camera e movimento

- FOV fisso 38°, nessuno zoom/shake/post-processing; shot per tappa sopra, FOV mai animato.
- Composizione: camper e landmark nella safe area opposta al testo su desktop ≥68rem; su <68rem vista più alta nella finestra scena superiore. Lo shot segue `targetProgress` (scroll/layout già nella tappa), la posa segue il camper smorzato: durante rotella, reverse e salti menu il camper resta inquadrato e non oscilla.
- UI: dettagli, durate ed easing in “Movimento UI (#10)”; reveal una tantum opacità + 20px con `--duration-reveal` 460ms e `--ease-out-expo`.
- `prefers-reduced-motion` (anche con toggle live): niente Lenis, smooth scroll o inerzia 3D; drive, camper e camera si agganciano al target, ancore istantanee; niente reveal, hover/press transform, animazioni dialogo, polvere, nuvole in moto, chiome o bandiere oscillanti (posa base a tempo 0); shot statici per tappa.

## Checklist anti-AI slop

Vietati: nero cosmico, gradienti viola/blu, neon, glow; glassmorphism e backdrop blur ovunque; card tutte uguali; pill button a pioggia; titoli enormi vuoti; particelle casuali; geometrie grezze senza luce; animazioni infinite; iframe nel canvas; copie letterali di Bruno Simon.

## QA visivo

Viewport: 1440×900, 1366×768, 1280×720, 768×1024, 390×844, 360×800. Verifica: gerarchia, contrasto, overflow, testo selezionabile, focus, scene leggibili, nessuna sovrapposizione testo-scena, console pulita.
