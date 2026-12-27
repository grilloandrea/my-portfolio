export interface MotionOptions {
  readonly doc?: Document;
  readonly win?: Window;
}

export interface MotionHandle {
  /** Preferenza reduced motion corrente (aggiornata anche a runtime). */
  readonly reduced: boolean;
  dispose(): void;
}

const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';
const REVEAL_SELECTOR = '[data-reveal]';
const REVEAL_ROOT_MARGIN = '0px 0px -8% 0px';
const REVEAL_THRESHOLD = 0.12;
/** Quota di viewport sotto la quale un blocco è già "in scena" al caricamento. */
const REVEAL_VIEWPORT_RATIO = 0.92;
const DOCUMENT_POSITION_FOLLOWING = 4;

const REVEAL_DEFAULTS = {
  duration: 460,
  distance: 20,
  stagger: 60,
  easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
  maxSteps: 4,
} as const;

interface RevealTokens {
  readonly duration: number;
  readonly distance: number;
  readonly easing: string;
  readonly stagger: number;
}

/** Converte un tempo CSS (`ms`/`s`) in millisecondi; valore non valido → fallback. */
export function parseCssTime(value: string | null | undefined, fallbackMs: number): number {
  const text = (value ?? '').trim().toLowerCase();
  const match = /^(\d+(?:\.\d+)?)(ms|s)$/.exec(text);
  if (!match) {
    return fallbackMs;
  }
  const amount = Number(match[1]);
  if (!Number.isFinite(amount)) {
    return fallbackMs;
  }
  return match[2] === 's' ? amount * 1000 : amount;
}

/** Converte una lunghezza CSS (`px`/`rem`/`em`) in pixel; valore non valido → fallback. */
export function parseCssLength(
  value: string | null | undefined,
  rootFontSize: number,
  fallbackPx: number,
): number {
  const text = (value ?? '').trim().toLowerCase();
  const match = /^(-?\d+(?:\.\d+)?)(px|rem|em)$/.exec(text);
  if (!match) {
    return fallbackPx;
  }
  const amount = Number(match[1]);
  if (!Number.isFinite(amount)) {
    return fallbackPx;
  }
  const base = Number.isFinite(rootFontSize) && rootFontSize > 0 ? rootFontSize : 16;
  return match[2] === 'px' ? amount : amount * base;
}

/** Ritardo di stagger per ordine nel gruppo, con tetto di passi per non accumulare attese. */
export function revealDelay(order: number, staggerMs: number, maxSteps: number = 4): number {
  const safeOrder = Number.isFinite(order) ? Math.max(0, Math.floor(order)) : 0;
  const safeStagger = Number.isFinite(staggerMs) ? Math.max(0, staggerMs) : 0;
  const safeSteps = Number.isFinite(maxSteps) ? Math.max(0, Math.floor(maxSteps)) : 0;
  return Math.min(safeOrder, safeSteps) * safeStagger;
}

function readRevealTokens(win: Window, root: HTMLElement): RevealTokens {
  const styles = win.getComputedStyle(root);
  const rootFontSize = Number.parseFloat(styles.fontSize);
  const easing = styles.getPropertyValue('--ease-out-expo').trim();
  return {
    duration: parseCssTime(styles.getPropertyValue('--duration-reveal'), REVEAL_DEFAULTS.duration),
    distance: parseCssLength(
      styles.getPropertyValue('--reveal-distance'),
      Number.isFinite(rootFontSize) ? rootFontSize : 16,
      REVEAL_DEFAULTS.distance,
    ),
    stagger: parseCssTime(styles.getPropertyValue('--reveal-stagger'), REVEAL_DEFAULTS.stagger),
    easing: easing === '' ? REVEAL_DEFAULTS.easing : easing,
  };
}

function compareDocumentOrder(a: HTMLElement, b: HTMLElement): number {
  if (a === b) {
    return 0;
  }
  return (a.compareDocumentPosition(b) & DOCUMENT_POSITION_FOLLOWING) !== 0 ? -1 : 1;
}

/**
 * Movimento progressivo della UI (#10):
 * - riflette `prefers-reduced-motion` in `html[data-motion]` e ascolta i cambi live;
 * - reveal una tantum con IntersectionObserver + WAAPI (opacità + ≤20px, stagger breve):
 *   lo stato nascosto esiste solo con JS attivo e preferenza "full", quindi senza JS,
 *   con `animate` assente o in reduced motion i contenuti restano subito visibili;
 * - nessuna funzione dipende da `animationend`: al cambio preferenza le animazioni
 *   in corso vengono annullate e i blocchi restano nello stato naturale.
 * Scroll, Lenis, scena, polvere e inerzia leggono la stessa preferenza da ScrollJourney.
 */
