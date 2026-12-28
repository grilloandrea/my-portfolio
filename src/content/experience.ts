import type { Experience } from './types.ts';

export const experiences = [
  {
    id: 'everience-2026',
    role: 'Junior Software Developer',
    company: 'Everience S.p.A.',
    period: '19/01/2026 — 03/07/2026',
    location: 'Rho (MI)',
    summary:
      'Esperienza professionale come Junior Software Developer presso Everience S.p.A. a Rho (MI).',
  },
  {
    id: 'its-angelo-rizzoli-2026',
    role: 'Software Architect Specialist',
    company: 'ITS Academy Angelo Rizzoli',
    period: '18/10/2024 — 16/07/2026',
    location: 'Milano',
    summary:
      'Percorso di specializzazione in architettura del software presso ITS Academy Angelo Rizzoli.',
  },
  {
    id: 'iis-alessandrini-mainardi-2024',
    role: 'Diploma Informatica e Telecomunicazioni',
    company: 'IIS Alessandrini Mainardi',
    period: '2018 — 2024',
    location: 'Vittuone (MI)',
    summary: 'Diploma di istruzione secondaria superiore in Informatica e Telecomunicazioni.',
  },
] as const satisfies readonly Experience[];
