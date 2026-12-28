import type { Profile } from './types.ts';

export const profile = {
  name: 'Andrea Grillo',
  role: 'Junior Software Developer',
  location: 'Arluno (MI), Italia',
  availability: null,
  bio: [
    'Persona determinata, curiosa e appassionata di tecnologia e programmazione. Mi piace imparare e affrontare sfide complesse, con costanza e attenzione al miglioramento continuo.',
    'Dopo il diploma in Informatica e Telecomunicazioni e il percorso Software Architect Specialist, ho lavorato come Junior Software Developer in Everience. Cerco di crescere nel settore IT mettendo in pratica le competenze, collaborando in team e contribuendo allo sviluppo tecnologico.',
  ],
  skills: [
    {
      id: 'linguaggi-sviluppo',
      title: 'Linguaggi e sviluppo',
      items: [
        'HTML',
        'CSS',
        'JavaScript',
        'Java',
        'React JS',
        'Node JS',
        'Angular',
        'Python',
        'PHP',
      ],
    },
    {
      id: 'dati-progettazione',
      title: 'Dati e progettazione',
      items: [
        'Database relazionali e non',
        'DBMS e SQL',
        'Analisi e progettazione',
        'Diagrammi E-R',
        'Query',
        'Debug e risoluzione problemi',
      ],
    },
    {
      id: 'strumenti-metodo',
      title: 'Strumenti e metodo',
      items: [
        'Office suite',
        'Canva',
        'Pensiero critico',
        'Lavoro in team',
        'Gestione del tempo',
        'Organizzazione delle attività',
      ],
    },
    {
      id: 'lingue',
      title: 'Lingue',
      items: ['Italiano (madrelingua)', 'Inglese B2 (Cambridge English)'],
    },
  ],
  contacts: {
    email: 'andreagrillo23122004@gmail.com',
  },
  socials: {
    github: null,
    linkedin: 'https://www.linkedin.com/in/andrea-grillo-mi/',
  },
  siteUrl: 'https://grilloandrea.github.io/my-portfolio/',
  cvUrl: 'cv/cv.pdf',
} as const satisfies Profile;
