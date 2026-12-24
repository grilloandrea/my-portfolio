import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { stops } from '@/content/journey';
import type { DriveFrame } from '@/drive/DriveSource';
import { ScrollDriveSource } from '@/drive/ScrollDriveSource';
import { ResourceScope } from '@/scene/resources';
import { buildRoute, type JourneyRoute } from '@/scene/route';
import { ROAD } from '@/scene/world/road';
import {
  CAR_DYNAMICS,
  computeBrakeTarget,
  computePitchTarget,
  computeRollTarget,
  createCarAnimator,
  type CarAnimator,
} from '@/scene/car/animateCar';
import { CAR_LIGHTING, CAR_SPEC, createCar, type CarRig } from '@/scene/car/createCar';

const route = buildRoute(stops);
const STEP = 1 / 60;

interface RigFixture {
  readonly scope: ResourceScope;
  readonly car: CarRig;
  readonly animator: CarAnimator;
}

function createFixture(): RigFixture {
  const scope = new ResourceScope();
  const car = createCar(scope);
  const animator = createCarAnimator(car);
  return { scope, car, animator };
}

function makeFrame(
  routeToUse: JourneyRoute,
  progress: number,
  overrides: Partial<Omit<DriveFrame, 'position' | 'forward' | 'progress'>> = {},
): DriveFrame {
  const sample = routeToUse.sampleAt(progress);
  return {
    position: sample.position,
    forward: sample.tangent,
    speed: 0,
    acceleration: 0,
    steering: 0,
    progress,
    ...overrides,
  };
}

function expectFiniteVector(vector: THREE.Vector3): void {
  expect(Number.isFinite(vector.x)).toBe(true);
  expect(Number.isFinite(vector.y)).toBe(true);
  expect(Number.isFinite(vector.z)).toBe(true);
}

function expectFiniteQuaternion(quaternion: THREE.Quaternion): void {
  for (const value of quaternion.toArray()) {
    expect(Number.isFinite(value)).toBe(true);
  }
}

function advance(
  animator: CarAnimator,
  frame: DriveFrame,
  seconds: number,
  step = STEP,
  snap = false,
): void {
  const steps = Math.max(1, Math.round(seconds / step));
  for (let index = 0; index < steps; index += 1) {
    animator.update(frame, step, snap);
  }
}

function countMeshes(car: CarRig): { meshes: number; triangles: number; casters: number } {
  let meshes = 0;
  let triangles = 0;
  let casters = 0;
  car.root.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) {
      return;
    }
    meshes += 1;
    casters += object.castShadow ? 1 : 0;
    const geometry = object.geometry;
    const count = geometry.index ? geometry.index.count : geometry.attributes.position.count;
    triangles += count / 3;
  });
  return { meshes, triangles, casters };
}

