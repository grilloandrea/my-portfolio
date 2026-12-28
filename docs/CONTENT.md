# Contenuti

Tutti i testi e i dati vivono in `src/content/`. La UI e la scena leggono gli stessi dati: non duplicare testi in HTML, CSS o Three.js. Lingua UI e contenuti: italiano.

## File dati

| File            | Contenuto                                                                                                               |
| --------------- | ----------------------------------------------------------------------------------------------------------------------- |
| `types.ts`      | Interfacce, unioni e registry (`PROJECT_CATEGORIES`, `PROJECT_CATEGORY_LABELS`, kind, layout, landmark, accenti, media) |
| `profile.ts`    | Nome, ruolo, bio, competenze raggruppate, contatti, social, `siteUrl`, `cvUrl`                                          |
| `experience.ts` | 3 voci del percorso (esperienza professionale e formazione), in ordine cronologico inverso                              |
| `projects.ts`   | 3 progetti reali: Arbiter Desk, IT Helpdesk, R.M.P; media WebP e link opzionali                                         |
| `journey.ts`    | 5 tappe del sentiero: hero, about, experience, projects, contact                                                        |
| `index.ts`      | Export unico, `content`, `validateContent`, `assertContentValid`, `ContentValidationError`                              |

Contenuti reali #13: **Andrea Grillo**, Junior Software Developer, Arluno (MI), email e LinkedIn dal CV, CV in `public/cv/cv.pdf`; GitHub resta `null`, `siteUrl` è `https://grilloandrea.github.io/my-portfolio/`. I progetti sono **Arbiter Desk** (`app`), **IT Helpdesk** (`web-app`, in evidenza, demo Render) e **R.M.P** (`web-app`). `rmp-03.jpg` è un sorgente verticale non utilizzato e non pubblicato.

## Esempi minimi

Lo schema completo e i vincoli stanno in `src/content/types.ts` e `src/content/index.ts`; qui bastano esempi da copiare.

```ts
// projects.ts — campi obbligatori, link opzionali
{
  slug: 'arbiter-desk',
  title: 'Arbiter Desk',
  category: 'app',
  year: 2026,
  summary: 'Applicazione desktop Windows completamente offline per tornei di scacchi.',
  problem: 'Il lavoro manuale su iscritti, abbinamenti e classifiche aumenta il rischio di errori.',
  solution: 'App Electron con SQLite locale, abbinamenti svizzeri e gironi all’italiana.',
  stack: ['Electron', 'React', 'TypeScript', 'SQLite'],
  links: { live: null, github: 'https://github.com/grilloandrea/arbiter-desk' },
  featured: false,
}
```

```ts
// experience.ts — highlights e stack sono opzionali
{
  id: 'everience-2026',
  role: 'Junior Software Developer',
  company: 'Everience S.p.A.',
  period: '19/01/2026 — 03/07/2026',
  location: 'Rho (MI)',
  summary: 'Esperienza professionale come Junior Software Developer.',
}
```

```ts
// journey.ts — campi essenziali di uno stop
{
  id: 'projects',
  kind: 'projects',
  navLabel: 'Progetti',
  eyebrow: '03 · Lavori scelti',
  title: 'Cose costruite, problemi risolti',
  intro: 'Tre progetti reali raccontano come ragiono tra interfaccia, dati e servizi.',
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
- **Esperienza:** aggiungi un oggetto a `experience.ts`; `id` univoco in kebab-case; date come stringa leggibile italiana; `highlights` e `stack` sono opzionali, se presenti non possono essere vuoti.
- **Tappa:** inserisci uno stop prima di `contact`, con landmark tra `gate`, `studio`, `depot`, `pavilion`, `lookout` e `kind`/`layout`/`accent` validi. `hero` resta primo, `contact` ultimo.
- **Profilo/link:** modifica `profile.ts`. Email, social e `siteUrl` restano `null` finché non sono reali; `siteUrl` è l’URL GitHub Pages di produzione (`https://grilloandrea.github.io/my-portfolio/`). `socials` e `siteUrl` accettano solo URL `http(s)`, l'email deve essere valida.
- **CV:** copia il PDF in `public/cv/cv.pdf` e imposta `cvUrl: 'cv/cv.pdf'`; se `null`, il pulsante non appare. Percorsi asset sempre relativi a `public/`, senza slash iniziale, schema o `..`.
- **Validazione:** `assertContentValid(content)` gira all'import di `src/content/index.ts`; `npm run test:run` deve restare verde. Aggiungi test per i nuovi casi limite.

