import type { JourneyStop } from './types.ts';

export const stops = [
  {
    id: 'hero',
    kind: 'hero',
    navLabel: 'Inizio',
    eyebrow: 'Atlante personale · 2026',
    title: 'Interfacce chiare, anche quando il problema non lo è.',
    intro:
      'Sono Andrea Rossi, front-end developer e progettista di interfacce a Bologna. Questo atlante raccoglie il mio percorso, i lavori scelti e il modo in cui trasformo problemi complessi in prodotti leggibili.',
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
      'Parto dalle persone e dai loro compiti: mappo il problema, tolgo passaggi inutili e solo allora scelgo linguaggio visivo e tecnologia. Il risultato sono interfacce sobrie, accessibili e facili da mantenere.',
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
      'Dalle campagne per il terzo settore alle dashboard di logistica, fino ai design system per i servizi pubblici: ogni tappa ha aggiunto un metodo, non solo una voce al curriculum.',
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
      'Una selezione di progetti personali racconta come ragiono tra interfaccia, dati e movimento. Ogni scheda parte da un problema concreto, non da una vetrina di funzionalità.',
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
      'Hai un’interfaccia da semplificare o un prodotto da far crescere? Raccontami obiettivi, tempi e persone coinvolte: i canali diretti saranno attivi qui appena disponibili.',
    layout: 'left',
    scene: { landmark: 'lookout', accent: 'sky', seed: 53 },
    route: { length: 20, rise: 0.9 },
  },
] as const satisfies readonly JourneyStop[];
