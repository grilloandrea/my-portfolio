import * as THREE from 'three';
import { stops } from '../content/journey.ts';
import { ScrollDriveSource } from '../drive/ScrollDriveSource.ts';
import type { ScrollJourney } from '../scroll/ScrollJourney.ts';
import { createCarAnimator } from './car/animateCar.ts';
import { createCar } from './car/createCar.ts';
import {
  CAMERA_FRAMING,
  createCameraRig,
  measureSafeFraction,
  type CameraViewport,
} from './cameraRig.ts';
import { createMaterials, SCENE_COLORS } from './materials.ts';
import { resolveInitialQuality, type QualityProfile } from './quality.ts';
import {
  createRenderer,
  disposeRenderer,
  resizeRenderer,
  SCENE_FAR,
  SCENE_FOV,
  SCENE_NEAR,
} from './renderer.ts';
import { createWorld, type WorldSystem } from './createWorld.ts';
import { ResourceScope } from './resources.ts';
import { buildRoute, type JourneyRoute } from './route.ts';
import { createDust } from './world/dust.ts';

const HOST_SELECTOR = '[data-scene-host]';
const CANVAS_SELECTOR = '[data-scene-canvas]';
const OVERLAY_MEDIA_QUERY = '(min-width: 68rem)';
const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';

type SceneState = 'loading' | 'ready' | 'fallback';

export interface JourneyHandle {
  dispose(): void;
}

export interface CreateJourneyOptions {
  readonly root?: ParentNode;
  /** Per test e debug: forza un profilo qualità invece di rilevarlo. */
  readonly quality?: QualityProfile;
  /**
   * Motore di scroll condiviso: fornisce `targetU` e l'unico loop RAF.
   * Senza scroll la scena resta statica sulla prima tappa (come nel #4).
   */
  readonly scroll?: ScrollJourney | null;
}

const NOOP_HANDLE: JourneyHandle = {
  dispose() {
    // Nessuna risorsa acquisita: il fallback SVG resta al suo posto.
  },
};

function prefersReducedMotion(): boolean {
  return typeof window.matchMedia === 'function' && window.matchMedia(REDUCED_MOTION_QUERY).matches;
}

/**
 * Bootstrap della scena 3D: importata dinamicamente dopo il primo paint.
 * Monta renderer, luci, mondo (terreno, strada, scatter, landmark, atmosfera),
 * camper e polvere; il movimento segue lo scroll tramite `ScrollDriveSource` e
 * la camera cinematografica per tappa, dentro il loop RAF di `ScrollJourney`.
 * Se WebGL2 non è disponibile lascia visibile la tavola SVG e non registra nulla.
 */
