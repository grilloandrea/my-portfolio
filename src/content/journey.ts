import type { JourneyStop } from './types.ts';

export const stops = [
  {
    id: 'hero',
    kind: 'hero',
    navLabel: 'Inizio',
    eyebrow: 'Atlante personale · 2026',
    title: 'Interfacce chiare, anche quando il problema non lo è.',
    intro:
      'Sono Andrea Grillo, Junior Software Developer ad Arluno (MI). Questo atlante raccoglie il mio percorso tra formazione e sviluppo, i progetti reali e i modi per contattarmi.',
    layout: 'left',
    scene: { landmark: 'gate', accent: 'terracotta', seed: 11 },
  },
  {
    id: 'about',
    kind: 'about',
    navLabel: 'Profilo',
    eyebrow: '01 · Chi sono',
    title: 'Metodo prima dell’effetto',
    intro:
      'Parto da curiosità e metodo: studio il problema, sperimento e documento ciò che costruisco. Il percorso tra informatica, architettura del software e sviluppo applicativo mi ha insegnato a unire analisi e pratica.',
    layout: 'right',
    scene: { landmark: 'studio', accent: 'sage', seed: 23 },
    route: { length: 18, turn: 0.8, rise: 0.6 },
  },
  {
    id: 'experience',
    kind: 'experience',
    navLabel: 'Esperienze',
    eyebrow: '02 · Percorso',
    title: 'Imparare costruendo, con cura',
    intro:
      'Dal diploma in Informatica e Telecomunicazioni al percorso Software Architect Specialist, fino all’esperienza come Junior Software Developer in Everience: ogni tappa ha aggiunto strumenti e metodo.',
    layout: 'left',
    scene: { landmark: 'depot', accent: 'ochre', seed: 34 },
    route: { length: 24, turn: -0.9, rise: 0.4 },
  },
  {
    id: 'projects',
    kind: 'projects',
    navLabel: 'Progetti',
    eyebrow: '03 · Lavori scelti',
    title: 'Cose costruite, problemi risolti',
    intro:
      'Tre progetti reali raccontano come ragiono tra interfaccia, dati e servizi: una desktop app offline per tornei di scacchi, un helpdesk IT full-stack e un mini-DAM per campagne fashion.',
    layout: 'right',
    scene: { landmark: 'pavilion', accent: 'terracotta', seed: 41 },
    route: { length: 26, turn: 1.2, rise: -0.4 },
  },
  {
    id: 'contact',
    kind: 'contact',
    navLabel: 'Contatti',
    eyebrow: '04 · Prossima tappa',
    title: 'Da un foglio bianco a qualcosa che funziona',
    intro:
      'Hai un’interfaccia da semplificare o un prodotto da far crescere? Raccontami obiettivi, tempi e persone coinvolte: puoi scrivermi via email, trovarmi su LinkedIn o scaricare il CV.',
    layout: 'left',
    scene: { landmark: 'lookout', accent: 'sky', seed: 53 },
    route: { length: 20, rise: 0.9 },
  },
] as const satisfies readonly JourneyStop[];
