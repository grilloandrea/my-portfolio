import { describe, expect, it } from 'vitest';
import { stops } from '@/content/journey';
import { buildRoute } from '@/scene/route';
import {
  ACTIVE_ANCHOR_TOLERANCE,
  activeAnchorId,
  anchorScrollFor,
  computeMaxScroll,
  createAnchorLayout,
  findActiveAnchorIndex,
  mapScrollToU,
  type AnchorMeasurement,
} from '@/scroll/anchors';

function measure(
  id: string,
  top: number,
  scrollMarginTop: number,
  progress: number,
): AnchorMeasurement {
  return { id, top, scrollMarginTop, progress };
}

const route = buildRoute(stops);
const routeProgress = route.stops.map((stop) => stop.progress);

/** Layout desktop con ancore non uniformi (sezioni di altezze diverse) e progressi reali della route. */
function desktopLayout() {
  return createAnchorLayout(
    [
      measure('hero', 0, 0, routeProgress[0] ?? 0),
      measure('about', 380, 0, routeProgress[1] ?? 0),
      measure('experience', 1450, 0, routeProgress[2] ?? 0),
      measure('projects', 2100, 0, routeProgress[3] ?? 0),
      measure('contact', 3300, 0, routeProgress[4] ?? 0),
    ],
    3600,
  );
}

