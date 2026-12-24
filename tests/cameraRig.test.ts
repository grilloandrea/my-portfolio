import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { stops } from '@/content/journey';
import type { DriveFrame } from '@/drive/DriveSource';
import {
  CAMERA_FRAMING,
  createCameraRig,
  measureSafeFraction,
  type CameraViewport,
} from '@/scene/cameraRig';
import { SCENE_FAR, SCENE_FOV, SCENE_NEAR } from '@/scene/renderer';
import { buildRoute } from '@/scene/route';

const route = buildRoute(stops);
const OVERLAY_VIEWPORT: CameraViewport = {
  width: 1440,
  height: 828,
  overlay: true,
  safeFraction: measureSafeFraction(1440, 16),
};
const COMPACT_VIEWPORT: CameraViewport = {
  width: 390,
  height: 354,
  overlay: false,
  safeFraction: 0.5,
};

function makeCamera(): THREE.PerspectiveCamera {
  return new THREE.PerspectiveCamera(
    SCENE_FOV,
    OVERLAY_VIEWPORT.width / OVERLAY_VIEWPORT.height,
    SCENE_NEAR,
    SCENE_FAR,
  );
}

function makeFrame(progress: number): DriveFrame {
  const sample = route.sampleAt(progress);
  return {
    position: sample.position.clone(),
    forward: sample.tangent.clone(),
    speed: 0,
    acceleration: 0,
    steering: 0,
    progress,
  };
}

function horizontalAxes(progress: number): { forward: THREE.Vector3; right: THREE.Vector3 } {
  const sample = route.sampleAt(progress);
  const forward = new THREE.Vector3(sample.tangent.x, 0, sample.tangent.z).normalize();
  const right = new THREE.Vector3(-forward.z, 0, forward.x);
  return { forward, right };
}

function expectFiniteCamera(camera: THREE.PerspectiveCamera): void {
  for (const value of camera.position.toArray()) {
    expect(Number.isFinite(value)).toBe(true);
  }
  for (const value of camera.quaternion.toArray()) {
    expect(Number.isFinite(value)).toBe(true);
  }
}

function expectedSide(progress: number): number {
  let side = route.stops[0]?.layout === 'left' ? -1 : 1;
  for (const stop of route.stops) {
    if (stop.progress <= progress + 1e-6) {
      side = stop.layout === 'left' ? -1 : 1;
    }
  }
  return side;
}

describe('measureSafeFraction', () => {
  it('calcola la safe area desktop opposta al pannello', () => {
    expect(measureSafeFraction(1440, 16)).toBeCloseTo(0.7458, 4);
    expect(measureSafeFraction(1920, 16)).toBeCloseTo(0.6844, 4);
    expect(measureSafeFraction(800, 16)).toBeGreaterThan(0.5);
    expect(measureSafeFraction(800, 16)).toBeLessThanOrEqual(1);
    // Sotto la larghezza del pannello+gutters la safe area non esiste: centro.
    expect(measureSafeFraction(600, 16)).toBe(0.5);
    expect(measureSafeFraction(1440, Number.NaN)).toBe(measureSafeFraction(1440, 16));
    expect(measureSafeFraction(1440, 20)).toBeGreaterThan(measureSafeFraction(1440, 16));
    expect(measureSafeFraction(0, 16)).toBe(0.5);
    expect(measureSafeFraction(Number.NaN, 16)).toBe(0.5);
  });
});