export function initMotion(options: MotionOptions = {}): MotionHandle {
  const doc = options.doc ?? document;
  const win = options.win ?? doc.defaultView ?? window;
  const root = doc.documentElement;
  const query = typeof win.matchMedia === 'function' ? win.matchMedia(REDUCED_MOTION_QUERY) : null;
  const revealElements = Array.from(doc.querySelectorAll<HTMLElement>(REVEAL_SELECTOR));
  const animations = new Set<Animation>();
  const seen = new WeakSet<HTMLElement>();

  let observer: IntersectionObserver | null = null;
  let reduced = query?.matches ?? false;
  let disposed = false;

  const cancelAnimations = (): void => {
    for (const animation of Array.from(animations)) {
      animation.cancel();
    }
    animations.clear();
  };

  const animateIn = (element: HTMLElement, tokens: RevealTokens, delay: number): void => {
    if (typeof element.animate !== 'function') {
      return;
    }
    const animation = element.animate(
      [
        { opacity: 0, transform: `translate3d(0, ${tokens.distance}px, 0)` },
        { opacity: 1, transform: 'translate3d(0, 0, 0)' },
      ],
      { duration: tokens.duration, delay, easing: tokens.easing, fill: 'backwards' },
    );
    animations.add(animation);
    const release = (): void => {
      animations.delete(animation);
    };
    animation.addEventListener('finish', release, { once: true });
    animation.addEventListener('cancel', release, { once: true });
  };

  const revealBatch = (
    batch: readonly HTMLElement[],
    tokens: RevealTokens,
    animate: boolean,
  ): void => {
    if (disposed) {
      return;
    }
    batch.forEach((element, index) => {
      seen.add(element);
      element.dataset.revealState = 'shown';
      if (!animate || reduced) {
        return;
      }
      animateIn(element, tokens, revealDelay(index, tokens.stagger, REVEAL_DEFAULTS.maxSteps));
    });
  };

  const armReveal = (animateInView: boolean): void => {
    observer?.disconnect();
    observer = null;
    if (disposed || reduced) {
      return;
    }

    const tokens = readRevealTokens(win, root);
    const viewportHeight = win.innerHeight || root.clientHeight || 0;
    const cutoff = viewportHeight * REVEAL_VIEWPORT_RATIO;
    const inView: HTMLElement[] = [];
    const pending: HTMLElement[] = [];

    for (const element of revealElements) {
      if (seen.has(element) || !element.isConnected) {
        continue;
      }
      const rect = element.getBoundingClientRect();
      if (rect.bottom <= 0) {
        // Già oltre la piega (reload a metà pagina): visibile senza animazione.
        seen.add(element);
        element.dataset.revealState = 'shown';
      } else if (rect.top <= cutoff) {
        inView.push(element);
      } else {
        element.dataset.revealState = 'pending';
        pending.push(element);
      }
    }

    revealBatch(inView, tokens, animateInView);

    if (pending.length === 0) {
      return;
    }
    if (typeof IntersectionObserver !== 'function') {
      revealBatch(pending, tokens, false);
      return;
    }

    const current = new IntersectionObserver(
      (entries: readonly IntersectionObserverEntry[]) => {
        if (disposed || reduced) {
          return;
        }
        const batch: HTMLElement[] = [];
        for (const entry of entries) {
          if (!entry.isIntersecting) {
            continue;
          }
          current.unobserve(entry.target);
          const element = entry.target as HTMLElement;
          if (!seen.has(element)) {
            batch.push(element);
          }
        }
        if (batch.length === 0) {
          return;
        }
        batch.sort(compareDocumentOrder);
        revealBatch(batch, readRevealTokens(win, root), true);
      },
      {
        root: null,
        rootMargin: REVEAL_ROOT_MARGIN,
        threshold: REVEAL_THRESHOLD,
      },
    );
    for (const element of pending) {
      current.observe(element);
    }
    observer = current;
  };

  const applyPreference = (nextReduced: boolean, initial = false): void => {
    reduced = nextReduced;
    root.dataset.motion = reduced ? 'reduced' : 'full';
    if (reduced) {
      observer?.disconnect();
      observer = null;
      cancelAnimations();
      for (const element of revealElements) {
        if (!seen.has(element)) {
          element.dataset.revealState = 'shown';
        }
      }
      return;
    }
    // Da reduced a full: i blocchi già visibili non si nascondono; i prossimi
    // sotto la piega tornano in attesa di reveal.
    armReveal(initial);
  };

  const onPreferenceChange = (event: MediaQueryListEvent): void => {
    if (disposed || event.matches === reduced) {
      return;
    }
    applyPreference(event.matches);
  };

  query?.addEventListener('change', onPreferenceChange);
  applyPreference(reduced, true);

  return {
    get reduced(): boolean {
      return reduced;
    },
    dispose(): void {
      if (disposed) {
        return;
      }
      disposed = true;
      query?.removeEventListener('change', onPreferenceChange);
      observer?.disconnect();
      observer = null;
      cancelAnimations();
      for (const element of revealElements) {
        delete element.dataset.revealState;
      }
      delete root.dataset.motion;
    },
  };
}
