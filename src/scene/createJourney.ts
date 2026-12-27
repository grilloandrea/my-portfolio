import * as THREE from 'three';
import { stops } from '../content/journey.ts';
import { ScrollDriveSource } from '../drive/ScrollDriveSource.ts';
import type { ScrollJourney } from '../scroll/ScrollJourney.ts';
import { createAdaptiveQuality } from './adaptiveQuality.ts';
import { createCarAnimator } from './car/animateCar.ts';
import { createCar } from './car/createCar.ts';
import {
  CAMERA_FRAMING,
  createCameraRig,
  measureSafeFraction,
  type CameraViewport,
} from './cameraRig.ts';
import { createWorld, type WorldSystem } from './createWorld.ts';
import type { DevHudHandle, DevHudStats } from './devHud.ts';
import { createMaterials, SCENE_COLORS } from './materials.ts';
import {
  QUALITY_PROFILES,
  resolveInitialQuality,
  type QualityProfile,
  type QualityTier,
} from './quality.ts';
import {
  createRenderer,
  disposeRenderer,
  resizeRenderer,
  SCENE_FAR,
  SCENE_FOV,
  SCENE_NEAR,
} from './renderer.ts';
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
  /** Caricamento 3D esplicito (Save-Data): ignora il flag risparmio dati nella scelta del tier. */
  readonly ignoreSaveData?: boolean;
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

function isDebugHudRequested(): boolean {
  if (!import.meta.env.DEV) {
    return false;
  }
  try {
    return new URLSearchParams(window.location.search).get('debug') === '1';
  } catch {
    return false;
  }
}

/**
 * Bootstrap della scena 3D: importata dinamicamente dopo il primo paint (o su
 * richiesta esplicita quando Save-Data è attivo). Monta renderer, luci, mondo,
 * camper e polvere; il movimento segue lo scroll tramite `ScrollDriveSource` e
 * la camera cinematografica per tappa, dentro il loop RAF di `ScrollJourney`.
 *
 * - Qualità adattiva: `adaptiveQuality.ts` misura i frame attivi e può scendere
 *   di tier (DPR, ombre, scatter, nuvole, polvere) con isteresi; mai salire oltre
 *   il tier iniziale e mai tornare su un tier già abbandonato due volte.
 * - Contesto WebGL: su `webglcontextlost` il canvas sparisce subito e resta la
 *   Tavola 01; su `webglcontextrestored` la shadow map viene ricreata e si
 *   ridisegna. Un errore di render o WebGL2 assente lasciano il fallback statico.
 * - HUD: solo in sviluppo con `?debug=1` (chunk `devHud.ts` eliminato dalla build).
 */
