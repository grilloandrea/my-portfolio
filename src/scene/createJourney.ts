import * as THREE from 'three';
import { stops } from '../content/journey.ts';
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
import { ResourceScope } from './resources.ts';
import { buildRoute, type JourneyRoute, type RouteStopFrame } from './route.ts';
import { createRoad } from './world/road.ts';
import { createTerrain } from './world/terrain.ts';

const HOST_SELECTOR = '[data-scene-host]';
const CANVAS_SELECTOR = '[data-scene-canvas]';
const OVERLAY_MEDIA_QUERY = '(min-width: 68rem)';
const PANEL_WIDTH_REM = 41;
const GUTTER_MAX_REM = 3.25;
const PANEL_GUTTER_RATIO = 0.036;
const UP = new THREE.Vector3(0, 1, 0);

type SceneState = 'loading' | 'ready' | 'fallback';

export interface JourneyHandle {
  dispose(): void;
}

export interface CreateJourneyOptions {
  readonly root?: ParentNode;
  /** Per test e debug: forza un profilo qualità invece di rilevarlo. */
  readonly quality?: QualityProfile;
}

const NOOP_HANDLE: JourneyHandle = {
  dispose() {
    // Nessuna risorsa acquisita: il fallback SVG resta al suo posto.
  },
};

/**
 * Bootstrap della scena 3D: importata dinamicamente dopo il primo paint.
 * Monta renderer, luci, strada e terreno sulla prima tappa; se WebGL2 non è
 * disponibile lascia visibile la tavola SVG e non registra nulla.
 */
export function createJourney(options: CreateJourneyOptions = {}): JourneyHandle {
  const root = options.root ?? document;
  const host = root.querySelector<HTMLElement>(HOST_SELECTOR);
  const canvas = root.querySelector<HTMLCanvasElement>(CANVAS_SELECTOR);
  if (!host || !canvas) {
    return NOOP_HANDLE;
  }

  const quality = options.quality ?? resolveInitialQuality();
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
    const scene = createScene(route, quality, scope);
    const camera = new THREE.PerspectiveCamera(SCENE_FOV, 1, SCENE_NEAR, SCENE_FAR);
    const heroStop = route.stops[0];

    let ready = false;
    let lastWidth = 0;
    let lastHeight = 0;
    let lastOverlay: boolean | null = null;

    const renderFrame = (width: number, height: number, overlay: boolean, force: boolean): void => {
      if (disposed) {
        return;
      }
      if (width <= 0 || height <= 0) {
        return;
      }
      if (!force && width === lastWidth && height === lastHeight && overlay === lastOverlay) {
        return;
      }
      lastWidth = width;
      lastHeight = height;
      lastOverlay = overlay;

      resizeRenderer(renderer, camera, width, height, quality.maxPixelRatio);
      if (heroStop) {
        const safeFraction = overlay ? measureSafeFraction(width) : 0.5;
        frameHero(camera, heroStop, width, height, overlay, safeFraction);
      }
      renderer.render(scene, camera);

      if (!ready) {
        ready = true;
        setState('ready');
      }
    };

    const measure = (force: boolean): void => {
      if (disposed) {
        return;
      }
      const width = Math.round(host.clientWidth);
      const height = Math.round(host.clientHeight);
      if (width <= 0 || height <= 0) {
        return;
      }
      const overlay = window.matchMedia(OVERLAY_MEDIA_QUERY).matches;
      renderFrame(width, height, overlay, force);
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
      ready = false;
      setState('fallback');
    });
    scope.listen(canvas, 'webglcontextrestored', () => {
      measure(true);
    });

    measure(true);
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

/** Scena, luci e mondo statico della prima tappa (senza loop: rendering su richiesta). */
function createScene(
  route: JourneyRoute,
  quality: QualityProfile,
  scope: ResourceScope,
): THREE.Scene {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(SCENE_COLORS.sky);

  const span = Math.max(route.bounds.width, route.bounds.depth);
  scene.fog = new THREE.Fog(SCENE_COLORS.fog, span * 0.55 + 18, span * 1.55 + 40);
  addLighting(scene, route, quality);

  const materials = createMaterials(scope);
  const world = new THREE.Group();
  world.name = 'world';
  world.add(createTerrain(route, materials, quality, scope));
  world.add(createRoad(route, materials, scope));
  scene.add(world);

  return scene;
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

/**
 * Frazione orizzontale del centro della safe area desktop, opposta al pannello
 * (41rem + gutter). Serve a comporre la prima tappa senza sovrapporre il soggetto.
 */
function measureSafeFraction(viewportWidth: number): number {
  const rootFontSize = Number.parseFloat(
    window.getComputedStyle(document.documentElement).fontSize,
  );
  const rem = Number.isFinite(rootFontSize) && rootFontSize > 0 ? rootFontSize : 16;
  const gutter = Math.min(Math.max(viewportWidth * PANEL_GUTTER_RATIO, rem), rem * GUTTER_MAX_REM);
  const safeStart = gutter + rem * PANEL_WIDTH_REM;
  if (safeStart >= viewportWidth) {
    return 0.5;
  }
  return (safeStart + viewportWidth) / (2 * viewportWidth);
}

/**
 * Inquadratura statica iniziale sulla prima tappa (#4).
 * Gli shot cinematografici e lo scroll arrivano nell'#8; qui la camera guarda
 * la tappa hero con il soggetto nella metà opposta al pannello.
 */
function frameHero(
  camera: THREE.PerspectiveCamera,
  stop: RouteStopFrame,
  width: number,
  height: number,
  overlay: boolean,
  safeFraction: number,
): void {
  const aspect = width / Math.max(1, height);
  const forward = new THREE.Vector3(stop.tangent.x, 0, stop.tangent.z);
  if (forward.lengthSq() < 1e-8) {
    forward.set(0, 0, -1);
  }
  forward.normalize();
  const right = new THREE.Vector3(-forward.z, 0, forward.x);
  // Verso il pannello: la camera si sposta lì e il soggetto resta nella safe area opposta.
  const side = stop.layout === 'left' ? -1 : 1;

  const back = overlay ? 11.2 : 11.8;
  const up = overlay ? 5.9 : 5.8;
  const lateral = overlay ? 3.8 : 1.5;
  const lookAhead = overlay ? 5.4 : 4.6;
  const targetUp = 0.9;

  const target = new THREE.Vector3()
    .copy(stop.position)
    .addScaledVector(forward, lookAhead)
    .addScaledVector(UP, targetUp);

  let shift = 0;
  if (overlay) {
    const cameraDistance = Math.hypot(back + lookAhead, up - targetUp, lateral);
    const halfWidthAtTarget =
      Math.tan(THREE.MathUtils.degToRad(SCENE_FOV / 2)) * cameraDistance * aspect;
    shift = (safeFraction - 0.5) * 2 * halfWidthAtTarget * 0.86;
  }
  target.addScaledVector(right, side * shift);

  camera.position
    .copy(stop.position)
    .addScaledVector(forward, -back)
    .addScaledVector(right, side * lateral)
    .addScaledVector(UP, up);
  camera.lookAt(target);
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
}
