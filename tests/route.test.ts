import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { stops } from '@/content/journey';
import type { JourneyStop, RouteHint } from '@/content/types';
import { buildRoute, ROUTE_DEFAULTS, type RouteSample } from '@/scene/route';

function makeStop(
  id: string,
  kind: JourneyStop['kind'],
  route?: RouteHint,
  layout: JourneyStop['layout'] = 'left',
): JourneyStop {
  return {
    id,
    kind,
    navLabel: id,
    eyebrow: 'Test',
    title: `Tappa ${id}`,
    intro: 'Intro di test.',
    layout,
    scene: { landmark: 'gate', accent: 'terracotta', seed: 7 },
    ...(route === undefined ? {} : { route }),
  };
}

function makeStops(count: number): JourneyStop[] {
  const result: JourneyStop[] = [];
  for (let index = 0; index < count; index += 1) {
    const kind: JourneyStop['kind'] =
      index === 0 ? 'hero' : index === count - 1 ? 'contact' : 'experience';
    const hint: RouteHint | undefined =
      index === 0
        ? undefined
        : {
            length: 12 + (index % 4) * 3,
            turn: index % 2 === 0 ? 0.65 : -0.55,
            rise: index % 3 === 0 ? -0.4 : 0.5,
          };
    result.push(makeStop(`tappa-${index}`, kind, hint, index % 2 === 0 ? 'left' : 'right'));
  }
  return result;
}

function expectUnitVector(vector: { x: number; y: number; z: number }): void {
  expect(Number.isFinite(vector.x)).toBe(true);
  expect(Number.isFinite(vector.y)).toBe(true);
  expect(Number.isFinite(vector.z)).toBe(true);
  expect(Math.hypot(vector.x, vector.y, vector.z)).toBeCloseTo(1, 5);
}

function expectFiniteSample(sample: RouteSample): void {
  expect(Number.isFinite(sample.position.x)).toBe(true);
  expect(Number.isFinite(sample.position.y)).toBe(true);
  expect(Number.isFinite(sample.position.z)).toBe(true);
  expect(Number.isFinite(sample.distance)).toBe(true);
  expect(Number.isFinite(sample.progress)).toBe(true);
  expectUnitVector(sample.tangent);
  expectUnitVector(sample.right);
  expect(sample.right.y).toBe(0);
}