export function createJourney(options: CreateJourneyOptions = {}): JourneyHandle {
  const root = options.root ?? document;
  const host = root.querySelector<HTMLElement>(HOST_SELECTOR);
  const canvas = root.querySelector<HTMLCanvasElement>(CANVAS_SELECTOR);
  if (!host || !canvas) {
    return NOOP_HANDLE;
  }

  const quality =
    options.quality ?? resolveInitialQuality({ ignoreSaveData: options.ignoreSaveData === true });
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
    const { scene, world, sun } = createScene(route, quality, scope, isReducedMotion);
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
    const adaptive = createAdaptiveQuality({ ceiling: quality.tier });

    let activeTier: QualityTier = quality.tier;
    let shadowEnabled = quality.shadows;
    let shadowMapSize = quality.shadowMapSize;
    let ready = false;
    let sceneReady = false;
    let compilePending = false;
    let contextLost = false;
    let contextLosses = 0;
    let viewportKey = '';
    let viewWidth = 0;
    let viewHeight = 0;
    let lastFrame = drive.update(0);
    let publishedProgress = Number.NaN;
    let publishedDust = -1;
    let publishedBraking: boolean | null = null;
    let publishedCalls = -1;
    let publishedTriangles = -1;
    let publishedTier = '';
    let publishedDpr = -1;

    let devHud: DevHudHandle | null = null;
    let hudStats: DevHudStats | null = null;

    const publishProgress = (progress: number): void => {
      const rounded = Math.round(progress * 1000) / 1000;
      if (rounded !== publishedProgress) {
        publishedProgress = rounded;
        host.dataset.sceneProgress = rounded.toFixed(3);
      }
    };
    const publishDust = (active: number): void => {
      if (active !== publishedDust) {
        publishedDust = active;
        host.dataset.sceneDust = String(active);
      }
    };
    const publishBraking = (braking: boolean): void => {
      if (braking !== publishedBraking) {
        publishedBraking = braking;
        host.dataset.carBraking = braking ? 'true' : 'false';
      }
    };
    const publishStats = (calls: number, triangles: number): void => {
      if (calls !== publishedCalls) {
        publishedCalls = calls;
        host.dataset.sceneCalls = String(calls);
      }
      if (triangles !== publishedTriangles) {
        publishedTriangles = triangles;
        host.dataset.sceneTriangles = String(triangles);
      }
    };
    const publishTier = (tier: QualityTier): void => {
      if (tier !== publishedTier) {
        publishedTier = tier;
        host.dataset.sceneTier = tier;
      }
    };
    const publishDpr = (ratio: number): void => {
      const rounded = Math.round(ratio * 100) / 100;
      if (rounded !== publishedDpr) {
        publishedDpr = rounded;
        host.dataset.sceneDpr = String(rounded);
      }
    };
    publishProgress(lastFrame.progress);
    publishDust(0);
    publishBraking(false);
    publishTier(activeTier);

    const markReady = (): void => {
      if (!ready) {
        ready = true;
        setState('ready');
      }
    };

    const disposeShadowMap = (): void => {
      const map = sun.shadow.map;
      if (!map) {
        return;
      }
      if (map.depthTexture) {
        map.depthTexture.dispose();
        map.depthTexture = null;
      }
      map.dispose();
      sun.shadow.map = null;
    };

    const markMaterialsForShadowUpdate = (): void => {
      scene.traverse((object) => {
        const material = (object as { readonly material?: unknown }).material;
        if (Array.isArray(material)) {
          for (const entry of material) {
            if (entry instanceof THREE.Material) {
              entry.needsUpdate = true;
            }
          }
        } else if (material instanceof THREE.Material) {
          material.needsUpdate = true;
        }
      });
    };

    const applyShadowQuality = (profile: QualityProfile): void => {
      const nextEnabled = profile.shadows;
      const nextSize = profile.shadowMapSize;
      if (nextEnabled === shadowEnabled && (!nextEnabled || nextSize === shadowMapSize)) {
        return;
      }
      const toggled = nextEnabled !== shadowEnabled;
      shadowEnabled = nextEnabled;
      shadowMapSize = nextSize;
      renderer.shadowMap.enabled = nextEnabled;
      sun.castShadow = nextEnabled;
      if (!nextEnabled) {
        // Libera davvero la texture d'ombra quando il tier spegne le ombre.
        disposeShadowMap();
      } else {
        sun.shadow.mapSize.set(nextSize, nextSize);
        // Three ricrea la shadow map solo se `map === null`: così cambia risoluzione.
        disposeShadowMap();
        renderer.shadowMap.needsUpdate = true;
      }
      if (toggled) {
        markMaterialsForShadowUpdate();
      }
    };

    const renderFrame = (): boolean => {
      if (contextLost) {
        return false;
      }
      try {
        renderer.render(scene, camera);
        publishStats(renderer.info.render.calls, renderer.info.render.triangles);
        markReady();
        return true;
      } catch (error) {
        contextLost = true;
        ready = false;
        adaptive.reset();
        setState('fallback');
        console.warn('[scena] Rendering non riuscito: resta visibile la tavola statica.', error);
        return false;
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
        renderFrame();
      }
      return (motionActive || ambientActive) && !contextLost;
    };

    const updateHud = (deltaSeconds: number): void => {
      if (!devHud || !hudStats) {
        return;
      }
      hudStats.tier = activeTier;
      hudStats.ceiling = quality.tier;
      hudStats.dpr = renderer.getPixelRatio();
      hudStats.width = viewWidth;
      hudStats.height = viewHeight;
      hudStats.calls = renderer.info.render.calls;
      hudStats.triangles = renderer.info.render.triangles;
      hudStats.geometries = renderer.info.memory.geometries;
      hudStats.textures = renderer.info.memory.textures;
      hudStats.programs = renderer.info.programs?.length ?? 0;
      hudStats.dust = dust.activeCount;
      hudStats.state = host.dataset.sceneState ?? '';
      hudStats.changes = adaptive.changes;
      hudStats.contextLost = contextLosses;
      devHud.update(hudStats, deltaSeconds * 1000);
    };

    const applyTier = (tier: QualityTier): void => {
      if (tier === activeTier) {
        return;
      }
      const profile = QUALITY_PROFILES[tier];
      activeTier = tier;
      world.setTier(tier);
      dust.setTier(tier);
      applyShadowQuality(profile);
      if (viewWidth > 0 && viewHeight > 0) {
        const view = resizeRenderer(renderer, camera, viewWidth, viewHeight, profile.maxPixelRatio);
        publishDpr(view.pixelRatio);
      }
      publishTier(tier);
      if (!contextLost) {
        renderFrame();
        updateHud(0);
      }
    };

    let hudPreviousStamp = 0;
    const onFrame = (deltaSeconds: number): boolean => {
      if (disposed) {
        return false;
      }
      if (!sceneReady) {
        // Compilazione shader in corso: il loop resta vivo solo se il contesto è sano.
        return !contextLost;
      }
      const snap = isReducedMotion();
      const keepGoing = applyFrame(deltaSeconds, snap);
      if (!snap && !contextLost && deltaSeconds > 0) {
        const nextTier = adaptive.record(deltaSeconds * 1000);
        if (nextTier) {
          applyTier(nextTier);
        }
      }
      if (devHud) {
        // Frame time reale per l'HUD (il delta del loop è clampato a 50 ms); i salti da idle si scartano.
        const stamp = performance.now();
        const gap = hudPreviousStamp > 0 ? stamp - hudPreviousStamp : 0;
        hudPreviousStamp = stamp;
        updateHud(gap > 0 && gap < 500 ? gap / 1000 : 0);
      }
      return keepGoing;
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
        viewWidth = width;
        viewHeight = height;
        const profile = QUALITY_PROFILES[activeTier];
        const view = resizeRenderer(renderer, camera, width, height, profile.maxPixelRatio);
        publishDpr(view.pixelRatio);
        const viewport: CameraViewport = {
          width,
          height,
          overlay,
          safeFraction,
          wideSafeFraction,
        };
        rig.setViewport(viewport);
      }
      if (!sceneReady) {
        return;
      }
      if (!contextLost) {
        applyFrame(0, isReducedMotion());
      }
      updateHud(0);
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
    scope.listen(document, 'visibilitychange', () => {
      if (document.hidden) {
        // Tab nascosta: il loop è già fermo in ScrollJourney; la finestra adattiva riparte pulita.
        adaptive.reset();
        hudPreviousStamp = 0;
      }
    });
    scope.listen(canvas, 'webglcontextlost', (event) => {
      event.preventDefault();
      contextLost = true;
      ready = false;
      contextLosses += 1;
      adaptive.reset();
      setState('fallback');
      updateHud(0);
    });
    scope.listen(canvas, 'webglcontextrestored', () => {
      contextLost = false;
      adaptive.reset();
      if (!sceneReady) {
        // Contesto perso durante la compilazione asincrona: si riparte in modo sincrono.
        compilePending = false;
        sceneReady = true;
      }
      // La shadow map apparteneva al contesto perso: si scarta il riferimento senza
      // chiamare dispose() (i delete sul nuovo contesto genererebbero warning WebGL).
      // Three la ricrea col formato del tier corrente al prossimo frame.
      sun.shadow.map = null;
      renderer.shadowMap.needsUpdate = shadowEnabled;
      try {
        measure(true);
      } catch (error) {
        contextLost = true;
        setState('fallback');
        console.warn(
          '[scena] Ripristino del contesto non riuscito: resta visibile la tavola statica.',
          error,
        );
      }
    });

    if (import.meta.env.DEV && isDebugHudRequested()) {
      void import('./devHud.ts')
        .then((module) => {
          if (disposed) {
            return;
          }
          devHud = module.createDevHud();
          hudStats = {
            tier: activeTier,
            ceiling: quality.tier,
            dpr: renderer.getPixelRatio(),
            width: viewWidth,
            height: viewHeight,
            calls: 0,
            triangles: 0,
            geometries: 0,
            textures: 0,
            programs: 0,
            dust: 0,
            state: host.dataset.sceneState ?? '',
            changes: 0,
            contextLost: contextLosses,
          };
          scope.defer(() => {
            devHud?.dispose();
            devHud = null;
          });
          updateHud(0);
        })
        .catch(() => {
          // HUD non disponibile: la scena resta pienamente funzionante.
        });
    }

    if (renderer.extensions.has('KHR_parallel_shader_compile')) {
      // Precompila gli shader senza bloccare il main thread: il primo render
      // avviene quando i programmi sono pronti; un timeout di sicurezza riparte
      // in modo sincrono se il driver non segnala mai il completamento.
      compilePending = true;
      const finishCompile = (): void => {
        if (disposed || !compilePending) {
          return;
        }
        compilePending = false;
        sceneReady = true;
        if (!contextLost) {
          measure(true);
        }
      };
      const compileFallback = window.setTimeout(finishCompile, 4000);
      scope.defer(() => {
        window.clearTimeout(compileFallback);
      });
      renderer
        .compileAsync(scene, camera)
        .then(finishCompile)
        .catch((error: unknown) => {
          if (disposed || !compilePending) {
            return;
          }
          compilePending = false;
          contextLost = true;
          adaptive.reset();
          setState('fallback');
          console.warn(
            '[scena] Compilazione shader non riuscita: resta visibile la tavola statica.',
            error,
          );
        });
    } else {
      sceneReady = true;
      measure(true);
    }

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
): { scene: THREE.Scene; world: WorldSystem; sun: THREE.DirectionalLight } {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(SCENE_COLORS.sky);

  const span = Math.max(route.bounds.width, route.bounds.depth);
  scene.fog = new THREE.Fog(SCENE_COLORS.fog, span * 0.55 + 18, span * 1.55 + 40);
  const sun = addLighting(scene, route, quality);

  const materials = createMaterials(scope);
  const world = createWorld({ route, materials, quality, scope, reducedMotion });
  scene.add(world.group);

  return { scene, world, sun };
}

/** Sole caldo direzionale (ombra morbida) + emisfero cielo/terra. */
function addLighting(
  scene: THREE.Scene,
  route: JourneyRoute,
  quality: QualityProfile,
): THREE.DirectionalLight {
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
  if (quality.shadowMapSize > 0) {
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
  return sun;
}
