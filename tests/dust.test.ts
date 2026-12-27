import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { stops } from '@/content/journey';
import type { DriveFrame } from '@/drive/DriveSource';
import { CAR_SPEC } from '@/scene/car/createCar';
import { QUALITY_PROFILES } from '@/scene/quality';
import { ResourceScope } from '@/scene/resources';
import { buildRoute, type JourneyRoute } from '@/scene/route';
import { createDust, DUST, DUST_BUDGETS, type DustSystem } from '@/scene/world/dust';
import { ROAD } from '@/scene/world/road';

const route = buildRoute(stops);
const STEP = 1 / 60;

function makeFrame(routeToUse: JourneyRoute, speed: number, progress = 0.3): DriveFrame {
  const sample = routeToUse.sampleAt(progress);
  return {
    position: sample.position,
    forward: sample.tangent,
    speed,
    acceleration: 0,
    steering: 0,
    progress,
  };
}

function run(
  dust: DustSystem,
  frame: DriveFrame,
  seconds: number,
  step = STEP,
  snap = false,
): boolean {
  const steps = Math.max(1, Math.round(seconds / step));
  let active = dust.activeCount > 0;
  for (let index = 0; index < steps; index += 1) {
    active = dust.update(frame, step, snap);
  }
  return active;
}

function activeMatrices(dust: DustSystem): THREE.Matrix4[] {
  const mesh = dust.mesh;
  if (!mesh) {
    return [];
  }
  const matrices: THREE.Matrix4[] = [];
  for (let index = 0; index < dust.activeCount; index += 1) {
    const matrix = new THREE.Matrix4();
    mesh.getMatrixAt(index, matrix);
    matrices.push(matrix);
  }
  return matrices;
}

