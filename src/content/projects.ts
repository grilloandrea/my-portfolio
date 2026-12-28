import type { Project } from './types.ts';

export const projects = [
  {
    slug: 'arbiter-desk',
    title: 'Arbiter Desk',
    category: 'app',
    year: 2026,
    summary:
      'Applicazione desktop Windows completamente offline per organizzare tornei di scacchi individuali e a squadre.',
    problem:
      'Gli organizzatori gestiscono iscritti, abbinamenti, risultati, classifiche e documentazione del torneo; senza connessione o servizi esterni il lavoro manuale aumenta il rischio di errori.',
    solution:
      'Un’app Electron con database SQLite locale per ogni torneo, motori deterministici per abbinamenti svizzeri e gironi all’italiana con sistema Berger, gestione di turni e risultati, classifiche con spareggi e importazione iscritti da CSV o Excel. Include editor degli abbinamenti, proiettore sincronizzato in sola lettura, PDF A4, backup e ripristino, registro attività e manuale utente in italiano accessibile offline.',
    stack: [
      'Electron',
      'React',
      'TypeScript',
      'SQLite',
      'better-sqlite3',
      'Vite',
      'Tailwind CSS',
      'Vitest',
    ],
    media: [
      {
        type: 'image',
        src: 'media/projects/arbiter-desk-04.webp',
        alt: 'Area di lavoro di un torneo in preparazione con le schede Turni, Classifica, Iscritti e Impostazioni.',
        width: 1920,
        height: 1038,
      },
      {
        type: 'image',
        src: 'media/projects/arbiter-desk-03.webp',
        alt: 'Finestra di creazione di un nuovo torneo con formato svizzero, numero di turni e criteri di spareggio.',
        width: 1920,
        height: 1035,
      },
      {
        type: 'image',
        src: 'media/projects/arbiter-desk-02.webp',
        alt: 'Manuale utente di Arbiter Desk aperto sull’indice completo delle sezioni.',
        width: 1920,
        height: 1039,
      },
      {
        type: 'image',
        src: 'media/projects/arbiter-desk-01.webp',
        alt: 'Schermata iniziale di Arbiter Desk con l’elenco dei tornei recenti e i comandi per creare, aprire o importare un torneo.',
        width: 1920,
        height: 1037,
      },
    ],
    links: {
      live: null,
      github: 'https://github.com/grilloandrea/arbiter-desk',
    },
    featured: false,
  },
  {
    slug: 'it-helpdesk',
    title: 'IT Helpdesk',
    category: 'web-app',
    year: 2026,
    summary:
      'Sistema full-stack di ticketing IT e inventario asset, con Clean Architecture, CQRS, autenticazione JWT e frontend Blazor WebAssembly.',
    problem:
      'Le richieste di supporto IT e il parco asset aziendale finiscono tra fogli di calcolo ed email disperse, senza un flusso tracciato per ruoli né uno storico completo delle operazioni.',
    solution:
      'API REST ASP.NET Core con Clean Architecture e CQRS, frontend Blazor WebAssembly con login, registrazione pubblica e refresh token con rotazione. Ticket con stati, priorità, commenti e allegati validati; inventario asset con assegnazioni e transizioni di stato; dashboard KPI, audit trail append-only, gestione utenti Admin e Worker Service per chiusura automatica dei ticket inattivi e riepilogo giornaliero via email. Il progetto dichiara 212 test unitari, 143 test frontend bUnit, 133 test di integrazione PostgreSQL e 11 test E2E Playwright, CI GitHub Actions a quattro job e smoke test documentati. Demo pubblica su Render + Neon: registrati gratuitamente come Utente Base per provare i flussi; dopo lo standby di Render free il primo caricamento può richiedere alcuni secondi. Gli allegati usano storage effimero.',
    stack: [
      '.NET 10',
      'ASP.NET Core Web API',
      'Blazor WebAssembly',
      'EF Core 10',
      'PostgreSQL 18',
      'JWT',
      'xUnit',
      'Playwright',
      'Render',
    ],
    media: [
      {
        type: 'image',
        src: 'media/projects/it-helpdesk-01.webp',
        alt: 'Pagina iniziale di IT Helpdesk con accesso, registrazione e collegamenti a ticket, inventario asset e dashboard.',
        width: 1919,
        height: 1080,
      },
    ],
    links: {
      live: 'https://it-helpdesk-portfolio-2026.onrender.com',
      github: 'https://github.com/grilloandrea/IT-Helpdesk',
    },
    featured: true,
  },
  {
    slug: 'rmp',
    title: 'R.M.P — Mini Digital Asset Management per shooting e-commerce fashion',
    category: 'web-app',
    year: 2026,
    summary:
      'Applicazione full-stack per gestire le foto di una campagna fashion: caricamento multiplo, catalogazione automatica con AI, workflow di approvazione, abbinamento alla Line List ed export CSV.',
    problem:
      'Foto, metadati e informazioni di catalogo restano distribuiti tra cartelle, file Excel e controlli manuali: catalogare gli scatti richiede tempo, gli abbinamenti SKU sono manuali e lo stato di revisione non è chiaro.',
    solution:
      'Un mini-DAM con autenticazione JWT, upload drag & drop multiplo con progress ed errori per singolo file, thumbnail WebP, lettura EXIF e archiviazione privata su Supabase Storage. L’interfaccia Angular offre filtri combinabili per stato, tag e SKU, galleria responsive, scheda dettaglio e aggiornamento automatico delle analisi. L’AI genera tag e descrizioni e-commerce in italiano tramite Gemini, con coda sequenziale, timeout, retry e messaggi di errore specifici. Include importazione Line List .xlsx con matching automatico bidirezionale dello SKU ed export CSV compatibile con Excel. Il deploy è predisposto come servizio unico su Render, con NestJS che serve API e build Angular.',
    stack: [
      'NestJS 12',
      'Angular 22',
      'TypeScript',
      'PostgreSQL Neon',
      'Prisma 7',
      'JWT',
      'Sharp',
      'Google Gemini',
      'Supabase Storage',
      'Render',
    ],
    media: [
      {
        type: 'image',
        src: 'media/projects/rmp-02.webp',
        alt: 'Collezione R.M.P con area di caricamento, filtri per stato e tag, importazione Line List ed export CSV.',
        width: 1920,
        height: 931,
      },
      {
        type: 'image',
        src: 'media/projects/rmp-01.webp',
        alt: 'Schermata di accesso di R.M.P con presentazione del Digital Asset Management.',
        width: 1920,
        height: 1080,
      },
    ],
    links: {
      live: null,
      github: 'https://github.com/grilloandrea/rmp-mini-dam',
    },
    featured: false,
  },
] as const satisfies readonly Project[];