describe('createCar', () => {
  it('costruisce una coupé procedurale completa con 4 ruote separate', () => {
    const scope = new ResourceScope();
    const car = createCar(scope);

    expect(car.root.name).toBe('car');
    expect(car.body.name).toBe('car-body');
    expect(car.wheels).toHaveLength(4);
    expect(car.wheelRadius).toBe(CAR_SPEC.wheelRadius);
    expect(car.tailMaterial.emissiveIntensity).toBe(CAR_LIGHTING.tailBase);

    const fronts = car.wheels.filter((wheel) => wheel.front);
    const rears = car.wheels.filter((wheel) => !wheel.front);
    expect(fronts).toHaveLength(2);
    expect(rears).toHaveLength(2);
    expect(new Set(car.wheels.map((wheel) => wheel.spinner)).size).toBe(4);
    for (const wheel of car.wheels) {
      expect(wheel.pivot.position.y).toBeCloseTo(CAR_SPEC.wheelRadius, 6);
      expect(wheel.pivot.position.x).toBeCloseTo(wheel.side * CAR_SPEC.trackHalf, 6);
      expect(wheel.pivot.position.z).toBeCloseTo(
        wheel.front ? CAR_SPEC.frontAxleZ : CAR_SPEC.rearAxleZ,
        6,
      );
    }

    const stats = countMeshes(car);
    // 10 mesh statiche fuse per materiale + 4 ruote × 4 parti.
    expect(stats.meshes).toBe(26);
    expect(stats.triangles).toBeGreaterThan(4000);
    expect(stats.triangles).toBeLessThan(9500);
    expect(stats.casters).toBeGreaterThan(18);

    car.root.traverse((object) => {
      if (!(object instanceof THREE.Mesh)) {
        return;
      }
      const geometry = object.geometry;
      expect(geometry.attributes.position.count).toBeGreaterThan(0);
      geometry.computeBoundingBox();
      const box = geometry.boundingBox;
      if (box) {
        expectFiniteVector(box.min);
        expectFiniteVector(box.max);
      }
    });

    scope.dispose();
    scope.dispose();
    expect(scope.isDisposed).toBe(true);
  });

  it('rispetta gli ingombri dichiarati (senza specchietti e scarico)', () => {
    const scope = new ResourceScope();
    const car = createCar(scope);
    const bodyShell = new THREE.Box3();
    const staticGroup = car.body.getObjectByName('car-static');
    expect(staticGroup).toBeDefined();
    if (staticGroup) {
      bodyShell.setFromObject(staticGroup);
    }
    const size = bodyShell.getSize(new THREE.Vector3());
    // Larghezza carrozzeria + specchietti; lunghezza paraurti + terminale di scarico.
    expect(size.x).toBeGreaterThan(CAR_SPEC.width);
    expect(size.x).toBeLessThan(CAR_SPEC.width + 0.18);
    expect(size.z).toBeGreaterThan(CAR_SPEC.length - 0.05);
    expect(size.z).toBeLessThan(CAR_SPEC.length + 0.12);
    // Il bounding box statico include il bordo inferiore dei passaruota sotto il piano stradale.
    expect(size.y).toBeGreaterThan(CAR_SPEC.height - 0.15);
    expect(size.y).toBeLessThan(CAR_SPEC.height + 0.12);
    scope.dispose();
  });
});

