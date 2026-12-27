import Lenis from 'lenis';
import {
  activeAnchorId,
  anchorScrollFor,
  computeMaxScroll,
  createAnchorLayout,
  findActiveAnchorIndex,
  mapScrollToU,
  type AnchorLayout,
  type AnchorMeasurement,
} from './anchors.ts';

/** Primo frame dopo una pausa: ~60 fps, senza salti dopo tab nascosto o idle. */
const FRAME_FALLBACK = 1 / 60;
const MAX_FRAME_DELTA = 0.05;
const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';
const LENIS_LERP = 0.09;
const SCROLL_DURATION_MIN = 0.62;
const SCROLL_DURATION_MAX = 1.15;
const SCROLL_DURATION_SPAN = 0.55;

export interface ScrollStopRef {
  readonly id: string;
}

export interface ScrollJourneyOptions {
  /** Tappe in ordine di documento: gli ID devono corrispondere alle sezioni `[data-stop]`. */
  readonly stops: readonly ScrollStopRef[];
  /** Override per test/debug: forza la preferenza reduced motion. */
  readonly reducedMotion?: boolean;
  /** `false` disattiva Lenis e usa solo lo scroll nativo (test/debug). */
  readonly smooth?: boolean;
}

export interface ScrollSnapshot {
  /** Scroll reale clampato in `[0, maxScroll]` (px). */
  readonly scrollY: number;
  readonly maxScroll: number;
  /** Avanzamento del documento (0..1) per la UI, calcolato sullo scroll reale. */
  readonly progress: number;
  /** Progresso di curva mappato dalle ancore (0..1), non smorzato. */
  readonly targetU: number;
  readonly activeId: string;
  readonly activeIndex: number;
}

export type ScrollListener = (snapshot: ScrollSnapshot) => void;

/** Listener del loop RAF unico: restituisce `true` per chiedere altri frame. */
export type ScrollFrameListener = (deltaSeconds: number) => boolean | void;

export interface ScrollToOptions {
  /** Salta senza animazione (oltre che in reduced motion o senza Lenis). */
  readonly immediate?: boolean;
}

const easeInOutCubic = (t: number): number =>
  t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

/**
 * Motore di scroll del documento: misura le ancore reali delle sezioni, le mappa
 * sugli `u` della curva, gestisce Lenis e l'unico loop RAF (condiviso con la scena).
 *
 * - L'UI (navigazione, barra) legge lo snapshot dallo scroll reale, mai smorzato.
 * - Lo smorzamento del movimento 3D vive solo in `ScrollDriveSource`.
 * - Touch e tastiera restano nativi; in `prefers-reduced-motion` Lenis non viene creato.
 */
export class ScrollJourney {
  private readonly win: Window;
  private readonly doc: Document;
  private readonly stopIds: readonly string[];
  private readonly stopProgress: number[];
  private readonly listeners = new Set<ScrollListener>();
  private readonly frameListeners = new Set<ScrollFrameListener>();
  private readonly cleanups: Array<() => void> = [];
  private readonly motionQuery: MediaQueryList | null;
  private readonly forceNative: boolean;
  private readonly hasReducedOverride: boolean;

  private layout: AnchorLayout;
  private syncedLayout: AnchorLayout | null = null;
  private snapshot: ScrollSnapshot;
  private lenis: Lenis | null = null;
  private lenisOff: (() => void) | null = null;
  private rafId: number | null = null;
  private lastTickTime: number | null = null;
  private inTick = false;
  private wantNextFrame = false;
  private hidden: boolean;
  private disposed = false;
  private reduced: boolean;
  private locked = false;

