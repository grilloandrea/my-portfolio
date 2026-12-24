import type { Profile } from './types.ts';

export const profile = {
  name: 'Andrea Rossi',
  role: 'Front-end developer e progettista di interfacce',
  location: 'Bologna, Italia',
  availability: 'Disponibile per collaborazioni ibride o da remoto',
  bio: [
    'Progetto e sviluppo interfacce web dal 2021, muovendomi tra design e codice. Mi piace partire dalle persone e dai loro compiti: prima capisco dove si perdono, poi tolgo attrito.',
    'Negli ultimi anni mi sono concentrato su design system, accessibilità e prestazioni, senza perdere di vista il tono editoriale di un prodotto. Lavoro bene in team piccoli, dove si decide in fretta e si documenta ciò che si costruisce.',
  ],
  skills: [
    {
      id: 'interfacce',
      title: 'Interfacce e front-end',
      items: ['HTML semantico', 'CSS moderno e layout responsivo', 'TypeScript', 'React', 'Vite'],
    },
    {
      id: 'design-system',
      title: 'Design system e accessibilità',
      items: ['Design token', 'Componenti riutilizzabili', 'WCAG 2.2', 'Test da tastiera', 'Figma'],
    },
    {
      id: 'qualita',
      title: 'Qualità e strumenti',
      items: [
        'Vitest',
        'Playwright',
        'Git e GitHub Actions',
        'Web performance',
        'Revisione del codice',
      ],
    },
  ],
  contacts: {
    email: null,
  },
  socials: {
    github: null,
    linkedin: null,
  },
  siteUrl: null,
  cvUrl: null,
} as const satisfies Profile;