## Media

- Percorso pubblico: `public/media/projects/<slug>-<variante>.webp|avif`; URL nei dati senza slash iniziale (es. `media/projects/arbiter-desk-04.webp`). Percorsi assoluti, con schema o `..` bloccano la validazione.
- Specifica sempre `alt` non vuoto, `width` e `height` interi positivi. Preferisci WebP/AVIF ≤150 KiB, dimensioni reali. I JPG sorgente sono in `artifacts/source-media/` (ignorata) e non entrano nella build.
- Video solo se utile: `type: 'video'`, `poster` relativo, `preload: 'none'`, avvio esplicito, nessun autoplay; in card e dialogo il video non parte da solo e non viene scaricato finché non lo si avvia. Nei dialoghi chiusi media e poster non hanno `src`/`poster` ma `data-lazy-src`/`data-lazy-poster` e vengono idratati all'apertura; nelle card il solo poster è differito finché la card si avvicina al viewport.
- Fallback: senza media reali il progetto usa una tavola SVG editoriale locale per categoria (`assets.ts`), non uno screenshot finto. `media[0]` è l’anteprima della card; il dialogo mostra tutte le voci.

## Dialoghi, filtri e contatti

- **Filtri categoria:** generati dai progetti presenti (ordine `PROJECT_CATEGORIES`); con una sola categoria il gruppo non compare. I pulsanti restano `hidden` finché `enhance.ts` non li attiva; senza JS le card sono tutte visibili.
- **Card e dialoghi:** ogni card ha il trigger `?progetto=<slug>`; il `<dialog>` è prerenderizzato con problema, soluzione, stack, media e soli link non nulli. Con `live`/`github` null compare la nota “Demo e codice non pubblici al momento.” senza pulsanti finti. Niente iframe.
- **Deep link:** `?progetto=<slug>` apre il dialogo al caricamento, al reload e con indietro/avanti, preservando altri parametri e hash; slug sconosciuti vengono rimossi. Alla chiusura l’URL torna pulito senza cambiare entry né scroll; il focus torna al trigger (o a `#contenuto` sul deep link diretto).
- **Email:** con `contacts.email` valorizzata compare il pulsante “Copia” (clipboard + fallback) con feedback `role="status"`; senza email il canale non esiste. Senza JS il pulsante resta nascosto e funziona il link `mailto:`.
- **CV:** il canale “Scarica il CV in PDF” compare solo con `cvUrl` valorizzata e punta a `public/<cvUrl>` con `download`; senza `cvUrl` nessun link. Verifica che il file esista in `public/` e in `dist/` per evitare download rotti.

## SEO, social card e pubblicazione

- `siteUrl` in `profile.ts` è l'unica fonte per canonical, `og:url`, `og:image` assoluto, JSON-LD `url`/`image` e sitemap: è valorizzato con l’URL GitHub Pages reale (`https://grilloandrea.github.io/my-portfolio/`); aggiornalo se cambia il dominio o il nome del repository. `src/config.ts` gestisce `BASE_PATH` e `assetUrl`.
- `renderHeadTags` emette title, description, robots `index, follow`, Open Graph, Twitter card e JSON-LD `Person`; canonical, URL social assoluti e sitemap compaiono solo con `siteUrl`. `vite.config.ts` emette `sitemap.xml` in build solo in quel caso.
- `public/og.png` (1200×630) è generata localmente da `npm run og` (`scripts/capture-og.mjs`, Playwright, font self-hosted e Tavola 01); va rigenerata se cambiano nome, ruolo o progetti.
- `public/robots.txt` contiene la riga `Sitemap: https://grilloandrea.github.io/my-portfolio/sitemap.xml`; aggiornala insieme a `siteUrl`.
- `npm run build` esegue `scripts/copy-licenses.mjs` e copia `THIRD_PARTY_NOTICES.md` e le licenze dirette in `dist/licenses/`.
- Prima della release cerca `example.com`, “Andrea Rossi”, `TODO` e URL placeholder: ogni residuo va approvato esplicitamente.

## Checklist nuova voce

1. Dati tipizzati e validi (`npm run typecheck`, `npm run test:run`).
2. Testo italiano reale, senza lorem ipsum né link rotti.
3. Media ottimizzati con alt e dimensioni; CV presente solo se linkato.
4. Controllo visivo desktop/mobile e nessuna duplicazione di testi fuori da `src/content`.