export function createJourney(options: CreateJourneyOptions = {}): JourneyHandle {
  const root = options.root ?? document;
  const host = root.querySelector<HTMLElement>(HOST_SELECTOR);
  const canvas = root.querySelector<HTMLCanvasElement>(CANVAS_SELECTOR);
  if (!host || !canvas) {
    return NOOP_HANDLE;
  }

  const quality = options.quality ?? resolveInitialQuality();
  const scroll = options.scroll ?? null;
  const scope = new ResourceScope();
  let disposed = false;

  const setState = (state: SceneState): void => {
    if (!disposed) {
      host.dataset.sceneState = state;
    }
  };
  setState('loading');

  try {
    const renderer = createRenderer(canvas, quality);
    if (!renderer) {
      setState('fallback');
      return NOOP_HANDLE;
    }
    scope.defer(() => {
      disposeRenderer(renderer);
    });

    const route = buildRoute(stops);
    // I progressi ad arco di curva delle tappe aggiornano la mappatura delle ancore.
    scroll?.setStopProgress(route.stops.map((stop) => stop.progress));

    const isReducedMotion = (): boolean => scroll?.reducedMotion ?? prefersReducedMotion();
    const { scene, world } = createScene(route, quality, scope, isReducedMotion);
    const camera = new THREE.PerspectiveCamera(SCENE_FOV, 1, SCENE_NEAR, SCENE_FAR);
    const rig = createCameraRig(camera, route);
    const car = createCar(scope);
    scene.add(car.root);
    const carAnimator = createCarAnimator(car);
    scope.defer(() => {
      carAnimator.dispose();
    });
    const dust = createDust({
      seed: route.seed,
      quality,
      scope,
      reducedMotion: isReducedMotion,
    });
    if (dust.mesh) {
      scene.add(dust.mesh);
    }
    const drive = new ScrollDriveSource({
      route,
      getTargetU: () => scroll?.targetU ?? 0,
      reducedMotion: isReducedMotion,
    });

    let ready = false;
    let contextLost = false;
    let viewportKey = '';
    let progressLabel = '';
    let dustLabel = '';
    let brakingLabel = '';
    let lastFrame = drive.update(0);

    const publishProgress = (progress: number): void => {
      const label = progress.toFixed(3);
      if (label !== progressLabel) {
        progressLabel = label;
        host.dataset.sceneProgress = label;
      }
    };
    const publishDust = (active: number): void => {
      const label = String(active);
      if (label !== dustLabel) {
        dustLabel = label;
        host.dataset.sceneDust = label;
      }
    };
    const publishBraking = (braking: boolean): void => {
      const label = braking ? 'true' : 'false';
      if (label !== brakingLabel) {
        brakingLabel = label;
        host.dataset.carBraking = label;
      }
    };
    publishProgress(lastFrame.progress);
    publishDust(0);
    publishBraking(false);

    const markReady = (): void => {
      if (!ready) {
        ready = true;
        setState('ready');
      }
    };

    /** Avanza drive, camera, camper, polvere e atmosfera, aggiorna lo stato e disegna. */
    const applyFrame = (deltaSeconds: number, snap: boolean): boolean => {
      lastFrame = drive.update(deltaSeconds);
      rig.update(lastFrame, deltaSeconds, snap);
      carAnimator.update(lastFrame, deltaSeconds, snap);
      const dustActive = dust.update(lastFrame, deltaSeconds, snap);
      const motionActive =
        !drive.isSettled || !rig.isSettled || !carAnimator.isSettled || dustActive;
      const ambientActive = world.update(deltaSeconds, snap, motionActive);
      publishProgress(lastFrame.progress);
      publishDust(dust.activeCount);
      publishBraking(carAnimator.isBraking);
      if (!contextLost) {
        renderer.render(scene, camera);
        markReady();
      }
      return motionActive || ambientActive;
    };

    const onFrame = (deltaSeconds: number): boolean => {
      if (disposed) {
        return false;
      }
      return applyFrame(deltaSeconds, isReducedMotion());
    };

    const readRem = (): number => {
      const size = Number.parseFloat(window.getComputedStyle(document.documentElement).fontSize);
      return Number.isFinite(size) && size > 0 ? size : 16;
    };

    const readOverlay = (): boolean =>
      typeof window.matchMedia === 'function' && window.matchMedia(OVERLAY_MEDIA_QUERY).matches;

    const measure = (force: boolean): void => {
      if (disposed) {
        return;
      }
      const width = Math.round(host.clientWidth);
      const height = Math.round(host.clientHeight);
      if (width <= 0 || height <= 0) {
        return;
      }
      const overlay = readOverlay();
      const rem = readRem();
      const safeFraction = overlay
        ? measureSafeFraction(width, rem, CAMERA_FRAMING.panelWidthRem)
        : 0.5;
      const wideSafeFraction = overlay
        ? measureSafeFraction(width, rem, CAMERA_FRAMING.panelWideWidthRem)
        : 0.5;
      const key = `${width}x${height}:${overlay ? 'overlay' : 'compact'}:${safeFraction.toFixed(4)}:${wideSafeFraction.toFixed(4)}`;
      if (!force && key === viewportKey) {
        return;
      }
      if (key !== viewportKey) {
        viewportKey = key;
        resizeRenderer(renderer, camera, width, height, quality.maxPixelRatio);
        const viewport: CameraViewport = {
          width,
          height,
          overlay,
          safeFraction,
          wideSafeFraction,
        };
        rig.setViewport(viewport);
      }
      if (!contextLost) {
        applyFrame(0, isReducedMotion());
      }
    };

    if (typeof ResizeObserver === 'function') {
      const observer = new ResizeObserver(() => {
        measure(false);
      });
      observer.observe(host);
      scope.defer(() => {
        observer.disconnect();
      });
    }
    scope.listen(window, 'resize', () => {
      measure(false);
    });
    scope.listen(canvas, 'webglcontextlost', (event) => {
      event.preventDefault();
      contextLost = true;
      ready = false;
      setState('fallback');
    });
    scope.listen(canvas, 'webglcontextrestored', () => {
      contextLost = false;
      measure(true);
    });

    measure(true);

    if (scroll) {
      scope.defer(scroll.addFrameListener(onFrame));
    }
  } catch (error) {
    scope.dispose();
    setState('fallback');
    throw error;
  }

  const handle: JourneyHandle = {
    dispose() {
      if (disposed) {
        return;
      }
      disposed = true;
      scope.dispose();
    },
  };

  if (import.meta.hot) {
    import.meta.hot.dispose(() => {
      handle.dispose();
    });
  }

  return handle;
}