  constructor(options: ScrollJourneyOptions) {
    this.win = window;
    this.doc = window.document;
    this.stopIds = options.stops.map((stop) => stop.id);
    const steps = Math.max(1, this.stopIds.length - 1);
    this.stopProgress = this.stopIds.map((_, index) =>
      this.stopIds.length > 1 ? index / steps : 0,
    );
    this.motionQuery =
      typeof this.win.matchMedia === 'function' ? this.win.matchMedia(REDUCED_MOTION_QUERY) : null;
    this.hasReducedOverride = options.reducedMotion !== undefined;
    this.reduced = options.reducedMotion ?? this.motionQuery?.matches ?? false;
    this.forceNative = options.smooth === false;
    this.hidden = this.doc.hidden;

    this.layout = this.measureLayout();
    this.snapshot = this.buildSnapshot(this.layout);
    this.syncedLayout = this.layout;

    if (!this.reduced && !this.forceNative) {
      this.enableLenis();
    }
    this.bindEvents();
  }

  /** Preferenza reduced motion attiva: niente Lenis, niente inerzia 3D. */
  get reducedMotion(): boolean {
    return this.reduced;
  }

  getSnapshot(): ScrollSnapshot {
    return this.snapshot;
  }

  /** Progresso di curva (0..1) dallo scroll reale, senza smorzamento. */
  get targetU(): number {
    return this.snapshot.targetU;
  }

  subscribe(listener: ScrollListener): () => void {
    this.listeners.add(listener);
    listener(this.snapshot);
    return () => {
      this.listeners.delete(listener);
    };
  }

  /** Registra un consumatore del loop RAF unico; restituisce la funzione di rimozione. */
  addFrameListener(listener: ScrollFrameListener): () => void {
    this.frameListeners.add(listener);
    return () => {
      this.frameListeners.delete(listener);
    };
  }

  /**
   * Aggiorna i progressi di curva delle tappe (da `route.stops`).
   * Prima della scena resta il fallback uniforme, usato solo dal DriveSource una volta montato.
   */
  setStopProgress(progress: readonly number[]): void {
    if (this.disposed) {
      return;
    }
    this.stopIds.forEach((_, index) => {
      const value = progress[index];
      if (value !== undefined && Number.isFinite(value)) {
        this.stopProgress[index] = Math.min(1, Math.max(0, value));
      }
    });
    this.refresh();
  }

  /** Blocca scroll del documento e Lenis (dialoghi modali); `false` riattiva tutto. */
  setScrollLocked(locked: boolean): void {
    if (this.disposed || this.locked === locked) {
      return;
    }
    const docEl = this.doc.documentElement;

    if (locked) {
      const scrollbar = Math.max(0, this.win.innerWidth - docEl.clientWidth);
      docEl.style.setProperty('--scroll-lock-compensation', `${scrollbar}px`);
      if (scrollbar > 0) {
        docEl.style.paddingRight = `${scrollbar}px`;
      }
      this.locked = true;
      docEl.classList.add('is-scroll-locked');
      this.lenis?.stop();
      return;
    }

    this.locked = false;
    this.releaseScrollLock();
    this.lenis?.start();
    this.refresh();
    this.wake();
  }

  private releaseScrollLock(): void {
    const docEl = this.doc.documentElement;
    docEl.classList.remove('is-scroll-locked');
    docEl.style.removeProperty('--scroll-lock-compensation');
    docEl.style.paddingRight = '';
  }

  /** Ricalcola ancore e limiti (resize, font, contenuto) e riallinea lo snapshot. */
  refresh(): void {
    if (this.disposed) {
      return;
    }
    this.layout = this.measureLayout();
    if (this.lenis && this.lenis.isScrolling !== 'smooth') {
      // Riallinea i limiti di Lenis senza interrompere un'animazione in corso.
      this.lenis.resize();
    }
    this.sync();
  }

  /** Scorre all'ancora `id` (tappa o elemento con quell'ID). Restituisce false se non esiste. */
  scrollToAnchor(id: string, options: ScrollToOptions = {}): boolean {
    if (this.disposed) {
      return false;
    }
    this.refresh();
    const target = this.resolveAnchorTarget(id);
    if (target === null) {
      return false;
    }
    this.scrollToY(target, options);
    return true;
  }

