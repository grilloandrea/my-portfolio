import type { ScrollJourney } from '../scroll/ScrollJourney.ts';
import { hydrateLazyElement } from './lazyMedia.ts';
import { initProjectDialogs, type ProjectDialogsHandle } from './projectDialog.ts';

export interface EnhancementsOptions {
  /** Scroll engine condiviso: i dialoghi lo bloccano finché restano aperti. */
  readonly journey?: Pick<ScrollJourney, 'setScrollLocked'> | null;
  readonly doc?: Document;
  readonly win?: Window;
}

export interface EnhancementsHandle {
  readonly dialogs: ProjectDialogsHandle;
  dispose(): void;
}

export interface ProjectCountInput {
  readonly value: string;
  readonly visible: number;
  readonly total: number;
  readonly label: string;
  readonly defaultText: string;
}

/** Testo del contatore progetti: sintetico e adatto a `aria-live` (anche per 0 risultati). */
export function formatProjectCount(input: ProjectCountInput): string {
  if (input.value === 'all' && input.visible === input.total) {
    return input.defaultText;
  }
  const base = `${input.visible} di ${input.total} progetti`;
  return input.label === '' ? base : `${base} · ${input.label}`;
}

function initProjectFilters(doc: Document): () => void {
  const group = doc.querySelector<HTMLElement>('[data-project-filters]');
  if (!group) {
    return () => undefined;
  }
  const buttons = Array.from(group.querySelectorAll<HTMLButtonElement>('[data-project-filter]'));
  const cards = Array.from(doc.querySelectorAll<HTMLElement>('[data-project-card]'));
  const grid = doc.querySelector<HTMLElement>('[data-project-grid]');
  const count = doc.querySelector<HTMLElement>('[data-project-count]');
  const empty = doc.querySelector<HTMLElement>('[data-project-empty]');

  if (buttons.length === 0 || cards.length === 0) {
    return () => undefined;
  }

  const defaultCountText = count?.textContent ?? '';
  const total = cards.length;

  const applyFilter = (value: string): void => {
    let visible = 0;
    let label = '';

    for (const button of buttons) {
      const active = button.dataset.projectFilter === value;
      button.setAttribute('aria-pressed', active ? 'true' : 'false');
      if (active) {
        label = button.querySelector('.filter-chip__label')?.textContent?.trim() ?? '';
      }
    }

    for (const card of cards) {
      const matches = value === 'all' || card.dataset.category === value;
      card.hidden = !matches;
      if (matches) {
        visible += 1;
      }
    }

    if (grid) {
      grid.dataset.filter = value;
      grid.dataset.empty = visible === 0 ? 'true' : 'false';
    }
    if (empty) {
      empty.hidden = visible > 0;
    }
    if (count) {
      count.textContent = formatProjectCount({
        value,
        visible,
        total,
        label,
        defaultText: defaultCountText,
      });
    }
  };

  const onClick = (event: MouseEvent): void => {
    const target = event.target;
    if (!(target instanceof Element)) {
      return;
    }
    const button = target.closest<HTMLButtonElement>('[data-project-filter]');
    if (!button || button.closest('[data-project-filters]') !== group) {
      return;
    }
    const value = button.dataset.projectFilter;
    if (!value) {
      return;
    }
    applyFilter(value);
  };

  group.addEventListener('click', onClick);
  group.hidden = false;
  const pressed = buttons.find((button) => button.getAttribute('aria-pressed') === 'true');
  applyFilter(pressed?.dataset.projectFilter ?? 'all');

  return () => {
    group.removeEventListener('click', onClick);
    group.hidden = true;
    for (const card of cards) {
      card.hidden = false;
    }
    for (const button of buttons) {
      button.setAttribute(
        'aria-pressed',
        button.dataset.projectFilter === 'all' ? 'true' : 'false',
      );
    }
    if (grid) {
      delete grid.dataset.filter;
      delete grid.dataset.empty;
    }
    if (empty) {
      empty.hidden = true;
    }
    if (count) {
      count.textContent = defaultCountText;
    }
  };
}

/**
 * Poster e media delle card (fuori dai dialoghi) vengono idratati solo quando la
 * card si avvicina al viewport (rootMargin 300px); senza IntersectionObserver
 * si idratano subito. I dialoghi chiusi restano invece senza richieste finché
 * non vengono aperti da `projectDialog.ts`.
 */
function initLazyCardMedia(doc: Document, win: Window): () => void {
  const targets = Array.from(
    doc.querySelectorAll<HTMLElement>('[data-lazy-src], [data-lazy-poster]'),
  ).filter((element) => element.closest('dialog[data-project-dialog]') === null);
  if (targets.length === 0) {
    return () => undefined;
  }
  const Observer = (win as Window & typeof globalThis).IntersectionObserver;
  if (typeof Observer !== 'function') {
    for (const target of targets) {
      hydrateLazyElement(target);
    }
    return () => undefined;
  }
  const observer = new Observer(
    (entries: IntersectionObserverEntry[]) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) {
          continue;
        }
        observer.unobserve(entry.target);
        if (entry.target instanceof HTMLElement) {
          hydrateLazyElement(entry.target);
        }
      }
    },
    { rootMargin: '300px 0px' },
  );
  for (const target of targets) {
    observer.observe(target);
  }
  return () => {
    observer.disconnect();
  };
}