describe('createCameraRig (follow provvisoria)', () => {
  it('sulla tappa hero riproduce l’inquadratura statica del #4', () => {
    const camera = makeCamera();
    const rig = createCameraRig(camera, route);
    rig.setViewport(OVERLAY_VIEWPORT);
    const frame = makeFrame(0);
    rig.update(frame, 0, true);

    const sample = route.sampleAt(0);
    const { forward, right } = horizontalAxes(0);
    const framing = CAMERA_FRAMING.overlay;
    const expected = sample.position
      .clone()
      .addScaledVector(forward, -framing.back)
      .addScaledVector(right, -framing.lateral)
      .addScaledVector(new THREE.Vector3(0, 1, 0), framing.up);

    expect(camera.position.distanceTo(expected)).toBeLessThan(1e-6);
    expect(camera.position.y).toBeCloseTo(sample.position.y + framing.up, 6);
    expect(rig.isSettled).toBe(true);
    expectFiniteCamera(camera);

    const viewDirection = camera.getWorldDirection(new THREE.Vector3());
    expect(viewDirection.dot(forward)).toBeGreaterThan(0.5);
  });

  it('in vista compatta usa un lato ridotto e nessuno spostamento orizzontale', () => {
    const camera = makeCamera();
    const rig = createCameraRig(camera, route);
    rig.setViewport(COMPACT_VIEWPORT);
    const frame = makeFrame(0);
    rig.update(frame, 0, true);

    const sample = route.sampleAt(0);
    const { forward, right } = horizontalAxes(0);
    const framing = CAMERA_FRAMING.compact;
    const offset = camera.position.clone().sub(sample.position);
    expect(offset.dot(forward)).toBeCloseTo(-framing.back, 5);
    expect(offset.dot(right)).toBeCloseTo(-framing.lateral, 5);
    expect(offset.y).toBeCloseTo(framing.up, 6);
    expectFiniteCamera(camera);
  });

  it('segue il percorso mantenendo il punto davanti alla camera', () => {
    const camera = makeCamera();
    const rig = createCameraRig(camera, route);
    rig.setViewport(OVERLAY_VIEWPORT);
    const positions: THREE.Vector3[] = [];

    for (const progress of [0, 0.25, 0.5, 0.75, 1]) {
      const frame = makeFrame(progress);
      rig.update(frame, 0, true);
      expectFiniteCamera(camera);
      const sample = route.sampleAt(progress);
      const { forward, right } = horizontalAxes(progress);
      const offset = camera.position.clone().sub(sample.position);
      expect(offset.dot(forward)).toBeCloseTo(-CAMERA_FRAMING.overlay.back, 5);
      expect(offset.y).toBeCloseTo(CAMERA_FRAMING.overlay.up, 6);
      expect(offset.dot(right)).toBeCloseTo(
        expectedSide(progress) * CAMERA_FRAMING.overlay.lateral,
        5,
      );
      const view = camera.getWorldDirection(new THREE.Vector3());
      expect(view.dot(forward)).toBeGreaterThan(0.5);
      positions.push(camera.position.clone());
    }

    for (let index = 1; index < positions.length; index += 1) {
      expect(positions[index]!.distanceTo(positions[index - 1]!)).toBeGreaterThan(5);
    }
  });

  it('attraversa con continuità il cambio di lato tra tappe con layout opposti', () => {
    const camera = makeCamera();
    const rig = createCameraRig(camera, route);
    rig.setViewport(OVERLAY_VIEWPORT);
    // Si parte dalla tappa hero (pannello a sinistra): lato camera = -1.
    rig.update(makeFrame(0), 0, true);

    const about = route.stops[1];
    expect(about?.layout).toBe('right');
    const progress = about?.progress ?? 0.2;
    const { right } = horizontalAxes(progress);
    const sample = route.sampleAt(progress);
    const lateralOffset = (): number => camera.position.clone().sub(sample.position).dot(right);

    // Il punto sul percorso cambia (tappa about, pannello a destra) ma il lato camera
    // deve migrare con continuità da -1 a +1: nessun teletrasporto in un frame.
    const moved = makeFrame(progress);
    rig.update(moved, 1 / 60, false);
    const afterOneFrame = lateralOffset();
    expect(afterOneFrame).toBeGreaterThan(-CAMERA_FRAMING.overlay.lateral + 0.1);
    expect(afterOneFrame).toBeLessThan(0);
    expect(rig.isSettled).toBe(false);

    let previous = afterOneFrame;
    for (let index = 0; index < 240; index += 1) {
      rig.update(moved, 1 / 60, false);
      const current = lateralOffset();
      expect(Number.isFinite(current)).toBe(true);
      expect(current).toBeGreaterThanOrEqual(previous - 1e-9);
      expect(current - previous).toBeLessThan(1);
      previous = current;
    }
    expect(rig.isSettled).toBe(true);
    expect(lateralOffset()).toBeCloseTo(CAMERA_FRAMING.overlay.lateral, 4);
    expectFiniteCamera(camera);

    // Con snap (reduced motion / init) il lato si aggancia subito, senza transizione.
    const rigSnap = createCameraRig(makeCamera(), route);
    rigSnap.setViewport(OVERLAY_VIEWPORT);
    rigSnap.update(moved, 0, true);
    expect(rigSnap.isSettled).toBe(true);
  });

  it('ignora viewport non validi e progressi non finiti senza NaN', () => {
    const camera = makeCamera();
    const rig = createCameraRig(camera, route);
    rig.setViewport({ width: 0, height: -10, overlay: true, safeFraction: 2 });
    rig.setViewport({ width: 1440, height: 828, overlay: true, safeFraction: Number.NaN });
    const frame = makeFrame(0);
    frame.progress = Number.NaN;
    rig.update(frame, Number.NaN, true);
    expectFiniteCamera(camera);
  });
});
