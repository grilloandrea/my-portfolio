import type { Project } from './types.ts';

export const projects = [
  {
    slug: 'taccuino-di-viaggio',
    title: 'Taccuino di viaggio',
    category: 'web-app',
    year: 2026,
    summary:
      'Diario geografico offline-first per itinerari a tappe, da compilare in viaggio e rileggere una volta a casa.',
    problem:
      'Appunti, foto e tracce GPS finivano in tre applicazioni diverse: ricostruire un itinerario dopo il rientro richiedeva troppo tempo.',
    solution:
      'Una PWA leggera con tappe geolocalizzate, mappe statiche ed export in Markdown. I dati restano sul dispositivo e sono consultabili anche senza rete.',
    stack: ['TypeScript', 'Vite', 'IndexedDB', 'Service Worker'],
    links: { live: null, github: null },
    featured: true,
  },
  {
    slug: 'scaletta',
    title: 'Scaletta',
    category: 'tool',
    year: 2025,
    summary:
      'Editor di scalette per podcast che tiene insieme testo, tempi e note di regia in un’unica vista.',
    problem:
      'Durante le registrazioni la scaletta scorreva in un documento condiviso: trovare la battuta giusta o capire quanto durava una sezione era un continuo salto.',
    solution:
      'Un editor a blocchi con durata stimata per sezione, modalità regia a colonna singola e stampa pulita. Tutto gira nel browser, senza account.',
    stack: ['TypeScript', 'Svelte', 'Vite', 'IndexedDB'],
    links: { live: null, github: null },
    featured: true,
  },
  {
    slug: 'erbario-di-quartiere',
    title: 'Erbario di quartiere',
    category: 'app',
    year: 2025,
    summary:
      'Guida tascabile alle piante spontanee di quartiere, con schede curate e segnalazioni sulla mappa.',
    problem:
      'Durante le passeggiate le foto si accumulavano senza nomi né luoghi, e le schede botaniche trovate online erano spesso contraddittorie.',
    solution:
      'Una web app installabile con schede verificate, mappa delle fioriture segnalate dalla comunità e consultazione offline per le uscite sul campo.',
    stack: ['TypeScript', 'React', 'MapLibre GL JS', 'Workbox'],
    links: { live: null, github: null },
    featured: false,
  },
  {
    slug: 'trame',
    title: 'Trame',
    category: 'experiment',
    year: 2024,
    summary:
      'Un generatore di tessuti visivi che traduce ritmo, capitoli e sottolineature di un testo in pattern esportabili.',
    problem:
      'Le statistiche di lettura somigliano sempre a grafici a barre: dicono quanto leggiamo, ma raramente restituiscono il carattere di un libro.',
    solution:
      'Un canvas deterministico che parte da marcature e struttura del testo e produce composizioni SVG riproducibili, con palette e densità regolabili.',
    stack: ['TypeScript', 'Canvas 2D', 'Web Workers', 'Vite'],
    links: { live: null, github: null },
    featured: false,
  },
] as const satisfies readonly Project[];