function legacyCopy(text: string, doc: Document): boolean {
  const textarea = doc.createElement('textarea');
  textarea.value = text;
  textarea.setAttribute('readonly', '');
  textarea.setAttribute('aria-hidden', 'true');
  textarea.style.position = 'fixed';
  textarea.style.top = '0';
  textarea.style.left = '-9999px';
  textarea.style.opacity = '0';
  const active = doc.activeElement instanceof HTMLElement ? doc.activeElement : null;

  doc.body?.append(textarea);
  textarea.select();
  let copied = false;
  try {
    if (typeof doc.execCommand === 'function') {
      copied = doc.execCommand('copy');
    }
  } catch {
    // Fallback non disponibile: il feedback mostrerà l’errore.
  }
  textarea.remove();
  active?.focus({ preventScroll: true });
  return copied;
}

async function writeClipboard(text: string, doc: Document, win: Window): Promise<boolean> {
  try {
    const clipboard = win.navigator.clipboard;
    if (clipboard && typeof clipboard.writeText === 'function') {
      await clipboard.writeText(text);
      return true;
    }
  } catch {
    // Permesso negato o contesto non sicuro: si prova il fallback locale.
  }
  return legacyCopy(text, doc);
}

function initCopyEmail(doc: Document, win: Window): () => void {
  const buttons = Array.from(doc.querySelectorAll<HTMLButtonElement>('[data-copy-email]'));
  if (buttons.length === 0) {
    return () => undefined;
  }

  const cleanups: Array<() => void> = [];
  const timers = new Map<HTMLButtonElement, number>();
  let disposed = false;

  const clearTimer = (button: HTMLButtonElement): void => {
    const timer = timers.get(button);
    if (timer !== undefined) {
      win.clearTimeout(timer);
      timers.delete(button);
    }
  };

  for (const button of buttons) {
    const email = button.dataset.copyEmail?.trim() ?? '';
    if (email === '') {
      continue;
    }
    const row = button.closest<HTMLElement>('.channel-row') ?? button.parentElement;
    const feedback = row?.querySelector<HTMLElement>('[data-copy-feedback]') ?? null;
    const label = button.querySelector<HTMLElement>('[data-copy-label]');
    let pending = false;

    const reset = (): void => {
      if (disposed) {
        return;
      }
      clearTimer(button);
      delete button.dataset.state;
      if (label) {
        label.textContent = 'Copia';
      }
      if (feedback) {
        feedback.textContent = '';
        delete feedback.dataset.state;
      }
    };

    const showResult = (ok: boolean): void => {
      if (disposed) {
        return;
      }
      clearTimer(button);
      if (ok) {
        button.dataset.state = 'copied';
        if (label) {
          label.textContent = 'Copiato';
        }
        if (feedback) {
          feedback.dataset.state = 'success';
          feedback.textContent = 'Indirizzo email copiato negli appunti.';
        }
      } else {
        delete button.dataset.state;
        if (label) {
          label.textContent = 'Copia';
        }
        if (feedback) {
          feedback.dataset.state = 'error';
          feedback.textContent = 'Copia non riuscita: usa il link email.';
        }
      }
      timers.set(button, win.setTimeout(reset, ok ? 2600 : 3800));
    };

    const onClick = (): void => {
      if (pending || disposed) {
        return;
      }
      pending = true;
      void writeClipboard(email, doc, win)
        .then((ok) => {
          pending = false;
          showResult(ok);
        })
        .catch(() => {
          pending = false;
          showResult(false);
        });
    };

    button.hidden = false;
    if (feedback) {
      feedback.hidden = false;
    }
    button.addEventListener('click', onClick);
    cleanups.push(() => {
      button.removeEventListener('click', onClick);
      clearTimer(button);
    });
  }

  return () => {
    disposed = true;
    for (const cleanup of cleanups) {
      cleanup();
    }
    for (const timer of timers.values()) {
      win.clearTimeout(timer);
    }
    timers.clear();
  };
}

/**
 * Miglioramenti progressivi della UI: filtri progetto derivati dai dati, copia
 * email con feedback e dialoghi progetto con deep link. Senza JS restano card,
 * link reali e ancore native.
 */
export function initEnhancements(options: EnhancementsOptions = {}): EnhancementsHandle {
  const doc = options.doc ?? document;
  const win = options.win ?? doc.defaultView ?? window;
  const cleanupFilters = initProjectFilters(doc);
  const cleanupCopy = initCopyEmail(doc, win);
  const cleanupLazyMedia = initLazyCardMedia(doc, win);
  const dialogs = initProjectDialogs({ journey: options.journey ?? null, doc, win });
  let disposed = false;

  return {
    dialogs,
    dispose(): void {
      if (disposed) {
        return;
      }
      disposed = true;
      dialogs.dispose();
      cleanupLazyMedia();
      cleanupCopy();
      cleanupFilters();
    },
  };
}