  /** Scorre a una coordinata documento (px), con Lenis se attivo o in modo istantaneo. */
  scrollToY(target: number, options: ScrollToOptions = {}): void {
    if (this.disposed || this.locked) {
      return;
    }
    const top = Math.min(this.layout.maxScroll, Math.max(0, Number.isFinite(target) ? target : 0));
    const immediate = options.immediate === true || this.reduced || !this.lenis;

    if (this.lenis) {
      if (immediate) {
        this.lenis.scrollTo(top, { immediate: true });
      } else {
        const distance = Math.abs(top - this.readScrollY());
        const ratio = this.layout.maxScroll > 0 ? distance / this.layout.maxScroll : 0;
        const duration = Math.min(
          SCROLL_DURATION_MAX,
          Math.max(SCROLL_DURATION_MIN, SCROLL_DURATION_MIN + ratio * SCROLL_DURATION_SPAN),
        );
        this.lenis.scrollTo(top, { duration, easing: easeInOutCubic });
        this.wake();
      }
    } else {
      this.win.scrollTo({ top, left: 0, behavior: 'instant' });
    }

    this.sync();
    this.wake();
  }

  dispose(): void {
    if (this.disposed) {
      return;
    }
    this.disposed = true;
    if (this.rafId !== null) {
      this.win.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.lastTickTime = null;
    this.wantNextFrame = false;
    this.listeners.clear();
    this.frameListeners.clear();
    this.locked = false;
    this.releaseScrollLock();
    this.disableLenis();
    for (let index = this.cleanups.length - 1; index >= 0; index -= 1) {
      this.cleanups[index]?.();
    }
    this.cleanups.length = 0;
  }

  private defer(cleanup: () => void): void {
    this.cleanups.push(cleanup);
  }

  private readScrollY(): number {
    const value = this.win.scrollY;
    return Number.isFinite(value) ? value : 0;
  }

  private readMaxScroll(): number {
    const docEl = this.doc.documentElement;
    const body = this.doc.body;
    const scrollHeight = Math.max(docEl.scrollHeight, body ? body.scrollHeight : 0);
    const viewportHeight = Math.max(0, this.win.innerHeight || docEl.clientHeight || 0);
    return computeMaxScroll(scrollHeight, viewportHeight);
  }

  private measureLayout(): AnchorLayout {
    const scrollY = this.readScrollY();
    const measurements: AnchorMeasurement[] = [];

    this.stopIds.forEach((id, index) => {
      const element = this.doc.getElementById(id);
      if (!element) {
        return;
      }
      const rect = element.getBoundingClientRect();
      const style = this.win.getComputedStyle(element);
      const margin = Number.parseFloat(style.scrollMarginTop);
      measurements.push({
        id,
        top: rect.top + scrollY,
        scrollMarginTop: Number.isFinite(margin) ? margin : 0,
        progress: this.stopProgress[index] ?? 0,
      });
    });

    return createAnchorLayout(measurements, this.readMaxScroll());
  }

  private buildSnapshot(layout: AnchorLayout): ScrollSnapshot {
    const scrollY = Math.min(layout.maxScroll, Math.max(0, this.readScrollY()));
    const progress =
      layout.maxScroll > 0 ? Math.min(1, Math.max(0, scrollY / layout.maxScroll)) : 0;
    return {
      scrollY,
      maxScroll: layout.maxScroll,
      progress,
      targetU: mapScrollToU(layout, scrollY),
      activeId: activeAnchorId(layout, scrollY),
      activeIndex: findActiveAnchorIndex(layout, scrollY),
    };
  }

  private resolveAnchorTarget(id: string): number | null {
    const anchor = anchorScrollFor(this.layout, id);
    if (anchor !== undefined) {
      return anchor;
    }
    const element = this.doc.getElementById(id);
    if (!element) {
      return null;
    }
    const rect = element.getBoundingClientRect();
    const style = this.win.getComputedStyle(element);
    const margin = Number.parseFloat(style.scrollMarginTop);
    const top = rect.top + this.readScrollY() - (Number.isFinite(margin) ? margin : 0);
    return Math.min(this.layout.maxScroll, Math.max(0, top));
  }

  private sync(): void {
    if (this.disposed) {
      return;
    }
    const layout = this.layout;
    const previous = this.snapshot;
    const scrollY = Math.min(layout.maxScroll, Math.max(0, this.readScrollY()));
    // Hot path: se layout e scroll non sono cambiati non si alloca né si ricalcola nulla.
    if (layout === this.syncedLayout && scrollY === previous.scrollY) {
      return;
    }
    const maxScroll = layout.maxScroll;
    const progress = maxScroll > 0 ? Math.min(1, Math.max(0, scrollY / maxScroll)) : 0;
    const targetU = mapScrollToU(layout, scrollY);
    const activeIndex = findActiveAnchorIndex(layout, scrollY);
    const activeId = layout.ids[activeIndex] ?? '';
    if (
      previous.scrollY === scrollY &&
      previous.maxScroll === maxScroll &&
      previous.progress === progress &&
      previous.targetU === targetU &&
      previous.activeId === activeId &&
      previous.activeIndex === activeIndex
    ) {
      this.syncedLayout = layout;
      return;
    }

    this.syncedLayout = layout;
    const next: ScrollSnapshot = { scrollY, maxScroll, progress, targetU, activeId, activeIndex };
    this.snapshot = next;
    for (const listener of this.listeners) {
      if (this.disposed) {
        return;
      }
      listener(next);
    }
    if (previous.targetU !== next.targetU) {
      this.wake();
    }
  }

  private enableLenis(): void {
    if (this.lenis || this.disposed) {
      return;
    }
    const lenis = new Lenis({
      autoRaf: false,
      anchors: false,
      smoothWheel: true,
      syncTouch: false,
      smoothKeyboard: false,
      respectReducedMotion: true,
      lerp: LENIS_LERP,
      autoResize: true,
    });
    this.lenis = lenis;
    this.lenisOff = lenis.on('scroll', this.handleLenisScroll);
    if (this.locked) {
      lenis.stop();
    }
  }

  private disableLenis(): void {
    if (!this.lenis) {
      return;
    }
    this.lenisOff?.();
    this.lenisOff = null;
    this.lenis.destroy();
    this.lenis = null;
  }

  private readonly handleLenisScroll = (): void => {
    this.sync();
    if (this.lenis?.isScrolling === 'smooth') {
      this.wake();
    }
  };

  private bindEvents(): void {
    const win = this.win;
    const doc = this.doc;

    const onResize = (): void => {
      this.refresh();
    };
    win.addEventListener('resize', onResize, { passive: true });
    this.defer(() => win.removeEventListener('resize', onResize));

    const onScroll = (): void => {
      this.sync();
      this.wake();
    };
    win.addEventListener('scroll', onScroll, { passive: true });
    this.defer(() => win.removeEventListener('scroll', onScroll));

    // Sveglia il loop al primo input del wheel: Lenis anima nei tick successivi.
    const onWheel = (): void => {
      this.wake();
    };
    win.addEventListener('wheel', onWheel, { passive: true });
    this.defer(() => win.removeEventListener('wheel', onWheel));

    const onVisibility = (): void => {
      this.handleVisibility();
    };
    doc.addEventListener('visibilitychange', onVisibility);
    this.defer(() => doc.removeEventListener('visibilitychange', onVisibility));

    const onHistory = (): void => {
      this.handleHistoryNavigation();
    };
    win.addEventListener('popstate', onHistory);
    win.addEventListener('hashchange', onHistory);
    this.defer(() => {
      win.removeEventListener('popstate', onHistory);
      win.removeEventListener('hashchange', onHistory);
    });

    const onFonts = (): void => {
      this.refresh();
    };
    const fonts = doc.fonts;
    if (fonts) {
      fonts.addEventListener('loadingdone', onFonts);
      this.defer(() => fonts.removeEventListener('loadingdone', onFonts));
      let cancelled = false;
      fonts.ready
        .then(() => {
          if (!cancelled) {
            this.refresh();
          }
        })
        .catch(() => {
          // Font non disponibili: restano le ancore misurate.
        });
      this.defer(() => {
        cancelled = true;
      });
    }

    const onLoad = (): void => {
      this.refresh();
    };
    if (doc.readyState !== 'complete') {
      win.addEventListener('load', onLoad, { once: true });
      this.defer(() => win.removeEventListener('load', onLoad));
    }

    if (typeof ResizeObserver === 'function') {
      const observer = new ResizeObserver(() => {
        this.refresh();
      });
      if (doc.body) {
        observer.observe(doc.body);
      }
      for (const id of this.stopIds) {
        const element = doc.getElementById(id);
        if (element) {
          observer.observe(element);
        }
      }
      this.defer(() => {
        observer.disconnect();
      });
    }

    if (this.motionQuery && !this.hasReducedOverride) {
      const onMotion = (event: MediaQueryListEvent): void => {
        this.handleMotionPreference(event.matches);
      };
      this.motionQuery.addEventListener('change', onMotion);
      this.defer(() => this.motionQuery?.removeEventListener('change', onMotion));
    }
  }

  private handleVisibility(): void {
    const hidden = this.doc.hidden;
    if (hidden === this.hidden) {
      return;
    }
    this.hidden = hidden;
    if (hidden) {
      if (this.rafId !== null) {
        this.win.cancelAnimationFrame(this.rafId);
        this.rafId = null;
      }
      this.lastTickTime = null;
      this.wantNextFrame = false;
      return;
    }
    this.sync();
    this.wake();
  }

  private handleMotionPreference(matches: boolean): void {
    if (this.reduced === matches || this.disposed) {
      return;
    }
    this.reduced = matches;
    if (this.reduced) {
      this.disableLenis();
    } else if (!this.forceNative) {
      this.enableLenis();
    }
    this.sync();
    // Sveglia il loop: in reduced motion drive e camera si agganciano subito al target.
    this.wake();
  }

  private handleHistoryNavigation(): void {
    if (this.disposed) {
      return;
    }
    // Lo scroll nativo del browser (back/forward, hash) può arrivare dopo il popstate.
    this.win.requestAnimationFrame(() => {
      if (this.disposed) {
        return;
      }
      if (this.lenis && this.lenis.isScrolling === 'smooth') {
        this.lenis.reset();
      }
      this.refresh();
      this.wake();
    });
  }

  private wake(): void {
    if (this.disposed || this.hidden) {
      return;
    }
    if (this.inTick) {
      this.wantNextFrame = true;
      return;
    }
    this.schedule();
  }

  private schedule(): void {
    if (this.disposed || this.hidden || this.rafId !== null) {
      return;
    }
    this.rafId = this.win.requestAnimationFrame(this.tick);
  }

  private readonly tick = (time: number): void => {
    this.rafId = null;
    if (this.disposed || this.hidden) {
      return;
    }
    this.inTick = true;
    this.wantNextFrame = false;

    const idle = this.lastTickTime === null;
    let delta = FRAME_FALLBACK;
    if (!idle && this.lastTickTime !== null) {
      const elapsed = (time - this.lastTickTime) / 1000;
      delta = Number.isFinite(elapsed) ? Math.min(Math.max(elapsed, 0), MAX_FRAME_DELTA) : 0;
    }
    this.lastTickTime = time;

    if (this.lenis) {
      if (idle) {
        // Ripartenza da fermo: un solo frame di 60 fps, mai un dt enorme per Lenis.
        this.lenis.time = time - FRAME_FALLBACK * 1000;
      }
      this.lenis.raf(time);
    }
    this.sync();

    let wantsMore = false;
    for (const listener of this.frameListeners) {
      if (this.disposed) {
        break;
      }
      if (listener(delta) === true) {
        wantsMore = true;
      }
    }
    this.inTick = false;
    if (this.disposed) {
      return;
    }

    const lenisAnimating = this.lenis !== null && this.lenis.isScrolling === 'smooth';
    if (wantsMore || this.wantNextFrame || lenisAnimating) {
      this.schedule();
    } else {
      this.lastTickTime = null;
    }
  };
}