/** Scena, luci e mondo (senza loop proprio: i frame arrivano da ScrollJourney). */
function createScene(
  route: JourneyRoute,
  quality: QualityProfile,
  scope: ResourceScope,
  reducedMotion: () => boolean,
): { scene: THREE.Scene; world: WorldSystem } {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(SCENE_COLORS.sky);

  const span = Math.max(route.bounds.width, route.bounds.depth);
  scene.fog = new THREE.Fog(SCENE_COLORS.fog, span * 0.55 + 18, span * 1.55 + 40);
  addLighting(scene, route, quality);

  const materials = createMaterials(scope);
  const world = createWorld({ route, materials, quality, scope, reducedMotion });
  scene.add(world.group);

  return { scene, world };
}

/** Sole caldo direzionale (ombra morbida) + emisfero cielo/terra. */
function addLighting(scene: THREE.Scene, route: JourneyRoute, quality: QualityProfile): void {
  const hemisphere = new THREE.HemisphereLight(
    SCENE_COLORS.hemisphereSky,
    SCENE_COLORS.hemisphereGround,
    0.92,
  );
  hemisphere.name = 'hemisphere';
  scene.add(hemisphere);

  const span = Math.max(route.bounds.width, route.bounds.depth);
  const center = route.bounds.center;
  const scale = span / 100;
  const sunOffset = new THREE.Vector3(-38, 52, 32).multiplyScalar(scale);

  const sun = new THREE.DirectionalLight(SCENE_COLORS.sun, 2.3);
  sun.name = 'sun';
  sun.position.copy(center).add(sunOffset);
  sun.target.position.copy(center);
  scene.add(sun.target);

  sun.castShadow = quality.shadows;
  if (quality.shadows) {
    const extent = span * 0.62 + 10;
    const distance = sunOffset.length();
    sun.shadow.mapSize.set(quality.shadowMapSize, quality.shadowMapSize);
    sun.shadow.camera.left = -extent;
    sun.shadow.camera.right = extent;
    sun.shadow.camera.top = extent;
    sun.shadow.camera.bottom = -extent;
    sun.shadow.camera.near = Math.max(1, distance - extent * 1.5);
    sun.shadow.camera.far = distance + extent * 1.5;
    sun.shadow.camera.updateProjectionMatrix();
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.04;
  }
  scene.add(sun);
}
