import type { ScrollJourney } from '../scroll/ScrollJourney.ts';

export interface ScrollProgressHandle {
  /** Aggiorna la barra con un valore 0..1 (clampato). */
  set(progress: number): void;
  dispose(): void;
}

const TRACK_CLASS = 'scroll-progress';
const BAR_CLASS = 'scroll-progress__bar';
const HEAD_CLASS = 'scroll-progress__head';

/**
 * Barra sottile di avanzamento del documento, iniettata nell'header come
 * miglioramento progressivo. È decorativa (`aria-hidden`) e segue lo scroll reale:
 * nessuna transizione, nessun ritardo rispetto alla pagina. La punta ocra
 * (`.scroll-progress__head`) si muove con lo stesso valore via `--scroll-progress`,
 * solo con transform.
 */
export function initScrollProgress(
  journey: ScrollJourney,
  doc: Document = document,
): ScrollProgressHandle {
  const header = doc.querySelector<HTMLElement>('[data-site-header]');
  const bar = doc.createElement('span');
  bar.className = BAR_CLASS;
  const head = doc.createElement('span');
  head.className = HEAD_CLASS;

  let track: HTMLDivElement | null = null;
  let lastValue = Number.NaN;
  let disposed = false;

  const set = (progress: number): void => {
    if (disposed) {
      return;
    }
    const value = Number.isFinite(progress) ? Math.min(1, Math.max(0, progress)) : 0;
    const rounded = Math.round(value * 10000) / 10000;
    if (rounded === lastValue) {
      return;
    }
    lastValue = rounded;
    bar.style.transform = `scaleX(${rounded})`;
    track?.style.setProperty('--scroll-progress', String(rounded));
  };

  if (header) {
    track = doc.createElement('div');
    track.className = TRACK_CLASS;
    track.dataset.scrollProgress = '';
    track.setAttribute('aria-hidden', 'true');
    track.append(bar, head);
    header.append(track);
  }

  const unsubscribe = journey.subscribe((snapshot) => {
    set(snapshot.progress);
  });

  return {
    set,
    dispose(): void {
      if (disposed) {
        return;
      }
      disposed = true;
      unsubscribe();
      track?.remove();
      track = null;
    },
  };
}
