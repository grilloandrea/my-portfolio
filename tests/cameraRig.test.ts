import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { LANDMARK_KINDS } from '@/content/types';
import { stops } from '@/content/journey';
import type { DriveFrame } from '@/drive/DriveSource';
import {
  CAMERA_FRAMING,
  CAMERA_SHOTS,
  createCameraRig,
  measureSafeFraction,
  type CameraRig,
  type CameraViewport,
} from '@/scene/cameraRig';
import { SCENE_FAR, SCENE_FOV, SCENE_NEAR } from '@/scene/renderer';
import { buildRoute, type RouteStopFrame } from '@/scene/route';
import { planLandmarks, type LandmarkSite } from '@/scene/world/landmarks';

const route = buildRoute(stops);
const plan = planLandmarks(route);
const UP = new THREE.Vector3(0, 1, 0);

function makeViewport(width: number, height: number, overlay: boolean, rem = 16): CameraViewport {
  return {
    width,
    height,
    overlay,
    safeFraction: overlay ? measureSafeFraction(width, rem, CAMERA_FRAMING.panelWidthRem) : 0.5,
    wideSafeFraction: overlay
      ? measureSafeFraction(width, rem, CAMERA_FRAMING.panelWideWidthRem)
      : 0.5,
  };
}

const OVERLAY_VIEWPORTS = [
  makeViewport(1440, 828, true),
  makeViewport(1366, 696, true),
  makeViewport(1280, 648, true),
];
const COMPACT_VIEWPORTS = [
  makeViewport(390, 270, false),
  makeViewport(360, 252, false),
  makeViewport(768, 300, false),
];

function makeCamera(viewport: CameraViewport): THREE.PerspectiveCamera {
  return new THREE.PerspectiveCamera(
    SCENE_FOV,
    viewport.width / viewport.height,
    SCENE_NEAR,
    SCENE_FAR,
  );
}

function makeRig(viewport: CameraViewport): {
  camera: THREE.PerspectiveCamera;
  rig: CameraRig;
} {
  const camera = makeCamera(viewport);
  const rig = createCameraRig(camera, route);
  rig.setViewport(viewport);
  return { camera, rig };
}

function makeFrame(progress: number, targetProgress = progress): DriveFrame {
  const sample = route.sampleAt(progress);
  return {
    position: sample.position.clone(),
    forward: sample.tangent.clone(),
    speed: 0,
    acceleration: 0,
    steering: 0,
    progress,
    targetProgress,
  };
}

function horizontalAxes(progress: number): {
  forward: THREE.Vector3;
  right: THREE.Vector3;
} {
  const sample = route.sampleAt(progress);
  const forward = new THREE.Vector3(sample.tangent.x, 0, sample.tangent.z).normalize();
  const right = new THREE.Vector3(-forward.z, 0, forward.x);
  return { forward, right };
}

interface PixelBox {
  readonly minX: number;
  readonly maxX: number;
  readonly minY: number;
  readonly maxY: number;
}

function projectPoints(
  camera: THREE.PerspectiveCamera,
  viewport: CameraViewport,
  points: readonly THREE.Vector3[],
): PixelBox {
  camera.updateMatrixWorld(true);
  let minX = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  let minY = Number.POSITIVE_INFINITY;
  let maxY = Number.NEGATIVE_INFINITY;
  for (const point of points) {
    const ndc = point.clone().project(camera);
    expect(Number.isFinite(ndc.x)).toBe(true);
    expect(Number.isFinite(ndc.y)).toBe(true);
    expect(ndc.z).toBeGreaterThan(-1);
    expect(ndc.z).toBeLessThan(1);
    const x = (ndc.x * 0.5 + 0.5) * viewport.width;
    const y = (1 - (ndc.y * 0.5 + 0.5)) * viewport.height;
    minX = Math.min(minX, x);
    maxX = Math.max(maxX, x);
    minY = Math.min(minY, y);
    maxY = Math.max(maxY, y);
  }
  return { minX, maxX, minY, maxY };
}

