import { siteConfig } from '../config.ts';
import type { ScrollJourney } from '../scroll/ScrollJourney.ts';
import { hydrateLazyMedia } from './lazyMedia.ts';

export interface ProjectParamState {
  /** Slug valido presente nell’URL, oppure `null`. */
  readonly slug: string | null;
  /** `true` se il parametro esiste nell’URL, anche con valore sconosciuto. */
  readonly hasParam: boolean;
}

/** Legge `?progetto=` e restituisce lo slug solo se corrisponde a un progetto noto. */
export function resolveProjectParam(
  search: string,
  availableSlugs: readonly string[],
  param: string = siteConfig.projectQueryParam,
): ProjectParamState {
  const params = new URLSearchParams(search);
  const hasParam = params.has(param);
  const value = params.get(param);

  if (value !== null && availableSlugs.includes(value)) {
    return { slug: value, hasParam: true };
  }

  return { slug: null, hasParam };
}

/** Costruisce l’URL con o senza `?progetto=`, preservando altri parametri e hash. */
export function updateProjectUrl(
  href: string,
  slug: string | null,
  param: string = siteConfig.projectQueryParam,
): string {
  const url = new URL(href);

  if (slug) {
    url.searchParams.set(param, slug);
  } else {
    url.searchParams.delete(param);
  }

  return url.toString();
}

export interface ProjectDialogsOptions {
  /** Scroll engine da bloccare mentre il dialogo è aperto. */
  readonly journey?: Pick<ScrollJourney, 'setScrollLocked'> | null;
  readonly doc?: Document;
  readonly win?: Window;
  readonly queryParam?: string;
}

export interface ProjectDialogsHandle {
  open(slug: string): boolean;
  close(): void;
  readonly activeSlug: string | null;
  dispose(): void;
}

/**
 * Dialoghi progetto con `<dialog>` nativo: focus trap e ripristino, Escape e
 * backdrop, blocco di Lenis/scroll, deep link `?progetto=<slug>` via History API
 * (senza router) e sincronizzazione con indietro/avanti del browser.
 */
