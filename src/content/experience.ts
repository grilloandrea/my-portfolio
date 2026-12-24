import type { Experience } from './types.ts';

export const experiences = [
  {
    id: 'studio-quercia-2024',
    role: 'Front-end Developer',
    company: 'Studio Quercia',
    period: '2024 — oggi',
    location: 'Bologna · Ibrido',
    summary:
      'Sviluppo interfacce e design system per portali di servizi pubblici ed editoriali, lavorando a stretto contatto con design e backend.',
    highlights: [
      'Ridisegnato il catalogo dei servizi di un ente locale, con un flusso di richiesta più corto e verificabile da tastiera.',
      'Mantenuto un design system condiviso da tre prodotti, con componenti documentati e test di regressione visiva.',
      'Affiancato due sviluppatori junior su accessibilità e revisione del codice.',
    ],
    stack: ['TypeScript', 'React', 'Vite', 'Storybook', 'Figma'],
  },
  {
    id: 'officina-nove-2022',
    role: 'Front-end Developer',
    company: 'Officina Nove',
    period: '2022 — 2024',
    location: 'Milano · Remoto',
    summary:
      'Ho realizzato dashboard e strumenti interni per aziende di logistica e manifattura, occupandomi di visualizzazione dati e qualità del front-end.',
    highlights: [
      'Progettato e sviluppato una dashboard di monitoraggio spedizioni con filtri combinabili e viste salvabili.',
      'Introdotto controlli automatici su tipi, formattazione e accessibilità di base nel repository condiviso.',
      'Collaborato con il team prodotto alla definizione dei flussi di onboarding.',
    ],
    stack: ['JavaScript', 'Vue 3', 'D3.js', 'SCSS', 'REST API'],
  },
  {
    id: 'cooperativa-lume-2021',
    role: 'Sviluppatore web junior',
    company: 'Cooperativa Lume',
    period: '2021 — 2022',
    location: 'Bologna · In sede',
    summary:
      'Prima esperienza in agenzia: siti istituzionali e campagne editoriali per realtà culturali e del terzo settore.',
    highlights: [
      'Realizzato siti accessibili per associazioni e piccoli musei, curando anche i contenuti e le immagini.',
      'Supportato il team nella manutenzione di WordPress e nella migrazione dei contenuti.',
      'Imparato a tradurre brief non tecnici in requisiti concreti e verificabili.',
    ],
    stack: ['HTML', 'CSS', 'JavaScript', 'WordPress', 'PHP'],
  },
] as const satisfies readonly Experience[];