/** Ingombro del camper (4,64 × 2,0 × 2,30) nella terna orizzontale della tappa. */
function camperCorners(stop: RouteStopFrame): THREE.Vector3[] {
  const { forward, right } = horizontalAxes(stop.progress);
  const corners: THREE.Vector3[] = [];
  for (const along of [-2.32, 2.32]) {
    for (const side of [-1, 1]) {
      for (const up of [0, 2.3]) {
        corners.push(
          stop.position
            .clone()
            .addScaledVector(forward, along)
            .addScaledVector(right, side)
            .addScaledVector(UP, up),
        );
      }
    }
  }
  return corners;
}

/** Punti chiave del landmark della tappa (centro piazzola, bandiera, cartello). */
function landmarkKeyPoints(site: LandmarkSite): THREE.Vector3[] {
  return [
    site.center.clone().addScaledVector(UP, 1.4),
    site.center.clone().addScaledVector(UP, 2.4),
    site.flag.anchor.clone(),
    site.sign.position.clone(),
  ];
}

/** Finestra orizzontale in px della safe area opposta al pannello (overlay). */
function safeWindow(
  stop: RouteStopFrame,
  viewport: CameraViewport,
): {
  left: number;
  right: number;
} {
  const base = stop.kind === 'projects' ? viewport.wideSafeFraction : viewport.safeFraction;
  const panelBlock = (2 * base - 1) * viewport.width;
  return stop.layout === 'left'
    ? { left: panelBlock, right: viewport.width }
    : { left: 0, right: viewport.width - panelBlock };
}

function expectFiniteCamera(camera: THREE.PerspectiveCamera): void {
  for (const value of camera.position.toArray()) {
    expect(Number.isFinite(value)).toBe(true);
  }
  for (const value of camera.quaternion.toArray()) {
    expect(Number.isFinite(value)).toBe(true);
  }
  expect(camera.fov).toBe(SCENE_FOV);
}

function lateralOffsetFrom(
  camera: THREE.PerspectiveCamera,
  frame: DriveFrame,
  progress: number,
): number {
  const { right } = horizontalAxes(progress);
  return camera.position.clone().sub(frame.position).dot(right);
}

function pitchDownDegrees(camera: THREE.PerspectiveCamera): number {
  const direction = camera.getWorldDirection(new THREE.Vector3());
  return THREE.MathUtils.radToDeg(Math.asin(-direction.y));
}

