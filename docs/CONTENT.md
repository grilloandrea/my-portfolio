# Contenuti

Tutti i testi e i dati vivono in `src/content/` (creato nel Prompt #2). La UI e la scena leggono gli stessi dati: non duplicare testi in HTML, CSS o Three.js. Lingua UI e placeholder: italiano.

## File dati (previsti)

| File            | Contenuto                                                                                   |
| --------------- | ------------------------------------------------------------------------------------------- |
| `types.ts`      | Interfacce e unioni (`Project`, `Experience`, `JourneyStop`, `Profile`, `Media`, categorie) |
| `profile.ts`    | Nome, ruolo, bio, competenze, contatti, social, `siteUrl`, `cvUrl`                          |
| `experience.ts` | Esperienze lavorative in ordine cronologico inverso                                         |
| `projects.ts`   | Progetti personali, con media e link opzionali                                              |
| `journey.ts`    | Le 5 tappe del sentiero: hero, about, experience, projects, contact                         |
| `index.ts`      | Export unico + validazione (`assertContentValid`)                                           |

Placeholder iniziali: identità fittizia **Andrea Rossi**, ruolo “Front-end developer e progettista di interfacce”, 3 esperienze, 4 progetti, 5 tappe. Nessun link finto: `null` se assente.

## Esempi minimi

```ts
// projects.ts
export const projects = [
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
  },
] as const;
```

```ts
// experience.ts
export const experiences = [
  {
    id: 'studio-2024',
    role: 'Front-end Developer',
    company: 'Studio Quercia',
    period: '2024 — oggi',
    location: 'Bologna · Ibrido',
    summary: 'Interfacce accessibili per servizi pubblici e editoriali.',
    highlights: ['Design system condiviso', 'Performance e accessibilità'],
    stack: ['TypeScript', 'React', 'Figma'],
  },
] as const;
```

```ts
// journey.ts (campi essenziali di uno stop)
{
  id: 'progetti',
  kind: 'projects',
  navLabel: 'Progetti',
  eyebrow: '03 · Lavori scelti',
  title: 'Cose costruite, problemi risolti',
  intro: 'Una selezione di web app, strumenti e esperimenti.',
  layout: 'right',
  scene: { landmark: 'pavilion', accent: 'terracotta', seed: 41 },
  route: { length: 26, turn: 1.2, rise: -0.4 },
}
```

`route` è opzionale: se manca, la curva usa default deterministici. `layout` è `left` o `right` su desktop.

## Regole di sostituzione

- **Progetto:** aggiungi un oggetto a `projects.ts`. `slug` univoco in kebab-case; `category` tra `web-app | app | tool | experiment`; `links.live`/`links.github` possono essere `null`.
- **Categoria nuova:** estendi l'unione in `types.ts` e aggiungi la label italiana nella mappa centrale; i filtri si generano dai dati.
- **Esperienza:** aggiungi un oggetto a `experience.ts`; `id` univoco; date come stringa leggibile italiana.
- **Tappa:** inserisci uno stop prima di `contact` con landmark già registrato (`gate`, `studio`, `depot`, `pavilion`, `lookout`); menu, curva e piazzole seguono.
- **Profilo/link:** modifica `profile.ts`. Email e social reali solo se forniti; `cvUrl` resta `null` finché il PDF non esiste.
- **CV:** copia il PDF in `public/cv/cv.pdf` e imposta `cvUrl: 'cv/cv.pdf'`. Il percorso passa dall'helper base URL.

## Media

- Percorso pubblico: `public/media/projects/<slug>-<variante>.webp|avif`; URL nei dati senza slash iniziale (es. `media/projects/x.webp`).
- Specifica sempre `alt`, `width`, `height`; prima immagine = anteprima card. Preferisci WebP/AVIF ≤150 KiB, dimensioni reali.
- Video solo se utile: `type: 'video'`, `poster`, `preload="none"`, avvio esplicito, nessun autoplay.
- Placeholder: SVG editoriali originali e locali, non screenshot finti di prodotti.

## SEO e pubblicazione

- `siteUrl` in `profile.ts` o `config.ts`: aggiornato all'URL GitHub Pages reale in #14; canonical e sitemap solo se valorizzato.
- `meta robots noindex` resta finché ci sono placeholder; va rimosso in #13.
- Prima della release cerca `example.com`, “Andrea Rossi”, `TODO` e URL placeholder: ogni residuo va approvato esplicitamente.

## Checklist nuova voce

1. Dati tipizzati e validi (`npm run typecheck`, `npm run test:run`).
2. Testo italiano reale, senza lorem ipsum né link rotti.
3. Media ottimizzati con alt e dimensioni; CV presente solo se linkato.
4. Controllo visivo desktop/mobile e nessuna duplicazione di testi fuori da `src/content`.
