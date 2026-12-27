/**
 * Media lazy: le immagini e i poster dei dialoghi chiusi non hanno `src`/`poster`
 * nel prerender; vengono idratati solo quando il dialogo si apre o quando la card
 * si avvicina al viewport. Senza JS restano i media reali delle card (immagini e
 * video con `preload="none"`).
 */

/** Promuove `data-lazy-src` → `src` e `data-lazy-poster` → `poster` su un elemento. */
export function hydrateLazyElement(element: HTMLElement): boolean {
  let changed = false;
  const src = element.dataset.lazySrc;
  if (src !== undefined) {
    delete element.dataset.lazySrc;
    if (src.trim() !== '') {
      element.setAttribute('src', src);
      changed = true;
    }
  }
  const poster = element.dataset.lazyPoster;
  if (poster !== undefined) {
    delete element.dataset.lazyPoster;
    if (poster.trim() !== '') {
      element.setAttribute('poster', poster);
      changed = true;
    }
  }
  return changed;
}

/** Idrata tutti i media lazy contenuti in `root` (es. un `<dialog>` appena aperto). */
export function hydrateLazyMedia(root: ParentNode): number {
  let hydrated = 0;
  for (const element of Array.from(
    root.querySelectorAll<HTMLElement>('[data-lazy-src], [data-lazy-poster]'),
  )) {
    if (hydrateLazyElement(element)) {
      hydrated += 1;
    }
  }
  return hydrated;
}