describe('measureSafeFraction', () => {
  it('calcola la safe area desktop opposta al pannello standard', () => {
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

  it('gestisce il pannello largo di Progetti e valori non validi', () => {
    const standard = measureSafeFraction(1440, 16, CAMERA_FRAMING.panelWidthRem);
    const wide = measureSafeFraction(1440, 16, CAMERA_FRAMING.panelWideWidthRem);
    expect(wide).toBeCloseTo(0.7736, 4);
    expect(wide).toBeGreaterThan(standard);
    expect(measureSafeFraction(1440, 16, Number.NaN)).toBe(standard);
    expect(measureSafeFraction(1440, 16, 0)).toBe(standard);
    expect(measureSafeFraction(1440, 16, -10)).toBe(standard);
  });
});

describe('CAMERA_SHOTS', () => {
  it('definisce shot overlay e compact finiti per ogni landmark registrato', () => {
    for (const kind of LANDMARK_KINDS) {
      const set = CAMERA_SHOTS[kind];
      expect(set).toBeDefined();
      for (const frame of [set.overlay, set.compact]) {
        for (const value of [
          frame.back,
          frame.height,
          frame.lateral,
          frame.lookAhead,
          frame.lookUp,
          frame.lookSide,
        ]) {
          expect(Number.isFinite(value)).toBe(true);
        }
        expect(frame.back).toBeGreaterThan(8);
        expect(frame.height).toBeGreaterThan(4);
        expect(frame.lookAhead).toBeGreaterThan(3);
      }
      // La vista compatta è sempre più alta di quella desktop.
      expect(set.compact.height).toBeGreaterThan(set.overlay.height);
      expect(set.overlay.safeAim).toBeGreaterThan(0);
    }
  });
});

describe('createCameraRig — shot desktop', () => {
  it('tiene camper e landmark nella safe area opposta al pannello a 1440, 1366 e 1280', () => {
    for (const viewport of OVERLAY_VIEWPORTS) {
      for (const stop of route.stops) {
        const site = plan.sites[stop.index];
        expect(site).toBeDefined();
        if (!site) {
          continue;
        }
        const { camera, rig } = makeRig(viewport);
        rig.update(makeFrame(stop.progress), 0, true);
        expect(rig.isSettled).toBe(true);
        expectFiniteCamera(camera);

        const win = safeWindow(stop, viewport);
        const car = projectPoints(camera, viewport, camperCorners(stop));
        expect(car.minX).toBeGreaterThanOrEqual(win.left + 24);
        expect(car.maxX).toBeLessThanOrEqual(win.right - 24);
        expect(car.minY).toBeGreaterThanOrEqual(viewport.height * 0.35);
        expect(car.maxY).toBeLessThanOrEqual(viewport.height - 24);

        const keys = projectPoints(camera, viewport, landmarkKeyPoints(site));
        expect(keys.minX).toBeGreaterThanOrEqual(win.left + 8);
        expect(keys.maxX).toBeLessThanOrEqual(win.right - 8);
        expect(keys.minY).toBeGreaterThanOrEqual(8);
        expect(keys.maxY).toBeLessThanOrEqual(viewport.height - 8);

        if (stop.landmark === 'gate') {
          expect(site.archBase).toBeDefined();
          const archBase = site.archBase;
          if (!archBase) {
            continue;
          }
          const beam = [
            new THREE.Vector3(0, 3.79, -5.13).applyMatrix4(archBase),
            new THREE.Vector3(0, 4.5, -5.13).applyMatrix4(archBase),
            new THREE.Vector3(0, 3.79, 5.13).applyMatrix4(archBase),
            new THREE.Vector3(0, 4.5, 5.13).applyMatrix4(archBase),
          ];
          const arch = projectPoints(camera, viewport, beam);
          expect(arch.minX).toBeGreaterThanOrEqual(0);
          expect(arch.maxX).toBeLessThanOrEqual(viewport.width - 8);
          expect(arch.minY).toBeGreaterThanOrEqual(8);
        }
      }
    }
  });

  it('mette la camera sul lato del pannello e applica il pannello largo a Progetti', () => {
    const viewport = OVERLAY_VIEWPORTS[0]!;
    for (const stop of route.stops) {
      const { camera, rig } = makeRig(viewport);
      rig.update(makeFrame(stop.progress), 0, true);
      const { right } = horizontalAxes(stop.progress);
      const offset = camera.position.clone().sub(stop.position);
      const panelSign = stop.layout === 'left' ? -1 : 1;
      expect(offset.dot(right) * panelSign).toBeGreaterThan(0.5);
      expect(offset.dot(UP)).toBeGreaterThan(4);
    }
    const standard = measureSafeFraction(1440, 16, CAMERA_FRAMING.panelWidthRem);
    const wide = measureSafeFraction(1440, 16, CAMERA_FRAMING.panelWideWidthRem);
    expect(wide).toBeGreaterThan(standard);
  });

  it('arretra senza tagliare i soggetti nei viewport desktop stretti', () => {
    // Altezze della scena (viewport meno header 4.5rem): 1100×760 e 1088×900 reali.
    const viewports = [makeViewport(1100, 688, true), makeViewport(1088, 828, true)];
    for (const viewport of viewports) {
      for (const stop of route.stops) {
        const site = plan.sites[stop.index];
        if (!site) {
          continue;
        }
        const { camera, rig } = makeRig(viewport);
        rig.update(makeFrame(stop.progress), 0, true);
        const win = safeWindow(stop, viewport);
        const car = projectPoints(camera, viewport, camperCorners(stop));
        expect(car.minX).toBeGreaterThanOrEqual(win.left + 8);
        expect(car.maxX).toBeLessThanOrEqual(win.right - 8);
        expect(car.minY).toBeGreaterThanOrEqual(viewport.height * 0.3);
        expect(car.maxY).toBeLessThanOrEqual(viewport.height - 24);
        const keys = projectPoints(camera, viewport, landmarkKeyPoints(site));
        expect(keys.minX).toBeGreaterThanOrEqual(win.left + 1);
        expect(keys.maxX).toBeLessThanOrEqual(win.right - 1);
        expect(keys.minY).toBeGreaterThanOrEqual(0);
        expect(keys.maxY).toBeLessThanOrEqual(viewport.height);
      }
    }
    // A 1440 lo shot non arretra: il fit resta 1.
    const { camera: wideCamera, rig: wideRig } = makeRig(OVERLAY_VIEWPORTS[0]!);
    wideRig.update(makeFrame(route.stops[0]!.progress), 0, true);
    expect(wideCamera.position.y - route.stops[0]!.position.y).toBeCloseTo(
      CAMERA_SHOTS.gate.overlay.height,
      5,
    );
  });

  it('compone sullo shot chiesto dallo scroll (targetProgress) mentre il camper è in ritardo', () => {
    const viewport = OVERLAY_VIEWPORTS[0]!;
    const hero = route.stops[0]!;
    const about = route.stops[1]!;
    const studio = CAMERA_SHOTS[about.landmark]?.overlay;
    expect(studio).toBeDefined();
    const { camera, rig } = makeRig(viewport);
    // Frame sintetico: il camper è ancora alla tappa hero, lo scroll chiede about.
    const lagging = makeFrame(hero.progress, about.progress);
    rig.update(lagging, 0, true);
    expect(rig.isSettled).toBe(true);
    const { right } = horizontalAxes(hero.progress);
    const offset = camera.position.clone().sub(lagging.position);
    const panelSign = about.layout === 'left' ? -1 : 1;
    expect(offset.dot(right) * panelSign).toBeCloseTo(studio?.lateral ?? 0, 3);
    expect(offset.dot(UP)).toBeCloseTo(studio?.height ?? 0, 3);

    // Il camper è già nella safe area sinistra (pannello about a destra).
    const win = safeWindow(about, viewport);
    const car = projectPoints(camera, viewport, camperCorners(hero));
    expect(car.minX).toBeGreaterThanOrEqual(win.left + 24);
    expect(car.maxX).toBeLessThanOrEqual(win.right - 24);
    expect(car.maxY).toBeLessThanOrEqual(viewport.height - 24);

    // Senza targetProgress resta il comportamento sul progresso del camper.
    const fallback = makeRig(viewport);
    const frame: DriveFrame = makeFrame(hero.progress);
    delete frame.targetProgress;
    fallback.rig.update(frame, 0, true);
    expect(fallback.camera.position.distanceTo(camera.position)).toBeGreaterThan(0.5);
    const heroShot = CAMERA_SHOTS.gate.overlay;
    const heroPanelSign = hero.layout === 'left' ? -1 : 1;
    const heroOffset = fallback.camera.position.clone().sub(frame.position);
    expect(heroOffset.dot(right) * heroPanelSign).toBeCloseTo(heroShot.lateral, 3);
    expect(heroOffset.dot(UP)).toBeCloseTo(heroShot.height, 3);
  });

  it('resta stabile tra tappe con layout opposti senza overshoot', () => {
    const viewport = OVERLAY_VIEWPORTS[0]!;
    const { camera, rig } = makeRig(viewport);
    const hero = route.stops[0]!;
    const about = route.stops[1]!;
    expect(hero.layout).toBe('left');
    expect(about.layout).toBe('right');

    rig.update(makeFrame(hero.progress), 0, true);
    const aboutFrame = makeFrame(about.progress);
    rig.update(aboutFrame, 1 / 60, false);
    expect(rig.isSettled).toBe(false);

    const target = CAMERA_SHOTS[about.landmark]?.overlay.lateral ?? 0;
    let previous = lateralOffsetFrom(camera, aboutFrame, about.progress);
    expect(previous).toBeLessThan(target - 0.5);
    for (let index = 0; index < 300; index += 1) {
      rig.update(aboutFrame, 1 / 60, false);
      const current = lateralOffsetFrom(camera, aboutFrame, about.progress);
      expect(Number.isFinite(current)).toBe(true);
      expect(current).toBeGreaterThanOrEqual(previous - 1e-9);
      expect(current).toBeLessThanOrEqual(target + 1e-3);
      previous = current;
    }
    expect(rig.isSettled).toBe(true);
    expect(previous).toBeCloseTo(target, 3);
    expectFiniteCamera(camera);
  });
});

describe('createCameraRig — smorzamento, salti e reverse', () => {
  it('smorza in modo indipendente dal frame rate con risposta monotona', () => {
    const viewport = OVERLAY_VIEWPORTS[0]!;
    const projects = route.stops[3]!;
    const jumpU = 0.99999;
    const fromFrame = makeFrame(projects.progress);
    const toFrame = makeFrame(jumpU);
    const a = makeRig(viewport);
    const b = makeRig(viewport);
    a.rig.update(fromFrame, 0, true);
    b.rig.update(fromFrame, 0, true);

    // Stesso tempo (0,6 s) con passi 1/30 e 1/120: pose quasi identiche.
    for (let index = 0; index < 18; index += 1) {
      a.rig.update(toFrame, 1 / 30, false);
    }
    for (let index = 0; index < 72; index += 1) {
      b.rig.update(toFrame, 1 / 120, false);
    }
    a.camera.updateMatrixWorld(true);
    b.camera.updateMatrixWorld(true);
    expect(a.camera.position.distanceTo(b.camera.position)).toBeLessThan(1e-3);
    expect(Math.abs(a.camera.quaternion.dot(b.camera.quaternion))).toBeGreaterThan(0.999999);

    // Salto di menu lungo (Progetti → Contatti a u ≈ 0,99999): il lato deve
    // migrare verso lo shot lookout (layout left, camera a sinistra) senza
    // teletrasporto né overshoot.
    const c = makeRig(viewport);
    c.rig.update(fromFrame, 0, true);
    c.rig.update(toFrame, 1 / 60, false);
    expect(c.rig.isSettled).toBe(false);
    const targetLateral = -Math.abs(CAMERA_SHOTS.lookout.overlay.lateral);
    let previous = lateralOffsetFrom(c.camera, toFrame, jumpU);
    expect(previous).toBeGreaterThan(0);
    expect(previous).toBeLessThan(4.5);
    for (let index = 0; index < 420; index += 1) {
      c.rig.update(toFrame, 1 / 60, false);
      const current = lateralOffsetFrom(c.camera, toFrame, jumpU);
      expect(Number.isFinite(current)).toBe(true);
      expect(current).toBeLessThanOrEqual(previous + 1e-9);
      expect(current).toBeGreaterThanOrEqual(targetLateral - 1e-3);
      previous = current;
    }
    expect(c.rig.isSettled).toBe(true);
    expect(previous).toBeCloseTo(targetLateral, 2);
    expectFiniteCamera(c.camera);

    // A quel progresso il camper è nella safe area destra (Contatti, non Progetti).
    const contact = route.stops[4]!;
    const site = plan.sites[contact.index]!;
    const win = safeWindow(contact, viewport);
    const contactFrame = makeFrame(contact.progress);
    const car = projectPoints(c.camera, viewport, camperCorners(contact));
    expect(car.minX).toBeGreaterThanOrEqual(win.left + 24);
    expect(car.maxX).toBeLessThanOrEqual(viewport.width - 24);
    const keys = projectPoints(c.camera, viewport, landmarkKeyPoints(site));
    expect(keys.minX).toBeGreaterThanOrEqual(win.left + 8);
    expect(keys.maxX).toBeLessThanOrEqual(viewport.width - 8);
    expect(contactFrame.progress).toBe(1);
  });

  it('torna indietro con reverse fluido senza oscillare', () => {
    const viewport = OVERLAY_VIEWPORTS[0]!;
    const hero = route.stops[0]!;
    const about = route.stops[1]!;
    const { camera, rig } = makeRig(viewport);
    const heroFrame = makeFrame(hero.progress);
    const aboutFrame = makeFrame(about.progress);
    rig.update(heroFrame, 0, true);

    // Avanti per 20 frame, poi reverse verso la tappa hero.
    for (let index = 0; index < 20; index += 1) {
      rig.update(aboutFrame, 1 / 60, false);
    }
    const afterForward = lateralOffsetFrom(camera, heroFrame, hero.progress);
    expect(afterForward).toBeGreaterThan(-4);
    expect(rig.isSettled).toBe(false);

    const heroTarget = -Math.abs(CAMERA_SHOTS.gate.overlay.lateral);
    let previous = afterForward;
    for (let index = 0; index < 420; index += 1) {
      rig.update(heroFrame, 1 / 60, false);
      const current = lateralOffsetFrom(camera, heroFrame, hero.progress);
      expect(Number.isFinite(current)).toBe(true);
      expect(current).toBeLessThanOrEqual(previous + 1e-9);
      expect(current).toBeGreaterThanOrEqual(heroTarget - 1e-3);
      previous = current;
    }
    expect(rig.isSettled).toBe(true);
    expect(previous).toBeCloseTo(heroTarget, 2);
    expectFiniteCamera(camera);
  });

  it('attraversa l’intero percorso con pose finite e variazioni angolari contenute', () => {
    const viewport = OVERLAY_VIEWPORTS[0]!;
    const { camera, rig } = makeRig(viewport);
    const direction = new THREE.Vector3();
    const previousDirection = new THREE.Vector3(0, 0, -1);
    let previousPosition: THREE.Vector3 | null = null;
    let maxAngle = 0;
    let maxStep = 0;
    const first = route.stops[0]!;
    rig.update(makeFrame(first.progress), 0, true);

    const frames = 180;
    for (let index = 0; index <= frames; index += 1) {
      const t = index / frames;
      const eased = t * t * (3 - 2 * t);
      const progress = Math.min(1, Math.max(0, eased));
      const frame = makeFrame(progress);
      rig.update(frame, 1 / 60, false);
      expectFiniteCamera(camera);
      camera.getWorldDirection(direction);
      if (index > 0) {
        const angle = THREE.MathUtils.radToDeg(direction.angleTo(previousDirection));
        maxAngle = Math.max(maxAngle, angle);
        if (previousPosition) {
          maxStep = Math.max(maxStep, camera.position.distanceTo(previousPosition));
        }
      }
      previousDirection.copy(direction);
      previousPosition = camera.position.clone();
    }
    // Nessun salto o frustata: limiti larghi ma sufficienti a intercettare instabilità.
    expect(maxAngle).toBeLessThan(8);
    expect(maxStep).toBeLessThan(3.5);
  });
});

describe('createCameraRig — vista compatta e riduzione del movimento', () => {
  it('su mobile/tablet usa una vista più alta dentro la finestra scena superiore', () => {
    let compactPitchTotal = 0;
    let overlayPitchTotal = 0;
    let stopCount = 0;
    for (const viewport of COMPACT_VIEWPORTS) {
      for (const stop of route.stops) {
        const site = plan.sites[stop.index];
        if (!site) {
          continue;
        }
        const compact = makeRig(viewport);
        compact.rig.update(makeFrame(stop.progress), 0, true);
        expect(compact.rig.isSettled).toBe(true);
        expectFiniteCamera(compact.camera);

        const shot = CAMERA_SHOTS[stop.landmark]?.compact;
        expect(shot).toBeDefined();
        const { forward, right } = horizontalAxes(stop.progress);
        const offset = compact.camera.position.clone().sub(stop.position);
        expect(offset.dot(forward)).toBeCloseTo(-(shot?.back ?? 0), 4);
        expect(offset.dot(right)).toBeCloseTo(shot?.lateral ?? 0, 4);
        expect(offset.dot(UP)).toBeCloseTo(shot?.height ?? 0, 4);
        expect(offset.dot(UP)).toBeGreaterThanOrEqual(7);

        const car = projectPoints(compact.camera, viewport, camperCorners(stop));
        expect(car.minX).toBeGreaterThanOrEqual(8);
        expect(car.maxX).toBeLessThanOrEqual(viewport.width - 8);
        expect(car.minY).toBeGreaterThanOrEqual(viewport.height * 0.3);
        expect(car.maxY).toBeLessThanOrEqual(viewport.height - 20);

        const keys = projectPoints(compact.camera, viewport, landmarkKeyPoints(site));
        expect(keys.minX).toBeGreaterThanOrEqual(4);
        expect(keys.maxX).toBeLessThanOrEqual(viewport.width - 4);
        expect(keys.minY).toBeGreaterThanOrEqual(8);
        expect(keys.maxY).toBeLessThanOrEqual(viewport.height - 20);

        // Rispetto allo shot desktop la camera è più alta e guarda più dall'alto.
        const overlay = makeRig(OVERLAY_VIEWPORTS[2]!);
        overlay.rig.update(makeFrame(stop.progress), 0, true);
        const overlayHeight = overlay.camera.position.y - stop.position.y;
        const compactHeight = offset.dot(UP);
        expect(compactHeight).toBeGreaterThan(overlayHeight);
        const compactPitch = pitchDownDegrees(compact.camera);
        const overlayPitch = pitchDownDegrees(overlay.camera);
        expect(compactPitch).toBeGreaterThan(overlayPitch);
        if (viewport === COMPACT_VIEWPORTS[0]) {
          compactPitchTotal += compactPitch;
          overlayPitchTotal += overlayPitch;
          stopCount += 1;
        }
      }
    }
    // In media la vista compatta è sensibilmente più inclinata verso il basso.
    expect(compactPitchTotal / stopCount).toBeGreaterThan(overlayPitchTotal / stopCount + 3);
  });

  it('con snap (init, resize, reduced motion) aggancia subito lo shot statico', () => {
    const viewport = OVERLAY_VIEWPORTS[0]!;
    const first = makeRig(viewport);
    // Prima update senza snap: l'init aggancia comunque il target.
    const heroFrame = makeFrame(0);
    first.rig.update(heroFrame, 1 / 60, false);
    expect(first.rig.isSettled).toBe(true);
    const initPosition = first.camera.position.clone();
    const initQuaternion = first.camera.quaternion.clone();

    for (let index = 0; index < 30; index += 1) {
      first.rig.update(heroFrame, 1 / 60, true);
    }
    expect(first.camera.position.distanceTo(initPosition)).toBeLessThan(1e-9);
    expect(Math.abs(first.camera.quaternion.dot(initQuaternion))).toBeCloseTo(1, 9);

    // Cambio viewport (resize/breakpoint): la update successiva riaggancia subito.
    first.rig.setViewport(COMPACT_VIEWPORTS[0]!);
    first.rig.update(heroFrame, 0, false);
    expect(first.rig.isSettled).toBe(true);
    const compactHeight = CAMERA_SHOTS.gate.compact.height;
    expect(first.camera.position.y - route.stops[0]!.position.y).toBeCloseTo(compactHeight, 4);

    // Reduced motion: ogni tappa è una posa statica, indipendente dal dt.
    const reduced = makeRig(OVERLAY_VIEWPORTS[0]!);
    for (const stop of route.stops) {
      const frame = makeFrame(stop.progress);
      reduced.rig.update(frame, 1 / 60, true);
      const posA = reduced.camera.position.clone();
      const quatA = reduced.camera.quaternion.clone();
      reduced.rig.update(frame, 0.05, true);
      expect(reduced.camera.position.distanceTo(posA)).toBeLessThan(1e-9);
      expect(Math.abs(reduced.camera.quaternion.dot(quatA))).toBeCloseTo(1, 9);
      expect(reduced.rig.isSettled).toBe(true);
    }
  });

  it('ignora viewport non validi e input non finiti senza NaN', () => {
    const viewport = OVERLAY_VIEWPORTS[0]!;
    const { camera, rig } = makeRig(viewport);
    rig.setViewport({
      width: 0,
      height: -10,
      overlay: true,
      safeFraction: 2,
      wideSafeFraction: -1,
    });
    rig.setViewport({
      width: 1440,
      height: 828,
      overlay: true,
      safeFraction: Number.NaN,
      wideSafeFraction: Number.POSITIVE_INFINITY,
    });
    const frame = makeFrame(0);
    frame.progress = Number.NaN;
    frame.position.set(Number.NaN, Number.POSITIVE_INFINITY, 0);
    frame.forward.set(0, 0, 0);
    rig.update(frame, Number.NaN, true);
    expectFiniteCamera(camera);

    const frame2 = makeFrame(0.2);
    frame2.progress = Number.POSITIVE_INFINITY;
    rig.update(frame2, -5, false);
    expectFiniteCamera(camera);

    const custom = makeRig(viewport);
    custom.rig.update(makeFrame(0.2), 0, true);
    // Una sola tappa: nessuna divisione per zero, shot finito.
    const single = buildRoute([stops[0]!]);
    const singleCamera = makeCamera(viewport);
    const singleRig = createCameraRig(singleCamera, single);
    singleRig.setViewport(viewport);
    singleRig.update(makeFrame(0), 0, true);
    expectFiniteCamera(singleCamera);
    expect(singleRig.isSettled).toBe(true);
  });
});