export function initProjectDialogs(options: ProjectDialogsOptions = {}): ProjectDialogsHandle {
  const doc = options.doc ?? document;
  const win = options.win ?? doc.defaultView ?? window;
  const param = options.queryParam ?? siteConfig.projectQueryParam;
  const journey = options.journey ?? null;
  const dialogs = new Map<string, HTMLDialogElement>();

  for (const element of Array.from(
    doc.querySelectorAll<HTMLDialogElement>('dialog[data-project-dialog]'),
  )) {
    const slug = element.dataset.projectDialog;
    if (slug) {
      dialogs.set(slug, element);
    }
  }
  const slugs = Array.from(dialogs.keys());
  const supported =
    typeof HTMLDialogElement !== 'undefined' &&
    typeof HTMLDialogElement.prototype.showModal === 'function';

  let activeSlug: string | null = null;
  let returnFocus: HTMLElement | null = null;
  let pressedBackdrop: HTMLDialogElement | null = null;
  let focusToken = 0;
  let disposed = false;

  const noopHandle: ProjectDialogsHandle = {
    open: () => false,
    close: () => undefined,
    get activeSlug() {
      return null;
    },
    dispose: () => undefined,
  };

  if (!supported || dialogs.size === 0) {
    return noopHandle;
  }

  const setFocusFallback = (): void => {
    const main = doc.getElementById('contenuto');
    if (main instanceof HTMLElement) {
      main.focus({ preventScroll: true });
    }
  };

  const replaceWithoutParam = (): void => {
    if (!new URLSearchParams(win.location.search).has(param)) {
      return;
    }
    win.history.replaceState(null, '', updateProjectUrl(win.location.href, null, param));
  };

  const findTrigger = (slug: string): HTMLElement | null => {
    for (const element of Array.from(doc.querySelectorAll<HTMLElement>('[data-project-open]'))) {
      if (element.dataset.projectOpen === slug) {
        return element;
      }
    }
    return null;
  };

  const finalizeClose = (
    slug: string,
    restoreFocus: boolean,
    restoreScroll = true,
    saved: { readonly x: number; readonly y: number } = { x: win.scrollX, y: win.scrollY },
  ): void => {
    if (activeSlug !== slug) {
      return;
    }
    activeSlug = null;
    journey?.setScrollLocked(false);
    const target = returnFocus;
    returnFocus = null;
    const token = ++focusToken;

    if (!restoreFocus) {
      return;
    }

    // Va chiamata dopo dialog.close(): il frame seguente riallinea focus e
    // scroll dopo il ripristino nativo del <dialog>, senza salti di pagina.
    win.requestAnimationFrame(() => {
      if (disposed || activeSlug !== null || token !== focusToken) {
        return;
      }
      if (restoreScroll && (win.scrollX !== saved.x || win.scrollY !== saved.y)) {
        win.scrollTo({ left: saved.x, top: saved.y, behavior: 'instant' });
      }
      if (target && target.isConnected) {
        target.focus({ preventScroll: true });
      } else {
        setFocusFallback();
      }
    });
  };

  const openInternal = (
    slug: string,
    push: boolean,
    trigger: HTMLElement | null,
    restoreTrigger = false,
  ): boolean => {
    if (disposed) {
      return false;
    }
    const dialog = dialogs.get(slug);
    if (!dialog) {
      return false;
    }
    if (activeSlug === slug) {
      return true;
    }

    if (activeSlug) {
      const previousSlug = activeSlug;
      const previousDialog = dialogs.get(previousSlug);
      finalizeClose(previousSlug, false);
      if (previousDialog?.open) {
        previousDialog.close('switch');
      }
    }

    focusToken += 1;
    activeSlug = slug;
    returnFocus = trigger ?? (restoreTrigger ? findTrigger(slug) : null);
    journey?.setScrollLocked(true);
    // I media del dialogo chiuso non hanno src/poster: si idratano solo all'apertura.
    hydrateLazyMedia(dialog);

    if (!dialog.open) {
      try {
        dialog.showModal();
      } catch {
        activeSlug = null;
        returnFocus = null;
        journey?.setScrollLocked(false);
        return false;
      }
    }

    if (push) {
      win.history.pushState(null, '', updateProjectUrl(win.location.href, slug, param));
    }

    return true;
  };

  const requestClose = (reason: string): void => {
    if (!activeSlug) {
      return;
    }
    const slug = activeSlug;
    const dialog = dialogs.get(slug);
    const saved = { x: win.scrollX, y: win.scrollY };

    if (dialog?.open) {
      dialog.close(reason);
    }
    finalizeClose(slug, true, true, saved);
    // L'entry corrente resta pulita (niente ?progetto=) senza muovere lo scroll;
    // indietro/avanti continuano a funzionare e non riaprono il dialogo chiuso.
    replaceWithoutParam();
  };

  const onCancel = (event: Event): void => {
    event.preventDefault();
    requestClose('escape');
  };

  const onDialogClose = (event: Event): void => {
    const dialog = event.currentTarget;
    if (!(dialog instanceof HTMLDialogElement)) {
      return;
    }
    const slug = dialog.dataset.projectDialog;
    if (!slug || activeSlug !== slug) {
      return;
    }
    // Chiusura nativa non gestita da requestClose: riallinea stato e URL.
    finalizeClose(slug, true);
    replaceWithoutParam();
  };

  const onPointerDown = (event: PointerEvent): void => {
    const target = event.target;
    pressedBackdrop =
      target instanceof HTMLDialogElement && dialogs.has(target.dataset.projectDialog ?? '')
        ? target
        : null;
  };

  const onClick = (event: MouseEvent): void => {
    if (disposed || event.defaultPrevented) {
      return;
    }
    const origin = event.target;
    if (!(origin instanceof Element)) {
      return;
    }

    const trigger = origin.closest<HTMLElement>('[data-project-open]');
    if (trigger) {
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
        return;
      }
      const slug = trigger.dataset.projectOpen;
      if (!slug || !dialogs.has(slug)) {
        return;
      }
      if (trigger instanceof HTMLAnchorElement) {
        const targetAttribute = trigger.getAttribute('target');
        if (trigger.hasAttribute('download') || (targetAttribute && targetAttribute !== '_self')) {
          return;
        }
      }
      event.preventDefault();
      openInternal(slug, true, trigger);
      return;
    }

    if (!activeSlug) {
      return;
    }
    const current = dialogs.get(activeSlug);
    if (!current) {
      return;
    }

    const closeButton = origin.closest<HTMLElement>('[data-project-close]');
    if (closeButton && closeButton.closest('dialog') === current) {
      event.preventDefault();
      requestClose('dismiss');
      return;
    }

    if (origin === current) {
      event.preventDefault();
      if (pressedBackdrop === current) {
        pressedBackdrop = null;
        requestClose('backdrop');
      }
    }
  };

  const onPopState = (): void => {
    if (disposed) {
      return;
    }
    const resolved = resolveProjectParam(win.location.search, slugs, param);

    if (resolved.slug) {
      if (resolved.slug !== activeSlug) {
        openInternal(resolved.slug, false, null, true);
      }
      return;
    }

    if (activeSlug) {
      const slug = activeSlug;
      const dialog = dialogs.get(slug);
      if (dialog?.open) {
        dialog.close('history');
      }
      // Lo scroll lo ripristina la cronologia del browser.
      finalizeClose(slug, true, false);
    }
    if (resolved.hasParam) {
      replaceWithoutParam();
    }
  };

  doc.addEventListener('click', onClick);
  doc.addEventListener('pointerdown', onPointerDown);
  win.addEventListener('popstate', onPopState);
  for (const dialog of dialogs.values()) {
    dialog.addEventListener('cancel', onCancel);
    dialog.addEventListener('close', onDialogClose);
  }

  const initial = resolveProjectParam(win.location.search, slugs, param);
  if (initial.slug) {
    openInternal(initial.slug, false, null);
  } else if (initial.hasParam) {
    replaceWithoutParam();
  }

  return {
    open(slug: string): boolean {
      return openInternal(slug, true, null, true);
    },
    close(): void {
      requestClose('api');
    },
    get activeSlug(): string | null {
      return activeSlug;
    },
    dispose(): void {
      if (disposed) {
        return;
      }
      disposed = true;
      doc.removeEventListener('click', onClick);
      doc.removeEventListener('pointerdown', onPointerDown);
      win.removeEventListener('popstate', onPopState);
      for (const dialog of dialogs.values()) {
        dialog.removeEventListener('cancel', onCancel);
        dialog.removeEventListener('close', onDialogClose);
        if (dialog.open) {
          dialog.close('dispose');
        }
      }
      focusToken += 1;
      activeSlug = null;
      returnFocus = null;
      pressedBackdrop = null;
      dialogs.clear();
      journey?.setScrollLocked(false);
    },
  };
}