describe('createCarAnimator', () => {
  it('aggancia posa e orientamento al DriveFrame, inclusa la pendenza', () => {
    const { scope, car, animator } = createFixture();
    const frame = makeFrame(route, 0.5);
    expect(Math.abs(frame.forward.y)).toBeGreaterThan(0.005);
    animator.update(frame, 0);

    expect(car.root.position.x).toBeCloseTo(frame.position.x, 6);
    expect(car.root.position.y).toBeCloseTo(frame.position.y + ROAD.surfaceLift, 6);
    expect(car.root.position.z).toBeCloseTo(frame.position.z, 6);
    expectFiniteQuaternion(car.root.quaternion);

    const localForward = new THREE.Vector3(0, 0, -1).applyQuaternion(car.root.quaternion);
    const localRight = new THREE.Vector3(1, 0, 0).applyQuaternion(car.root.quaternion);
    const localUp = new THREE.Vector3(0, 1, 0).applyQuaternion(car.root.quaternion);
    expect(localForward.distanceTo(frame.forward)).toBeLessThan(1e-6);
    expect(localRight.y).toBeCloseTo(0, 6);
    expect(localForward.dot(localRight)).toBeCloseTo(0, 6);
    expect(localForward.dot(localUp)).toBeCloseTo(0, 6);

    // Pendenza marcata: la terna segue la tangente, la normale si inclina e la destra resta orizzontale.
    const slope = 0.35;
    frame.forward.set(0, slope, -Math.sqrt(1 - slope * slope));
    animator.update(frame, 0, true);
    const pitchedForward = new THREE.Vector3(0, 0, -1).applyQuaternion(car.root.quaternion);
    const pitchedRight = new THREE.Vector3(1, 0, 0).applyQuaternion(car.root.quaternion);
    const pitchedUp = new THREE.Vector3(0, 1, 0).applyQuaternion(car.root.quaternion);
    expect(pitchedForward.distanceTo(frame.forward)).toBeLessThan(1e-6);
    expect(pitchedRight.y).toBeCloseTo(0, 6);
    expect(pitchedUp.y).toBeCloseTo(Math.sqrt(1 - slope * slope), 6);
    expect(pitchedUp.y).toBeLessThan(0.96);
    expect(pitchedUp.y).toBeGreaterThan(0.9);

    expect(animator.isSettled).toBe(true);
    expect(animator.distance).toBe(0);
    expect(animator.wheelAngle).toBe(0);
    expect(car.tailMaterial.emissiveIntensity).toBeCloseTo(CAR_LIGHTING.tailBase, 6);
    scope.dispose();
  });

  it('ruota le 4 ruote di distanza / raggio, in avanti e in retromarcia', () => {
    const { scope, car, animator } = createFixture();
    const frame = makeFrame(route, 0.3);

    animator.update(frame, 0);
    frame.speed = 12;
    advance(animator, frame, 1);

    expect(animator.distance).toBeCloseTo(12, 6);
    expect(animator.wheelAngle).toBeCloseTo(-12 / car.wheelRadius, 6);
    for (const wheel of car.wheels) {
      expect(wheel.spinner.rotation.x).toBeCloseTo(animator.wheelAngle, 6);
    }

    // Ogni passo: rotazione = −speed × dt / raggio, senza slittamento.
    const beforeAngle = animator.wheelAngle;
    frame.speed = -8;
    animator.update(frame, STEP);
    expect(animator.wheelAngle - beforeAngle).toBeCloseTo((8 * STEP) / car.wheelRadius, 6);

    advance(animator, frame, 0.5);
    // 1 passo già eseguito + 30 passi di advance.
    expect(animator.distance).toBeCloseTo(12 - 8 * 31 * STEP, 5);
    expect(animator.wheelAngle).toBeCloseTo(-animator.distance / car.wheelRadius, 6);
    expect(animator.wheelAngle).toBeGreaterThan(beforeAngle);

    // A veicolo fermo la rotazione non cambia.
    const stoppedAngle = animator.wheelAngle;
    frame.speed = 0;
    advance(animator, frame, 0.5);
    expect(animator.wheelAngle).toBe(stoppedAngle);
    for (const wheel of car.wheels) {
      expect(wheel.spinner.rotation.x).toBe(stoppedAngle);
    }
    scope.dispose();
  });

  it('sterza solo le ruote anteriori in base a DriveFrame.steering', () => {
    const { scope, car, animator } = createFixture();
    const frame = makeFrame(route, 0.25);
    animator.update(frame, 0);

    frame.steering = 0.8;
    frame.speed = 6;
    animator.update(frame, STEP);
    const expected = -0.8 * CAR_DYNAMICS.maxSteerAngle;
    for (const wheel of car.wheels) {
      if (wheel.front) {
        expect(wheel.pivot.rotation.y).toBeCloseTo(expected, 6);
      } else {
        expect(wheel.pivot.rotation.y).toBe(0);
      }
    }

    frame.steering = -0.4;
    animator.update(frame, STEP);
    expect(car.wheels[0]?.pivot.rotation.y).toBeCloseTo(0.4 * CAR_DYNAMICS.maxSteerAngle, 6);
    expect(car.wheels[1]?.pivot.rotation.y).toBeCloseTo(0.4 * CAR_DYNAMICS.maxSteerAngle, 6);

    frame.steering = 9;
    animator.update(frame, STEP);
    expect(car.wheels[0]?.pivot.rotation.y).toBeCloseTo(-CAR_DYNAMICS.maxSteerAngle, 6);
    frame.steering = -9;
    animator.update(frame, STEP);
    expect(car.wheels[1]?.pivot.rotation.y).toBeCloseTo(CAR_DYNAMICS.maxSteerAngle, 6);
    scope.dispose();
  });

  it('limita e smorza rollio e beccheggio senza overshoot', () => {
    expect(computeRollTarget(1000, 1)).toBeCloseTo(CAR_DYNAMICS.maxRoll, 9);
    expect(computeRollTarget(-1000, -1)).toBeCloseTo(CAR_DYNAMICS.maxRoll, 9);
    expect(computeRollTarget(1000, -1)).toBeCloseTo(-CAR_DYNAMICS.maxRoll, 9);
    expect(computeRollTarget(Number.NaN, 1)).toBe(0);
    expect(computeRollTarget(8, Number.NaN)).toBe(0);
    expect(computePitchTarget(1000)).toBeCloseTo(CAR_DYNAMICS.maxPitch, 9);
    expect(computePitchTarget(-1000)).toBeCloseTo(-CAR_DYNAMICS.maxPitch, 9);
    expect(computePitchTarget(Number.NaN)).toBe(0);

    const { scope, car, animator } = createFixture();
    const frame = makeFrame(route, 0.3);
    animator.update(frame, 0);

    frame.speed = 30;
    frame.steering = 0.7;
    frame.acceleration = 9;
    const rollTarget = computeRollTarget(frame.speed, frame.steering);
    const pitchTarget = computePitchTarget(frame.acceleration);
    let previousRoll = 0;
    let previousPitch = 0;
    for (let index = 0; index < 120; index += 1) {
      animator.update(frame, STEP);
      expect(animator.roll).toBeGreaterThanOrEqual(previousRoll - 1e-9);
      expect(animator.pitch).toBeGreaterThanOrEqual(previousPitch - 1e-9);
      expect(animator.roll).toBeLessThanOrEqual(CAR_DYNAMICS.maxRoll + 1e-9);
      expect(Math.abs(animator.pitch)).toBeLessThanOrEqual(CAR_DYNAMICS.maxPitch + 1e-9);
      previousRoll = animator.roll;
      previousPitch = animator.pitch;
    }
    expect(animator.roll).toBeGreaterThan(rollTarget * 0.98);
    expect(animator.pitch).toBeGreaterThan(pitchTarget * 0.98);
    expect(animator.roll).toBeLessThanOrEqual(CAR_DYNAMICS.maxRoll + 1e-9);
    expect(animator.pitch).toBeLessThanOrEqual(CAR_DYNAMICS.maxPitch + 1e-9);
    expect(car.body.rotation.z).toBeCloseTo(animator.roll, 9);
    expect(car.body.rotation.x).toBeCloseTo(animator.pitch, 9);

    // In frenata il beccheggio cambia segno e resta limitato.
    frame.acceleration = -40;
    advance(animator, frame, 0.8);
    expect(animator.pitch).toBeCloseTo(-CAR_DYNAMICS.maxPitch, 4);
    expect(Math.abs(car.body.rotation.x)).toBeLessThanOrEqual(CAR_DYNAMICS.maxPitch + 1e-9);

    // Indipendenza dal frame rate dello smorzamento.
    const coarse = createFixture();
    const fine = createFixture();
    const coarseFrame = makeFrame(route, 0.3, { speed: 30, steering: 0.6, acceleration: 7 });
    const fineFrame = makeFrame(route, 0.3, { speed: 30, steering: 0.6, acceleration: 7 });
    coarse.animator.update(coarseFrame, 0);
    fine.animator.update(fineFrame, 0);
    advance(coarse.animator, coarseFrame, 0.35, 1 / 30);
    advance(fine.animator, fineFrame, 0.35, 1 / 120);
    expect(Math.abs(coarse.animator.roll - fine.animator.roll)).toBeLessThan(0.002);
    expect(Math.abs(coarse.animator.pitch - fine.animator.pitch)).toBeLessThan(0.001);

    scope.dispose();
    coarse.scope.dispose();
    fine.scope.dispose();
  });

  it('accende le luci posteriori in frenata, anche in retromarcia, e le spegne a riposo', () => {
    expect(computeBrakeTarget(10, 0)).toBe(0);
    expect(computeBrakeTarget(10, -1)).toBe(0);
    expect(computeBrakeTarget(10, -10)).toBe(1);
    expect(computeBrakeTarget(-8, 6)).toBe(1);
    expect(computeBrakeTarget(-8, -6)).toBe(0);
    expect(computeBrakeTarget(0.05, -50)).toBe(0);
    expect(computeBrakeTarget(Number.NaN, -50)).toBe(0);

    const { scope, car, animator } = createFixture();
    const frame = makeFrame(route, 0.2, { speed: 10, acceleration: 0 });
    animator.update(frame, 0);
    expect(animator.isBraking).toBe(false);
    expect(car.tailMaterial.emissiveIntensity).toBeCloseTo(CAR_LIGHTING.tailBase, 6);

    frame.acceleration = -18;
    let previousLevel = 0;
    for (let index = 0; index < 40; index += 1) {
      animator.update(frame, STEP);
      expect(animator.brakeLevel).toBeGreaterThanOrEqual(previousLevel - 1e-9);
      previousLevel = animator.brakeLevel;
    }
    expect(animator.isBraking).toBe(true);
    expect(animator.brakeLevel).toBeCloseTo(1, 4);
    expect(car.tailMaterial.emissiveIntensity).toBeCloseTo(CAR_LIGHTING.tailBrake, 4);

    // Retromarcia in decelerazione: ancora stop.
    frame.speed = -6;
    frame.acceleration = 12;
    animator.update(frame, STEP);
    expect(animator.isBraking).toBe(true);

    // Accelerazione contraria ma velocità sotto la soglia: niente stop.
    frame.speed = 0.05;
    frame.acceleration = -50;
    animator.update(frame, STEP);
    expect(animator.isBraking).toBe(false);

    frame.speed = 0;
    frame.acceleration = 0;
    frame.steering = 0;
    advance(animator, frame, 1.2);
    expect(animator.isBraking).toBe(false);
    expect(animator.brakeLevel).toBe(0);
    expect(car.tailMaterial.emissiveIntensity).toBeCloseTo(CAR_LIGHTING.tailBase, 6);
    expect(animator.isSettled).toBe(true);
    scope.dispose();
  });

  it('in snap (reduced motion) si aggancia senza inerzia e senza far girare le ruote', () => {
    const { scope, car, animator } = createFixture();
    const start = makeFrame(route, 0.15, { speed: 25, steering: 0.6, acceleration: 8 });
    animator.update(start, 0);
    advance(animator, start, 0.4);
    expect(Math.abs(animator.roll)).toBeGreaterThan(0.01);
    expect(Math.abs(animator.pitch)).toBeGreaterThan(0.01);
    const distanceBefore = animator.distance;
    const angleBefore = animator.wheelAngle;

    const jump = makeFrame(route, 0.82);
    animator.update(jump, STEP, true);
    expect(car.root.position.x).toBeCloseTo(jump.position.x, 6);
    expect(car.root.position.z).toBeCloseTo(jump.position.z, 6);
    expect(animator.roll).toBe(0);
    expect(animator.pitch).toBe(0);
    expect(animator.brakeLevel).toBe(0);
    expect(animator.isBraking).toBe(false);
    expect(animator.isSettled).toBe(true);
    expect(animator.distance).toBe(distanceBefore);
    expect(animator.wheelAngle).toBe(angleBefore);
    expect(car.wheels[0]?.pivot.rotation.y).toBe(0);
    expect(car.tailMaterial.emissiveIntensity).toBeCloseTo(CAR_LIGHTING.tailBase, 6);
    scope.dispose();
  });

  it('sopravvive a input non finiti e dopo dispose congela lo stato', () => {
    const { scope, car, animator } = createFixture();
    const frame = makeFrame(route, 0.2);
    animator.update(frame, 0);
    const positionBefore = car.root.position.clone();

    frame.position.set(Number.NaN, Number.NaN, Number.NaN);
    frame.forward.set(0, 0, 0);
    frame.speed = Number.NaN;
    frame.acceleration = Number.POSITIVE_INFINITY;
    frame.steering = Number.NaN;
    animator.update(frame, Number.NaN);
    expectFiniteVector(car.root.position);
    expectFiniteVector(positionBefore);
    expectFiniteQuaternion(car.root.quaternion);
    expect(Number.isFinite(animator.roll)).toBe(true);
    expect(Number.isFinite(animator.pitch)).toBe(true);
    expect(Number.isFinite(animator.wheelAngle)).toBe(true);
    expect(Number.isFinite(car.body.rotation.x)).toBe(true);
    expect(Number.isFinite(car.body.rotation.z)).toBe(true);
    expect(car.root.position.distanceTo(positionBefore)).toBeLessThan(1e-9);

    const tailBefore = car.tailMaterial.emissiveIntensity;
    animator.dispose();
    animator.dispose();
    const moved = makeFrame(route, 0.7, { speed: 30, acceleration: -20, steering: 1 });
    animator.update(moved, STEP);
    expect(car.tailMaterial.emissiveIntensity).toBe(tailBefore);
    expect(car.root.position.distanceTo(positionBefore)).toBeLessThan(1e-9);
    scope.dispose();
  });

  it('segue il drive reale lungo curva, pendenza e retromarcia senza slittamenti', () => {
    let target = 0.2;
    const drive = new ScrollDriveSource({ route, getTargetU: () => target });
    const { scope, car, animator } = createFixture();

    let frame = drive.update(0);
    animator.update(frame, 0, false);
    expect(animator.distance).toBe(0);

    target = 0.8;
    let maxAbsRoll = 0;
    let maxAbsPitch = 0;
    let sawForwardSpeed = false;
    let sawBraking = false;
    let sawDustLevelBrake = 0;
    for (let index = 0; index < 360; index += 1) {
      frame = drive.update(STEP);
      animator.update(frame, STEP, false);
      if (frame.speed > 0.5) {
        sawForwardSpeed = true;
      }
      if (animator.isBraking) {
        sawBraking = true;
      }
      sawDustLevelBrake = Math.max(sawDustLevelBrake, animator.brakeLevel);
      maxAbsRoll = Math.max(maxAbsRoll, Math.abs(animator.roll));
      maxAbsPitch = Math.max(maxAbsPitch, Math.abs(animator.pitch));
      expect(animator.roll).toBeLessThanOrEqual(CAR_DYNAMICS.maxRoll + 1e-9);
      expect(Math.abs(animator.pitch)).toBeLessThanOrEqual(CAR_DYNAMICS.maxPitch + 1e-9);
      expect(animator.wheelAngle).toBeCloseTo(-animator.distance / car.wheelRadius, 9);
      expect(car.root.position.x).toBeCloseTo(frame.position.x, 6);
      expect(car.root.position.z).toBeCloseTo(frame.position.z, 6);
      expect(car.root.position.y).toBeCloseTo(frame.position.y + ROAD.surfaceLift, 6);
      expect(Number.isFinite(animator.distance)).toBe(true);
    }
    expect(sawForwardSpeed).toBe(true);
    expect(sawBraking).toBe(true);
    expect(sawDustLevelBrake).toBeGreaterThan(0.9);
    expect(maxAbsRoll).toBeGreaterThan(0.01);
    expect(maxAbsRoll).toBeLessThanOrEqual(CAR_DYNAMICS.maxRoll + 1e-9);
    expect(maxAbsPitch).toBeGreaterThan(0.01);
    expect(maxAbsPitch).toBeLessThanOrEqual(CAR_DYNAMICS.maxPitch + 1e-9);
    expect(animator.distance).toBeGreaterThan(10);

    // Una volta assestato, il veicolo è fermo: ruote e distance non cambiano più.
    for (let index = 0; index < 360; index += 1) {
      frame = drive.update(STEP);
      animator.update(frame, STEP, false);
    }
    expect(drive.isSettled).toBe(true);
    expect(animator.isSettled).toBe(true);
    expect(frame.speed).toBe(0);
    expect(animator.roll).toBe(0);
    expect(animator.pitch).toBe(0);
    expect(animator.brakeLevel).toBe(0);
    expect(animator.isBraking).toBe(false);
    const settledDistance = animator.distance;
    const settledAngle = animator.wheelAngle;
    for (let index = 0; index < 60; index += 1) {
      frame = drive.update(STEP);
      animator.update(frame, STEP, false);
    }
    expect(animator.distance).toBe(settledDistance);
    expect(animator.wheelAngle).toBe(settledAngle);

    // Retromarcia: distanza e rotazione tornano indietro.
    target = 0.35;
    let sawReverseSpeed = false;
    for (let index = 0; index < 180; index += 1) {
      frame = drive.update(STEP);
      animator.update(frame, STEP, false);
      if (frame.speed < -0.5) {
        sawReverseSpeed = true;
      }
      expect(animator.wheelAngle).toBeCloseTo(-animator.distance / car.wheelRadius, 9);
    }
    expect(sawReverseSpeed).toBe(true);
    expect(animator.distance).toBeLessThan(settledDistance);
    expect(animator.wheelAngle).toBeGreaterThan(settledAngle);
    scope.dispose();
    drive.dispose();
  });
});