describe('createDust', () => {
  it('in qualità bassa non alloca mesh né emette polvere', () => {
    const scope = new ResourceScope();
    const dust = createDust({ seed: 7, quality: QUALITY_PROFILES.low, scope });
    const frame = makeFrame(route, 60);

    expect(dust.mesh).toBeNull();
    expect(dust.capacity).toBe(0);
    expect(dust.activeCount).toBe(0);
    expect(dust.isSettled).toBe(true);
    expect(scope.size).toBe(0);
    for (let index = 0; index < 120; index += 1) {
      expect(dust.update(frame, STEP)).toBe(false);
    }
    expect(dust.activeCount).toBe(0);
    dust.clear();
    scope.dispose();
  });

  it('emette solo oltre la soglia di velocità e si esaurisce da sola a veicolo fermo', () => {
    const scope = new ResourceScope();
    const dust = createDust({ seed: 11, quality: QUALITY_PROFILES.high, scope });
    expect(dust.mesh).not.toBeNull();
    expect(dust.capacity).toBe(DUST.capacity);

    // Sotto e alla soglia: nessuna emissione.
    const below = makeFrame(route, DUST.minSpeed - 0.01);
    run(dust, below, 2);
    expect(dust.activeCount).toBe(0);
    const atThreshold = makeFrame(route, DUST.minSpeed);
    run(dust, atThreshold, 2);
    expect(dust.activeCount).toBe(0);
    expect(dust.isSettled).toBe(true);

    // Sopra soglia: il pool si popola, con count coerente e matrici finite.
    const moving = makeFrame(route, 9);
    expect(run(dust, moving, 0.5)).toBe(true);
    expect(dust.activeCount).toBeGreaterThan(0);
    expect(dust.activeCount).toBeLessThanOrEqual(DUST.capacity);
    expect(dust.isSettled).toBe(false);
    const mesh = dust.mesh;
    expect(mesh?.visible).toBe(true);
    expect(mesh?.count).toBe(dust.activeCount);
    const arrays = mesh?.instanceMatrix.array;
    expect(arrays).toBeDefined();
    if (arrays) {
      for (let index = 0; index < arrays.length; index += 1) {
        expect(Number.isFinite(arrays[index])).toBe(true);
      }
    }
    for (const matrix of activeMatrices(dust)) {
      const scale = new THREE.Vector3().setFromMatrixScale(matrix);
      expect(scale.x).toBeGreaterThan(0);
      expect(Number.isFinite(scale.y)).toBe(true);
    }

    // A velocità 0 i puff muoiono e il sistema torna assestato (il loop può fermarsi).
    const stopped = makeFrame(route, 0);
    for (let index = 0; index < 90; index += 1) {
      dust.update(stopped, STEP);
    }
    expect(dust.activeCount).toBe(0);
    expect(dust.isSettled).toBe(true);
    expect(mesh?.visible).toBe(false);
    expect(mesh?.count).toBe(0);

    // Da fermo non ricompaiono.
    for (let index = 0; index < 120; index += 1) {
      expect(dust.update(stopped, STEP)).toBe(false);
    }
    expect(dust.activeCount).toBe(0);
    scope.dispose();
  });

  it('rispetta la capacità fissa anche ad alta velocità e dopo cicli ripetuti', () => {
    const scope = new ResourceScope();
    const dust = createDust({ seed: 23, quality: QUALITY_PROFILES.medium, scope });
    const fast = makeFrame(route, 85);
    const stopped = makeFrame(route, 0);

    for (let cycle = 0; cycle < 5; cycle += 1) {
      for (let index = 0; index < 120; index += 1) {
        dust.update(fast, 0.1);
        expect(dust.activeCount).toBeLessThanOrEqual(DUST.capacity);
        expect(dust.activeCount).toBeLessThanOrEqual(dust.capacity);
      }
      expect(dust.activeCount).toBeGreaterThan(0);
      run(dust, stopped, 1.2);
      expect(dust.activeCount).toBe(0);
    }
    expect(dust.mesh?.count).toBe(0);
    scope.dispose();
  });

  it('emette dietro le ruote posteriori in avanti e davanti a quelle anteriori in retromarcia', () => {
    const scope = new ResourceScope();
    const dust = createDust({ seed: 41, quality: QUALITY_PROFILES.high, scope });

    for (const [speed, expectedSign] of [
      [20, -1],
      [-20, 1],
    ] as const) {
      const frame = makeFrame(route, speed, 0.4);
      dust.clear();
      // Un solo passo lungo (dt massimo) produce almeno un puff.
      dust.update(frame, 0.1);
      expect(dust.activeCount).toBeGreaterThan(0);

      const forward = new THREE.Vector3(frame.forward.x, 0, frame.forward.z).normalize();
      const right = new THREE.Vector3(-forward.z, 0, forward.x);
      for (const matrix of activeMatrices(dust)) {
        const position = new THREE.Vector3().setFromMatrixPosition(matrix);
        const offset = position.clone().sub(frame.position);
        const along = offset.dot(forward);
        const lateral = offset.dot(right);
        // Davanti/indietro rispetto al centro auto, non oltre la carreggiata.
        expect(along * expectedSign).toBeGreaterThan(0.8);
        const axle = expectedSign < 0 ? CAR_SPEC.rearAxleZ : Math.abs(CAR_SPEC.frontAxleZ);
        expect(Math.abs(along)).toBeGreaterThan(axle - 0.6);
        expect(Math.abs(along)).toBeLessThan(axle + 0.8);
        expect(Math.abs(lateral)).toBeLessThan(CAR_SPEC.trackHalf + 0.35);
        // Sollevata rispetto al piano stradale.
        expect(position.y).toBeGreaterThan(frame.position.y + ROAD.surfaceLift);
      }
    }
    scope.dispose();
  });

  it('in reduced motion o con snap svuota il pool e non emette', () => {
    const scope = new ResourceScope();
    let reduced = false;
    const dust = createDust({
      seed: 53,
      quality: QUALITY_PROFILES.high,
      scope,
      reducedMotion: () => reduced,
    });
    const moving = makeFrame(route, 15);

    run(dust, moving, 0.6);
    expect(dust.activeCount).toBeGreaterThan(0);

    // Snap esplicito (init, resize, reduced motion): tutto sparisce subito.
    expect(dust.update(moving, STEP, true)).toBe(false);
    expect(dust.activeCount).toBe(0);
    expect(dust.isSettled).toBe(true);
    expect(dust.mesh?.visible).toBe(false);

    // Toggle a runtime di reduced motion.
    run(dust, moving, 0.6);
    expect(dust.activeCount).toBeGreaterThan(0);
    reduced = true;
    expect(dust.update(moving, STEP)).toBe(false);
    expect(dust.activeCount).toBe(0);
    for (let index = 0; index < 120; index += 1) {
      dust.update(moving, STEP);
    }
    expect(dust.activeCount).toBe(0);
    expect(dust.mesh?.visible).toBe(false);

    reduced = false;
    run(dust, moving, 0.6);
    expect(dust.activeCount).toBeGreaterThan(0);
    dust.clear();
    expect(dust.activeCount).toBe(0);
    expect(dust.mesh?.count).toBe(0);
    scope.dispose();
  });

  it('differenzia la capacità per tier e applica il budget runtime con setTier', () => {
    const scope = new ResourceScope();
    const medium = createDust({ seed: 17, quality: QUALITY_PROFILES.medium, scope });
    expect(medium.mesh).not.toBeNull();
    expect(medium.capacity).toBe(DUST_BUDGETS.medium);
    expect(medium.capacity).toBeLessThan(DUST.capacity);
    expect(medium.budget).toBe(DUST_BUDGETS.medium);

    const fast = makeFrame(route, 40);
    run(medium, fast, 1.5);
    expect(medium.activeCount).toBeGreaterThan(0);
    expect(medium.activeCount).toBeLessThanOrEqual(DUST_BUDGETS.medium);

    // Tier basso a runtime: pool svuotato, nessuna emissione, mesh nascosta.
    medium.setTier('low');
    expect(medium.budget).toBe(0);
    expect(medium.activeCount).toBe(0);
    expect(medium.mesh?.visible).toBe(false);
    for (let index = 0; index < 60; index += 1) {
      expect(medium.update(fast, STEP)).toBe(false);
    }
    expect(medium.activeCount).toBe(0);

    // Ritorno al tier medio: il pool riparte entro la capacità allocata.
    medium.setTier('medium');
    expect(medium.budget).toBe(DUST_BUDGETS.medium);
    run(medium, fast, 1.5);
    expect(medium.activeCount).toBeGreaterThan(0);
    expect(medium.activeCount).toBeLessThanOrEqual(DUST_BUDGETS.medium);

    // Un tier più alto del capacità allocata non la supera (ceiling iniziale).
    medium.setTier('high');
    expect(medium.budget).toBe(DUST_BUDGETS.medium);
    expect(medium.capacity).toBe(DUST_BUDGETS.medium);

    // Il sistema disabilitato (tier basso iniziale) ignora setTier.
    const disabled = createDust({ seed: 19, quality: QUALITY_PROFILES.low, scope });
    disabled.setTier('high');
    expect(disabled.capacity).toBe(0);
    expect(disabled.budget).toBe(0);
    expect(disabled.mesh).toBeNull();
    scope.dispose();
  });

  it('è deterministico a parità di seed e ignora input non finiti', () => {
    const scopeA = new ResourceScope();
    const scopeB = new ResourceScope();
    const a = createDust({ seed: 99, quality: QUALITY_PROFILES.high, scope: scopeA });
    const b = createDust({ seed: 99, quality: QUALITY_PROFILES.high, scope: scopeB });
    const frame = makeFrame(route, 12);

    run(a, frame, 0.8);
    run(b, frame, 0.8);
    expect(a.activeCount).toBe(b.activeCount);
    const matricesA = activeMatrices(a);
    const matricesB = activeMatrices(b);
    expect(matricesA.length).toBe(matricesB.length);
    for (let index = 0; index < matricesA.length; index += 1) {
      const elementsA = matricesA[index]?.elements;
      const elementsB = matricesB[index]?.elements;
      expect(elementsA).toEqual(elementsB);
    }

    const broken = makeFrame(route, Number.NaN);
    broken.position.set(Number.NaN, Number.NaN, Number.NaN);
    broken.forward.set(0, 0, 0);
    a.update(broken, Number.NaN);
    a.update(broken, 1e9);
    expect(a.activeCount).toBeGreaterThanOrEqual(0);
    expect(a.activeCount).toBeLessThanOrEqual(DUST.capacity);
    const mesh = a.mesh;
    if (mesh) {
      for (const value of mesh.instanceMatrix.array) {
        expect(Number.isFinite(value)).toBe(true);
      }
    }
    scopeA.dispose();
    scopeB.dispose();
  });
});
