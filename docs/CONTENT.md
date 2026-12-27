# Contenuti

Tutti i testi e i dati vivono in `src/content/`. La UI e la scena leggono gli stessi dati: non duplicare testi in HTML, CSS o Three.js. Lingua UI e placeholder: italiano.

## File dati

| File            | Contenuto                                                                                                               |
| --------------- | ----------------------------------------------------------------------------------------------------------------------- |
| `types.ts`      | Interfacce, unioni e registry (`PROJECT_CATEGORIES`, `PROJECT_CATEGORY_LABELS`, kind, layout, landmark, accenti, media) |
| `profile.ts`    | Nome, ruolo, bio, competenze raggruppate, contatti, social, `siteUrl`, `cvUrl`                                          |
| `experience.ts` | 3 esperienze in ordine cronologico inverso                                                                              |
| `projects.ts`   | 4 progetti personali, con media e link opzionali                                                                        |
| `journey.ts`    | 5 tappe del sentiero: hero, about, experience, projects, contact                                                        |
| `index.ts`      | Export unico, `content`, `validateContent`, `assertContentValid`, `ContentValidationError`                              |

Placeholder iniziali: identità fittizia **Andrea Rossi**, ruolo “Front-end developer e progettista di interfacce”, 3 esperienze, 4 progetti, 5 tappe, 3 gruppi di competenze. Nessun link inventato: email, social, sito, CV e link dei progetti sono `null`.

## Esempi minimi

Lo schema completo e i vincoli stanno in `src/content/types.ts` e `src/content/index.ts`; qui bastano esempi da copiare.

```ts
// projects.ts — campi obbligatori, link opzionali
{
  slug: 'taccuino-di-viaggio',
  title: 'Taccuino di viaggio',
  category: 'web-app',
  year: 2026,
  summary: 'Diario geografico offline-first per itinerari a tappe.',
  problem: 'Le note erano sparse tra mappe, foto e appunti.',
  solution: 'Una PWA leggera con tappe, mappe statiche e export.',
  stack: ['TypeScript', 'Vite', 'IndexedDB'],
  links: { live: null, github: null },
  featured: true,
}
```

```ts
// experience.ts
{
  id: 'studio-quercia-2024',
  role: 'Front-end Developer',
  company: 'Studio Quercia',
  period: '2024 — oggi',
  location: 'Bologna · Ibrido',
  summary: 'Interfacce accessibili per servizi pubblici e editoriali.',
  highlights: ['Design system condiviso', 'Performance e accessibilità'],
  stack: ['TypeScript', 'React', 'Figma'],
}
```

```ts
// journey.ts — campi essenziali di uno stop
{
  id: 'progetti',
  kind: 'projects',
  navLabel: 'Progetti',
  eyebrow: '03 · Lavori scelti',
  title: 'Cose costruite, problemi risolti',
  intro: 'Una selezione di progetti personali raccontata con parole concrete.',
  layout: 'right',
  scene: { landmark: 'pavilion', accent: 'terracotta', seed: 41 },
  route: { length: 26, turn: 1.2, rise: -0.4 },
}
```

`route` è opzionale: se manca, la curva usa default deterministici; anche `length`, `turn` e `rise` sono opzionali. `layout` è `left` o `right` su desktop.

## Regole di sostituzione

- **Progetto:** aggiungi un oggetto a `projects.ts`. `slug` univoco in kebab-case; `category` tra `web-app | app | tool | experiment`; `links.live`/`links.github` = URL `http(s)` oppure `null`.
- **Media:** `media?` è una lista non vuota; prima voce = anteprima card. `image` = `{ type: 'image', src, alt, width, height }`; `video` aggiunge `poster` e `preload: 'none'`.
- **Categoria nuova:** estendi `PROJECT_CATEGORIES` e `PROJECT_CATEGORY_LABELS` in `types.ts`; i filtri si generano dai dati.
- **Esperienza:** aggiungi un oggetto a `experience.ts`; `id` univoco in kebab-case; date come stringa leggibile italiana; `highlights` e `stack` non vuoti.
- **Tappa:** inserisci uno stop prima di `contact`, con landmark tra `gate`, `studio`, `depot`, `pavilion`, `lookout` e `kind`/`layout`/`accent` validi. `hero` resta primo, `contact` ultimo.
- **Profilo/link:** modifica `profile.ts`. Email, social e `siteUrl` restano `null` finché non sono reali; `socials` e `siteUrl` accettano solo URL `http(s)`, l'email deve essere valida.
- **CV:** copia il PDF in `public/cv/cv.pdf` e imposta `cvUrl: 'cv/cv.pdf'`; se `null`, il pulsante non appare. Percorsi asset sempre relativi a `public/`, senza slash iniziale, schema o `..`.
- **Validazione:** `assertContentValid(content)` gira all'import di `src/content/index.ts`; `npm run test:run` deve restare verde. Aggiungi test per i nuovi casi limite.

