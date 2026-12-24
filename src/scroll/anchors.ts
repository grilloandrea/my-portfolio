/**
 * Mappatura pura tra posizione di scroll del documento e avanzamento della curva.
 * Nessun accesso a DOM o Three.js: le misure arrivano da `ScrollJourney` (o dai test).
 */

/** Tolleranza (px) per riconoscere l'ancora attiva nonostante arrotondamenti sub-pixel. */
export const ACTIVE_ANCHOR_TOLERANCE = 1;

export interface AnchorMeasurement {
  readonly id: string;
  /** Coordinata documento (px) del bordo superiore della sezione: `rect.top + scrollY`. */
  readonly top: number;
  /** `scroll-margin-top` calcolato (px): lo stesso scarto usato dal browser nelle ancore. */
  readonly scrollMarginTop: number;
  /** Progresso ad arco della tappa (0..1). */
  readonly progress: number;
}

export interface AnchorLayout {
  /** ID delle tappe, nello stesso ordine delle sezioni. */
  readonly ids: readonly string[];
  /**
   * Posizioni di scroll (px) delle ancore, clampate a `[0, maxScroll]` e non decrescenti.
   * Con una sola tappa contiene anche l'ancora terminale di fine pagina.
   */
  readonly scrollY: readonly number[];
  /** Progressi u (0..1) corrispondenti a `scrollY`, non decrescenti. */
  readonly progress: readonly number[];
  readonly maxScroll: number;
}

function finiteOr(value: number, fallback: number): number {
  return Number.isFinite(value) ? value : fallback;
}

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}

/** Indice più a destra con `positions[index] <= value` (entro `limit`), oppure -1. */
function findRightmostAtOrBefore(
  positions: readonly number[],
  value: number,
  limit: number = positions.length,
): number {
  let low = 0;
  let high = Math.min(limit, positions.length) - 1;
  let found = -1;
  while (low <= high) {
    const middle = (low + high) >> 1;
    const candidate = positions[middle] ?? 0;
    if (candidate <= value) {
      found = middle;
      low = middle + 1;
    } else {
      high = middle - 1;
    }
  }
  return found;
}

/** Scroll massimo del documento (px), mai negativo. */
export function computeMaxScroll(scrollHeight: number, viewportHeight: number): number {
  const height = Math.max(0, finiteOr(scrollHeight, 0));
  const viewport = Math.max(0, finiteOr(viewportHeight, 0));
  return Math.max(0, height - viewport);
}

/**
 * Costruisce le ancore clampate e monotone a partire dalle misure delle sezioni.
 * Le ancore oltre il fondo pagina collassano su `maxScroll` (tipico su mobile per l'ultima
 * tappa); progressi o misure non validi non producono mai NaN.
 */
export function createAnchorLayout(
  measurements: readonly AnchorMeasurement[],
  rawMaxScroll: number,
): AnchorLayout {
  const maxScroll = Math.max(0, finiteOr(rawMaxScroll, 0));
  const ids: string[] = [];
  const scrollY: number[] = [];
  const progress: number[] = [];
  const count = measurements.length;

  if (count === 0) {
    return { ids, scrollY, progress, maxScroll };
  }

  let previousScroll = 0;
  let previousProgress = 0;

  measurements.forEach((measurement, index) => {
    ids.push(measurement.id);

    const top = finiteOr(measurement.top, 0);
    const margin = finiteOr(measurement.scrollMarginTop, 0);
    const clamped = Math.min(maxScroll, Math.max(0, top - margin));
    const scroll = index === 0 ? clamped : Math.max(previousScroll, clamped);

    const fallbackProgress = count > 1 ? index / (count - 1) : 0;
    const rawProgress = clamp01(finiteOr(measurement.progress, fallbackProgress));
    const u = index === 0 ? rawProgress : Math.max(previousProgress, rawProgress);

    scrollY.push(scroll);
    progress.push(u);
    previousScroll = scroll;
    previousProgress = u;
  });

  // Con una sola tappa non esiste un'ancora successiva: il fondo pagina chiude il percorso a u = 1.
  if (count === 1) {
    scrollY.push(Math.max(previousScroll, maxScroll));
    progress.push(1);
  }

  return { ids, scrollY, progress, maxScroll };
}

/** Posizione di scroll (px) dell'ancora con quell'ID, se presente. */
export function anchorScrollFor(layout: AnchorLayout, id: string): number | undefined {
  const index = layout.ids.indexOf(id);
  if (index < 0) {
    return undefined;
  }
  return layout.scrollY[index];
}

/**
 * Converte lo scroll reale in avanzamento di curva (0..1) con interpolazione lineare
 * a tratti tra le ancore: fuori intervallo restano il primo e l'ultimo progresso.
 */
export function mapScrollToU(layout: AnchorLayout, scrollY: number): number {
  const positions = layout.scrollY;
  const count = positions.length;
  if (count === 0) {
    return 0;
  }

  const scroll = finiteOr(scrollY, 0);
  const first = positions[0] ?? 0;
  const last = positions[count - 1] ?? 0;
  const firstU = layout.progress[0] ?? 0;
  const lastU = layout.progress[count - 1] ?? 0;

  if (scroll <= first) {
    return firstU;
  }
  if (scroll >= last) {
    return lastU;
  }

  const index = findRightmostAtOrBefore(positions, scroll);
  if (index < 0) {
    return firstU;
  }
  if (index >= count - 1) {
    return lastU;
  }

  const start = positions[index] ?? 0;
  const end = positions[index + 1] ?? start;
  const span = end - start;
  const from = layout.progress[index] ?? firstU;
  const to = layout.progress[index + 1] ?? from;
  if (span <= 0) {
    return from;
  }

  const t = clamp01((scroll - start) / span);
  return clamp01(from + (to - from) * t);
}

/**
 * Indice della tappa attiva secondo lo scroll reale: l'ultima ancora raggiunta
 * (con tolleranza di 1 px). Non dipende dallo smorzamento del DriveSource.
 */
export function findActiveAnchorIndex(layout: AnchorLayout, scrollY: number): number {
  const count = layout.ids.length;
  if (count === 0) {
    return 0;
  }
  const scroll = finiteOr(scrollY, 0) + ACTIVE_ANCHOR_TOLERANCE;
  const found = findRightmostAtOrBefore(layout.scrollY, scroll, count);
  return found < 0 ? 0 : Math.min(count - 1, found);
}

/** ID della tappa attiva secondo lo scroll reale (stringa vuota se non ci sono tappe). */
export function activeAnchorId(layout: AnchorLayout, scrollY: number): string {
  return layout.ids[findActiveAnchorIndex(layout, scrollY)] ?? '';
}
