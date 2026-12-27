import type { ScrollJourney } from '../scroll/ScrollJourney.ts';

export interface NavigationHandle {
  dispose(): void;
}

const NAV_LINK_SELECTOR = '.site-nav__link[href^="#"]';
const CURRENT_ATTRIBUTE = 'aria-current';
const CURRENT_VALUE = 'location';

/**
 * Navigazione progressiva delle ancore e stato attivo del menu.
 *
 * - I link `#id` (menu, brand, pulsanti hero, skip link, footer) scorrono tramite
 *   `ScrollJourney` (Lenis o istantaneo in reduced motion), aggiornano l'hash con
 *   `history.pushState` e spostano il focus sul contenitore di destinazione.
 * - `aria-current="location"` segue lo scroll reale (`ScrollSnapshot.activeId`),
 *   mai lo smorzamento del DriveSource.
 * - Senza JavaScript restano normali ancore HTML.
 */
export function initNavigation(journey: ScrollJourney, doc: Document = document): NavigationHandle {
  const win = doc.defaultView ?? window;
  const navLinks = Array.from(doc.querySelectorAll<HTMLAnchorElement>(NAV_LINK_SELECTOR));
  const borrowedTabIndex = new Set<HTMLElement>();
  let disposed = false;
  let lastActiveId: string | null = null;

  const setActive = (activeId: string): void => {
    // Lo snapshot cambia a ogni frame di scroll: il DOM del menu si tocca solo al cambio tappa.
    if (activeId === lastActiveId) {
      return;
    }
    lastActiveId = activeId;
    const activeHref = activeId === '' ? null : `#${activeId}`;
    for (const link of navLinks) {
      if (activeHref !== null && link.getAttribute('href') === activeHref) {
        link.setAttribute(CURRENT_ATTRIBUTE, CURRENT_VALUE);
      } else if (link.hasAttribute(CURRENT_ATTRIBUTE)) {
        link.removeAttribute(CURRENT_ATTRIBUTE);
      }
    }
  };

  const focusTarget = (element: HTMLElement): void => {
    if (element.getAttribute('tabindex') === null) {
      element.setAttribute('tabindex', '-1');
      borrowedTabIndex.add(element);
    }
    element.focus({ preventScroll: true });
  };

  const onClick = (event: MouseEvent): void => {
    if (
      disposed ||
      event.defaultPrevented ||
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    ) {
      return;
    }
    const origin = event.target;
    if (!(origin instanceof Element)) {
      return;
    }
    const anchor = origin.closest<HTMLAnchorElement>('a[href]');
    if (!anchor || anchor.hasAttribute('download')) {
      return;
    }
    const targetAttribute = anchor.getAttribute('target');
    if (targetAttribute && targetAttribute !== '_self') {
      return;
    }
    const href = anchor.getAttribute('href');
    if (!href || !href.startsWith('#') || href.length < 2) {
      return;
    }

    let id: string;
    try {
      id = decodeURIComponent(href.slice(1));
    } catch {
      id = href.slice(1);
    }
    const destination = doc.getElementById(id);
    if (!destination) {
      return;
    }

    event.preventDefault();
    if (!journey.scrollToAnchor(id)) {
      return;
    }
    if (win.location.hash !== `#${id}`) {
      win.history.pushState(null, '', `#${id}`);
    }
    if (destination instanceof HTMLElement) {
      focusTarget(destination);
    }
  };

  const unsubscribe = journey.subscribe((snapshot) => {
    setActive(snapshot.activeId);
  });
  doc.addEventListener('click', onClick);

  return {
    dispose(): void {
      if (disposed) {
        return;
      }
      disposed = true;
      unsubscribe();
      doc.removeEventListener('click', onClick);
      for (const link of navLinks) {
        link.removeAttribute(CURRENT_ATTRIBUTE);
      }
      for (const element of borrowedTabIndex) {
        element.removeAttribute('tabindex');
      }
      borrowedTabIndex.clear();
    },
  };
}