describe('ancore e mappatura scroll → curva', () => {
  it('calcola lo scroll massimo del documento in modo sicuro', () => {
    expect(computeMaxScroll(5000, 900)).toBe(4100);
    expect(computeMaxScroll(500, 900)).toBe(0);
    expect(computeMaxScroll(Number.NaN, 900)).toBe(0);
    expect(computeMaxScroll(-300, 900)).toBe(0);
    expect(computeMaxScroll(5000, Number.POSITIVE_INFINITY)).toBe(5000);
  });

  it('mappa le ancore non uniformi sui progressi reali delle tappe', () => {
    const layout = desktopLayout();

    expect(layout.ids).toEqual(['hero', 'about', 'experience', 'projects', 'contact']);
    expect(layout.scrollY).toEqual([0, 380, 1450, 2100, 3300]);
    expect(layout.progress).toEqual(routeProgress);
    expect(layout.progress[1]).not.toBeCloseTo(0.25, 2);
    expect(layout.progress[2]).not.toBeCloseTo(0.5, 2);

    layout.scrollY.forEach((scrollY, index) => {
      expect(mapScrollToU(layout, scrollY)).toBeCloseTo(layout.progress[index] ?? -1, 9);
    });

    // Tratto along e non uniforme: interpolazione lineare nello scroll, non nell'indice.
    const start = layout.scrollY[1] ?? 0;
    const end = layout.scrollY[2] ?? 0;
    const from = layout.progress[1] ?? 0;
    const to = layout.progress[2] ?? 0;
    expect(mapScrollToU(layout, start + (end - start) * 0.25)).toBeCloseTo(
      from + (to - from) * 0.25,
      9,
    );
    expect(mapScrollToU(layout, start + (end - start) * 0.7)).toBeCloseTo(
      from + (to - from) * 0.7,
      9,
    );
  });

  it('sottrae lo scroll-margin-top e rispetta il clamp agli estremi', () => {
    const layout = createAnchorLayout(
      [
        measure('hero', 354, 340, 0),
        measure('about', 1740, 340, 0.2),
        measure('contact', 5900, 340, 1),
      ],
      5200,
    );

    expect(layout.scrollY).toEqual([14, 1400, 5200]);
    expect(mapScrollToU(layout, 14)).toBe(0);
    expect(mapScrollToU(layout, 0)).toBe(0);
    expect(mapScrollToU(layout, -450)).toBe(0);
    expect(mapScrollToU(layout, Number.NaN)).toBe(0);
    expect(mapScrollToU(layout, 1400)).toBeCloseTo(0.2, 9);
    expect(mapScrollToU(layout, 5200)).toBe(1);
    expect(mapScrollToU(layout, 99999)).toBe(1);
    expect(anchorScrollFor(layout, 'contact')).toBe(5200);
    expect(anchorScrollFor(layout, 'inesistente')).toBeUndefined();
  });

  it('sana misure non valide, fuori ordine e progressi fuori scala senza NaN', () => {
    const layout = createAnchorLayout(
      [
        measure('hero', Number.NaN, 0, -2),
        measure('about', 3200, 0, 0.2),
        measure('experience', 900, 0, 0.6),
        measure('projects', 2500, 0, Number.NaN),
        measure('contact', Number.POSITIVE_INFINITY, 50, 9),
      ],
      2800,
    );

    expect(layout.scrollY).toEqual([0, 2800, 2800, 2800, 2800]);
    // projects senza progresso valido cade sul fallback uniforme 3/4.
    expect(layout.progress).toEqual([0, 0.2, 0.6, 0.75, 1]);

    for (const scrollY of [-100, 0, 500, 1500, 2800, 5000, Number.NaN]) {
      const u = mapScrollToU(layout, scrollY);
      expect(Number.isFinite(u)).toBe(true);
      expect(u).toBeGreaterThanOrEqual(0);
      expect(u).toBeLessThanOrEqual(1);
    }

    expect(mapScrollToU(layout, -100)).toBe(0);
    expect(mapScrollToU(layout, 2800)).toBe(1);
    expect(mapScrollToU(layout, 1500)).toBeGreaterThan(0);
    expect(mapScrollToU(layout, 1500)).toBeLessThan(0.6);
    expect(findActiveAnchorIndex(layout, 2800)).toBe(4);
    expect(activeAnchorId(layout, 2800)).toBe('contact');
  });

  it('gestisce layout vuoti e una sola tappa con ancora terminale', () => {
    const empty = createAnchorLayout([], -50);
    expect(empty.maxScroll).toBe(0);
    expect(empty.ids).toEqual([]);
    expect(mapScrollToU(empty, 120)).toBe(0);
    expect(findActiveAnchorIndex(empty, 120)).toBe(0);
    expect(activeAnchorId(empty, 120)).toBe('');

    const single = createAnchorLayout([measure('hero', 0, 0, 0)], 900);
    expect(single.scrollY).toEqual([0, 900]);
    expect(single.progress).toEqual([0, 1]);
    expect(mapScrollToU(single, 0)).toBe(0);
    expect(mapScrollToU(single, 450)).toBeCloseTo(0.5, 9);
    expect(mapScrollToU(single, 900)).toBe(1);
    expect(mapScrollToU(single, 1400)).toBe(1);
    expect(findActiveAnchorIndex(single, 0)).toBe(0);
    expect(findActiveAnchorIndex(single, 900)).toBe(0);
    expect(activeAnchorId(single, 900)).toBe('hero');
    expect(anchorScrollFor(single, 'hero')).toBe(0);
  });

  it('sceglie la tappa attiva in base allo scroll reale con tolleranza sub-pixel', () => {
    const layout = desktopLayout();

    expect(findActiveAnchorIndex(layout, 0)).toBe(0);
    expect(findActiveAnchorIndex(layout, -20)).toBe(0);
    expect(findActiveAnchorIndex(layout, 380 - ACTIVE_ANCHOR_TOLERANCE - 0.5)).toBe(0);
    expect(findActiveAnchorIndex(layout, 380 - ACTIVE_ANCHOR_TOLERANCE + 0.5)).toBe(1);
    expect(activeAnchorId(layout, 380)).toBe('about');
    expect(activeAnchorId(layout, 1448.5)).toBe('about');
    // Con la tolleranza di 1 px il cambio avviene appena prima dell'ancora esatta.
    expect(activeAnchorId(layout, 1449)).toBe('experience');
    expect(activeAnchorId(layout, 1450)).toBe('experience');
    expect(activeAnchorId(layout, 2098.5)).toBe('experience');
    expect(activeAnchorId(layout, 2099.5)).toBe('projects');
    expect(activeAnchorId(layout, 2100)).toBe('projects');
    expect(activeAnchorId(layout, 3300)).toBe('contact');
    // Footer oltre l'ultima ancora: la tappa attiva resta l'ultima.
    expect(activeAnchorId(layout, 3600)).toBe('contact');
  });

  it('ricalcola le ancore dopo un resize o un cambio di contenuto (desktop → mobile → viewport alto)', () => {
    // Mobile: scena fissa in alto (scroll-margin-top 340) e sezioni più alte; l'ultima ancora
    // supererebbe il fondo pagina e collassa su maxScroll.
    const mobile = createAnchorLayout(
      [
        measure('hero', 354, 340, routeProgress[0] ?? 0),
        measure('about', 1400, 340, routeProgress[1] ?? 0),
        measure('experience', 3100, 340, routeProgress[2] ?? 0),
        measure('projects', 4980, 340, routeProgress[3] ?? 0),
        measure('contact', 6400, 340, routeProgress[4] ?? 0),
      ],
      6000,
    );

    expect(mobile.scrollY).toEqual([14, 1060, 2760, 4640, 6000]);
    expect(anchorScrollFor(mobile, 'contact')).toBe(6000);
    expect(mapScrollToU(mobile, 1060)).toBeCloseTo(routeProgress[1] ?? -1, 9);
    expect(mapScrollToU(mobile, 5998)).toBeLessThanOrEqual(1);
    expect(mapScrollToU(mobile, 6000)).toBe(1);
    expect(activeAnchorId(mobile, 5998)).toBe('projects');
    expect(activeAnchorId(mobile, 5999)).toBe('contact');
    expect(activeAnchorId(mobile, 6000)).toBe('contact');

    // Resize con viewport più basso: maxScroll cala, le ancore oltre il fondo collassano.
    const shorter = createAnchorLayout(
      [
        measure('hero', 354, 340, routeProgress[0] ?? 0),
        measure('about', 1400, 340, routeProgress[1] ?? 0),
        measure('experience', 3100, 340, routeProgress[2] ?? 0),
        measure('projects', 4980, 340, routeProgress[3] ?? 0),
        measure('contact', 6400, 340, routeProgress[4] ?? 0),
      ],
      2500,
    );

    expect(shorter.maxScroll).toBe(2500);
    expect(shorter.scrollY).toEqual([14, 1060, 2500, 2500, 2500]);
    expect(mapScrollToU(shorter, 2500)).toBe(1);
    expect(activeAnchorId(shorter, 2500)).toBe('contact');
    for (const scrollY of [0, 14, 500, 1060, 1800, 2500, 4000]) {
      const u = mapScrollToU(shorter, scrollY);
      expect(Number.isFinite(u)).toBe(true);
      expect(u).toBeGreaterThanOrEqual(0);
      expect(u).toBeLessThanOrEqual(1);
    }

    // Viewport più alto (maxScroll 7000): l'ancora contact torna raggiungibile prima del fondo.
    const taller = createAnchorLayout(
      [
        measure('hero', 354, 340, routeProgress[0] ?? 0),
        measure('about', 1400, 340, routeProgress[1] ?? 0),
        measure('experience', 3100, 340, routeProgress[2] ?? 0),
        measure('projects', 4980, 340, routeProgress[3] ?? 0),
        measure('contact', 6400, 340, routeProgress[4] ?? 0),
      ],
      7000,
    );

    expect(taller.scrollY).toEqual([14, 1060, 2760, 4640, 6060]);
    expect(mapScrollToU(taller, 6060)).toBe(1);
    expect(mapScrollToU(taller, 6800)).toBe(1);
    expect(activeAnchorId(taller, 6060)).toBe('contact');
    const between = mapScrollToU(taller, 5350);
    expect(between).toBeGreaterThan(routeProgress[3] ?? 0);
    expect(between).toBeLessThan(1);
  });

  it('produce una mappatura monotona e finita su tutto l’intervallo di scroll', () => {
    const layout = desktopLayout();
    let previousU = -1;
    let previousActive = -1;

    for (let scrollY = -50; scrollY <= 3800; scrollY += 17) {
      const u = mapScrollToU(layout, scrollY);
      const active = findActiveAnchorIndex(layout, scrollY);
      expect(Number.isFinite(u)).toBe(true);
      expect(u).toBeGreaterThanOrEqual(previousU);
      expect(u).toBeLessThanOrEqual(1);
      expect(active).toBeGreaterThanOrEqual(previousActive);
      expect(active).toBeLessThan(layout.ids.length);
      previousU = u;
      previousActive = active;
    }
  });
});