## Media

- Percorso pubblico: `public/media/projects/<slug>-<variante>.webp|avif`; URL nei dati senza slash iniziale (es. `media/projects/taccuino-di-viaggio-01.webp`). Percorsi assoluti, con schema o `..` bloccano la validazione.
- Specifica sempre `alt` non vuoto, `width` e `height` interi positivi. Preferisci WebP/AVIF ≤150 KiB, dimensioni reali.
- Video solo se utile: `type: 'video'`, `poster` relativo, `preload: 'none'`, avvio esplicito, nessun autoplay; in card e dialogo il video non parte da solo e non viene scaricato finché non lo si avvia. Nei dialoghi chiusi media e poster non hanno `src`/`poster` ma `data-lazy-src`/`data-lazy-poster` e vengono idratati all'apertura; nelle card il solo poster è differito finché la card si avvicina al viewport.
- Placeholder: SVG editoriali originali e locali, non screenshot finti di prodotti. `media[0]` è l’anteprima della card; il dialogo mostra tutte le voci.

## Dialoghi, filtri e contatti

- **Filtri categoria:** generati dai progetti presenti (ordine `PROJECT_CATEGORIES`); con una sola categoria il gruppo non compare. I pulsanti restano `hidden` finché `enhance.ts` non li attiva; senza JS le card sono tutte visibili.
- **Card e dialoghi:** ogni card ha il trigger `?progetto=<slug>`; il `<dialog>` è prerenderizzato con problema, soluzione, stack, media e soli link non nulli. Con `live`/`github` null compare la nota “Demo e codice non pubblici al momento.” senza pulsanti finti. Niente iframe.
- **Deep link:** `?progetto=<slug>` apre il dialogo al caricamento, al reload e con indietro/avanti, preservando altri parametri e hash; slug sconosciuti vengono rimossi. Alla chiusura l’URL torna pulito senza cambiare entry né scroll; il focus torna al trigger (o a `#contenuto` sul deep link diretto).
- **Email:** con `contacts.email` valorizzata compare il pulsante “Copia” (clipboard + fallback) con feedback `role="status"`; senza email il canale non esiste. Senza JS il pulsante resta nascosto e funziona il link `mailto:`.
- **CV:** il canale “Scarica il CV in PDF” compare solo con `cvUrl` valorizzata e punta a `public/<cvUrl>` con `download`; senza `cvUrl` nessun link. Verifica che il file esista in `public/` per evitare download rotti.

## SEO e pubblicazione

- `siteUrl` in `profile.ts` è l'unica fonte per canonical e sitemap: aggiornalo all'URL GitHub Pages reale in #14. `src/config.ts` gestisce `BASE_PATH` e `assetUrl`.
- `meta robots noindex` resta finché ci sono placeholder; va rimosso in #13.
- Prima della release cerca `example.com`, “Andrea Rossi”, `TODO` e URL placeholder: ogni residuo va approvato esplicitamente.

## Checklist nuova voce

1. Dati tipizzati e validi (`npm run typecheck`, `npm run test:run`).
2. Testo italiano reale, senza lorem ipsum né link rotti.
3. Media ottimizzati con alt e dimensioni; CV presente solo se linkato.
4. Controllo visivo desktop/mobile e nessuna duplicazione di testi fuori da `src/content`.