describe('buildRoute', () => {
  it('genera una curva centripeta con una tappa per stop, in ordine', () => {
    const route = buildRoute(stops);

    expect(route.curve.curveType).toBe('centripetal');
    expect(route.stops).toHaveLength(stops.length);
    expect(route.stops.map((frame) => frame.id)).toEqual(stops.map((stop) => stop.id));
    expect(route.stops.map((frame) => frame.index)).toEqual(stops.map((_, index) => index));

    route.stops.forEach((frame, index) => {
      const stop = stops[index];
      expect(stop).toBeDefined();
      expect(frame.kind).toBe(stop?.kind);
      expect(frame.layout).toBe(stop?.layout);
      expect(frame.landmark).toBe(stop?.scene.landmark);
      expect(frame.accent).toBe(stop?.scene.accent);
      expect(frame.seed).toBe(stop?.scene.seed);
    });

    expect(route.stops[0]?.progress).toBe(0);
    expect(route.stops[0]?.distance).toBe(0);
    expect(route.stops[route.stops.length - 1]?.progress).toBe(1);
    expect(route.stops[route.stops.length - 1]?.distance).toBeCloseTo(route.length, 6);

    for (let index = 1; index < route.stops.length; index += 1) {
      const previous = route.stops[index - 1];
      const current = route.stops[index];
      expect(previous).toBeDefined();
      expect(current).toBeDefined();
      expect(current!.progress).toBeGreaterThan(previous!.progress);
      expect(current!.distance).toBeGreaterThan(previous!.distance);
    }

    expect(route.stops[0]?.position.toArray()).toEqual([0, 0, 0]);
    expect(route.getStop('projects')?.index).toBe(3);
    expect(route.getStop('inesistente')).toBeUndefined();
  });

  it('produce solo valori finiti, vettori unitari e bounds coerenti', () => {
    const route = buildRoute(stops);
    const hero = route.stops[0];
    const contact = route.stops[route.stops.length - 1];

    expect(Number.isFinite(route.length)).toBe(true);
    expect(route.length).toBeGreaterThan(0);
    expect(route.samples.length).toBeGreaterThan(stops.length);
    expect(route.seed).toBe(stops.reduce((total, stop) => total + stop.scene.seed, 0));

    expectUnitVector(route.stops[0]!.tangent);
    for (const frame of route.stops) {
      expectFiniteSample(frame);
      expect(Number.isFinite(frame.heading)).toBe(true);
      expect(frame.position.x).toBeGreaterThanOrEqual(route.bounds.minX);
      expect(frame.position.x).toBeLessThanOrEqual(route.bounds.maxX);
      expect(frame.position.y).toBeGreaterThanOrEqual(route.bounds.minY);
      expect(frame.position.y).toBeLessThanOrEqual(route.bounds.maxY);
      expect(frame.position.z).toBeGreaterThanOrEqual(route.bounds.minZ);
      expect(frame.position.z).toBeLessThanOrEqual(route.bounds.maxZ);
    }

    for (const sample of route.samples) {
      expectFiniteSample(sample);
      expect(sample.position.x).toBeGreaterThanOrEqual(route.bounds.minX);
      expect(sample.position.x).toBeLessThanOrEqual(route.bounds.maxX);
      expect(sample.position.z).toBeGreaterThanOrEqual(route.bounds.minZ);
      expect(sample.position.z).toBeLessThanOrEqual(route.bounds.maxZ);
      expect(sample.distance).toBeGreaterThanOrEqual(-route.extension.entry - 1e-9);
      expect(sample.distance).toBeLessThanOrEqual(route.length + route.extension.exit + 1e-9);
      expect(sample.progress).toBeGreaterThanOrEqual(0);
      expect(sample.progress).toBeLessThanOrEqual(1);
    }

    for (const progress of [0, 0.25, 0.5, 0.75, 1]) {
      const sample = route.sampleAt(progress);
      expectFiniteSample(sample);
    }

    const midpoint = route.sampleAt(0.5);
    expect(midpoint.position.y).toBeGreaterThanOrEqual(hero!.position.y - 0.5);
    expect(midpoint.position.y).toBeLessThanOrEqual(contact!.position.y + 1);
    expect(route.bounds.width).toBeCloseTo(route.bounds.maxX - route.bounds.minX, 9);
    expect(route.bounds.depth).toBeCloseTo(route.bounds.maxZ - route.bounds.minZ, 9);
    expect(Number.isFinite(route.bounds.center.x)).toBe(true);
    expect(Number.isFinite(route.bounds.center.y)).toBe(true);
    expect(Number.isFinite(route.bounds.center.z)).toBe(true);
  });

  it('usa i default quando mancano gli hint', () => {
    const two = buildRoute([makeStop('hero', 'hero'), makeStop('contact', 'contact')]);

    expect(two.length).toBeCloseTo(ROUTE_DEFAULTS.length, 3);
    expect(two.stops.map((frame) => frame.progress)).toEqual([0, 1]);
    expect(two.stops[1]?.position.x).toBeCloseTo(0, 6);
    expect(two.stops[1]?.position.y).toBeCloseTo(0, 6);
    expect(two.stops[1]?.position.z).toBeCloseTo(-ROUTE_DEFAULTS.length, 6);

    const three = buildRoute([
      makeStop('hero', 'hero'),
      makeStop('about', 'about'),
      makeStop('contact', 'contact'),
    ]);
    expect(three.length).toBeCloseTo(ROUTE_DEFAULTS.length * 2, 3);
    expect(three.stops[1]?.progress).toBeCloseTo(0.5, 3);
    expect(three.stops[2]?.position.z).toBeCloseTo(-ROUTE_DEFAULTS.length * 2, 6);
  });

  it('applica length, turn e rise di ogni tappa', () => {
    const route = buildRoute([
      makeStop('hero', 'hero'),
      makeStop('about', 'about', { length: 12, turn: 0.5, rise: 1.5 }, 'right'),
      makeStop('contact', 'contact', { length: 8, turn: -0.5, rise: -0.5 }),
    ]);

    const [, about, contact] = route.stops;
    expect(about).toBeDefined();
    expect(contact).toBeDefined();

    expect(about!.heading).toBeCloseTo(0.5, 9);
    expect(about!.position.x).toBeCloseTo(12 * Math.sin(0.5), 9);
    expect(about!.position.y).toBeCloseTo(1.5, 9);
    expect(about!.position.z).toBeCloseTo(-12 * Math.cos(0.5), 9);
    expect(about!.layout).toBe('right');

    expect(contact!.heading).toBeCloseTo(0, 9);
    expect(contact!.position.x).toBeCloseTo(about!.position.x, 9);
    expect(contact!.position.y).toBeCloseTo(1, 9);
    expect(contact!.position.z).toBeCloseTo(about!.position.z - 8, 9);

    const firstLeg = Math.hypot(about!.position.x, about!.position.z);
    expect(firstLeg).toBeCloseTo(12, 9);
    expect(route.length).toBeGreaterThanOrEqual(firstLeg + 8 - 1e-6);
    expect(route.length).toBeLessThan(firstLeg + 8 + 4);
  });

  it('si adatta al numero di tappe, da una a molte', () => {
    for (const count of [1, 2, 3, 5, 8, 12]) {
      const input = count === 1 ? [makeStop('solo', 'hero')] : makeStops(count);
      const route = buildRoute(input);

      expect(route.stops).toHaveLength(count);
      expect(route.stops.map((frame) => frame.id)).toEqual(input.map((stop) => stop.id));
      expect(Number.isFinite(route.length)).toBe(true);
      expect(route.length).toBeGreaterThan(0);
      expect(route.samples.length).toBeGreaterThan(count);

      if (count > 1) {
        expect(route.stops[0]?.progress).toBe(0);
        expect(route.stops[count - 1]?.progress).toBe(1);
        for (let index = 1; index < count; index += 1) {
          expect(route.stops[index]!.progress).toBeGreaterThan(route.stops[index - 1]!.progress);
        }
      } else {
        expect(route.stops[0]?.progress).toBe(0);
        expect(route.length).toBeCloseTo(ROUTE_DEFAULTS.length, 3);
      }

      for (const sample of route.samples) {
        expectFiniteSample(sample);
      }
      for (const progress of [0, 0.1, 0.37, 0.63, 0.9, 1]) {
        expectFiniteSample(route.sampleAt(progress));
      }
    }
  });

  it('estende il tracciato oltre la prima e l’ultima tappa', () => {
    const route = buildRoute(stops);
    const first = route.samples[0];
    const last = route.samples[route.samples.length - 1];
    const hero = route.stops[0];
    const contact = route.stops[route.stops.length - 1];

    expect(first).toBeDefined();
    expect(last).toBeDefined();
    expect(first!.distance).toBe(-route.extension.entry);
    expect(last!.distance).toBeCloseTo(route.length + route.extension.exit, 6);
    expect(first!.progress).toBe(0);
    expect(last!.progress).toBe(1);
    expect(route.extension.entry).toBe(ROUTE_DEFAULTS.entryExtension);
    expect(route.extension.exit).toBe(ROUTE_DEFAULTS.exitExtension);

    const heroToFirst = hero!.position.clone().sub(first!.position);
    expect(heroToFirst.length()).toBeCloseTo(route.extension.entry, 5);
    expect(heroToFirst.normalize().dot(hero!.tangent)).toBeCloseTo(1, 5);

    const contactToLast = last!.position.clone().sub(contact!.position);
    expect(contactToLast.length()).toBeCloseTo(route.extension.exit, 5);
    expect(contactToLast.normalize().dot(contact!.tangent)).toBeCloseTo(1, 5);
  });

  it('campiona per progresso e distanza con clamp e interpolazione', () => {
    const route = buildRoute(stops);
    const hero = route.stops[0]!;
    const contact = route.stops[route.stops.length - 1]!;

    expect(route.sampleAt(-3).position.distanceTo(hero.position)).toBeCloseTo(0, 5);
    expect(route.sampleAt(4).position.distanceTo(contact.position)).toBeCloseTo(0, 5);
    expect(route.sampleAt(Number.NaN).position.distanceTo(hero.position)).toBeCloseTo(0, 5);

    expect(route.sampleAtDistance(0).position.distanceTo(hero.position)).toBeCloseTo(0, 5);
    expect(route.sampleAtDistance(route.length).position.distanceTo(contact.position)).toBeCloseTo(
      0,
      5,
    );
    expect(route.sampleAtDistance(-999).distance).toBe(-route.extension.entry);
    expect(route.sampleAtDistance(9999).distance).toBeCloseTo(
      route.length + route.extension.exit,
      6,
    );

    const middle = route.sampleAtDistance(route.length / 2);
    expectFiniteSample(middle);
    expect(middle.distance).toBeCloseTo(route.length / 2, 6);
    expect(middle.progress).toBeGreaterThan(0);
    expect(middle.progress).toBeLessThan(1);

    const samples = [0, 0.2, 0.4, 0.6, 0.8, 1].map((progress) => route.sampleAt(progress));
    for (let index = 1; index < samples.length; index += 1) {
      const previous = samples[index - 1]!;
      const current = samples[index]!;
      expect(current.position.distanceTo(previous.position)).toBeGreaterThan(0);
    }
  });

  it('writeSampleAt scrive in un bersaglio riusabile gli stessi campioni di sampleAt', () => {
    const route = buildRoute(stops);
    const target = {
      position: new THREE.Vector3(),
      tangent: new THREE.Vector3(),
      right: new THREE.Vector3(),
      distance: 0,
      progress: 0,
    };

    for (const raw of [0, 0.137, 0.5, 0.7321, 1, -2, 4, Number.NaN]) {
      const expected = route.sampleAt(raw);
      route.writeSampleAt(raw, target);
      expect(target.position.distanceTo(expected.position)).toBeLessThan(1e-12);
      expect(target.tangent.distanceTo(expected.tangent)).toBeLessThan(1e-12);
      expect(target.right.distanceTo(expected.right)).toBeLessThan(1e-12);
      expect(target.distance).toBeCloseTo(expected.distance, 12);
      expect(target.progress).toBeCloseTo(expected.progress, 12);
      expect(Number.isFinite(target.position.x + target.tangent.y + target.right.z)).toBe(true);
    }

    // Stesso oggetto mutato: nessuna nuova allocazione lato chiamante.
    const before = target.position;
    route.writeSampleAt(0.25, target);
    expect(target.position).toBe(before);
    route.writeSampleAt(0.75, target);
    expect(target.position).toBe(before);
  });

  it('è deterministica e non dipende dai seed delle tappe per la geometria', () => {
    const first = buildRoute(stops);
    const second = buildRoute(stops);
    const reseeded = buildRoute(
      stops.map((stop) => ({ ...stop, scene: { ...stop.scene, seed: stop.scene.seed + 100 } })),
    );

    expect(second.length).toBe(first.length);
    expect(second.samples.length).toBe(first.samples.length);
    expect(second.stops.map((frame) => frame.position.toArray())).toEqual(
      first.stops.map((frame) => frame.position.toArray()),
    );
    expect(second.sampleAt(0.42).position.toArray()).toEqual(
      first.sampleAt(0.42).position.toArray(),
    );
    expect(reseeded.length).toBe(first.length);
    expect(reseeded.sampleAt(0.42).position.toArray()).toEqual(
      first.sampleAt(0.42).position.toArray(),
    );
    expect(reseeded.seed).not.toBe(first.seed);
  });

  it('sanifica hint non validi senza produrre NaN', () => {
    const route = buildRoute([
      makeStop('hero', 'hero'),
      makeStop('about', 'about', {
        length: 0,
        turn: Number.NaN,
        rise: Number.POSITIVE_INFINITY,
      }),
      makeStop('contact', 'contact', {
        length: -5,
        turn: Number.NEGATIVE_INFINITY,
        rise: Number.NaN,
      }),
    ]);

    expect(Number.isFinite(route.length)).toBe(true);
    expect(route.length).toBeGreaterThan(0);
    for (const frame of route.stops) {
      expect(Number.isFinite(frame.position.x)).toBe(true);
      expect(Number.isFinite(frame.position.y)).toBe(true);
      expect(Number.isFinite(frame.position.z)).toBe(true);
      expect(Number.isFinite(frame.heading)).toBe(true);
    }
    for (const sample of route.samples) {
      expectFiniteSample(sample);
    }
    expect(route.length).toBeCloseTo(ROUTE_DEFAULTS.length * 2, 3);
  });

  it('rifiuta un elenco di tappe vuoto', () => {
    expect(() => buildRoute([])).toThrow(/almeno una tappa/);
  });
});
