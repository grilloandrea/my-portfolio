import * as THREE from 'three';
import type { DriveFrame } from '../drive/DriveSource.ts';
import { SCENE_FOV } from './renderer.ts';
import type { JourneyRoute, RouteStopFrame } from './route.ts';

const UP = new THREE.Vector3(0, 1, 0);
const EPSILON = 1e-6;

/** Inquadratura provvisoria: gli shot cinematografici per tappa arrivano nel #8. */
export const CAMERA_FRAMING = {
  overlay: { back: 11.2, up: 5.9, lateral: 3.8, lookAhead: 5.4, targetUp: 0.9 },
  compact: { back: 11.8, up: 5.8, lateral: 1.5, lookAhead: 4.6, targetUp: 0.9 },
  panelWidthRem: 41,
  gutterMaxRem: 3.25,
  panelGutterRatio: 0.036,
  shiftStrength: 0.86,
  /** Smorzamento (1/s) del passaggio di lato quando cambia il layout del pannello. */
  sideDamping: 5.5,
  sideSettle: 0.001,
  maxDelta: 0.1,
} as const;

export interface CameraViewport {
  readonly width: number;
  readonly height: number;
  /** Desktop ≥68rem: scena a viewport con pannello laterale e safe area opposta. */
  readonly overlay: boolean;
  /** Frazione orizzontale del centro della safe area (0..1), misurata da `measureSafeFraction`. */
  readonly safeFraction: number;
}

export interface CameraRig {
  setViewport(viewport: CameraViewport): void;
  /** Aggiorna la camera sul frame; `snap` azzera lo smorzamento (init, reduced motion). */
  update(frame: DriveFrame, deltaSeconds: number, snap?: boolean): void;
  /** True quando il lato camera ha raggiunto il layout della tappa corrente. */
  readonly isSettled: boolean;
}

/**
 * Frazione orizzontale del centro della safe area desktop, opposta al pannello
 * (41rem + gutter). Funzione pura: il chiamante fornisce la root font-size in px.
 */
export function measureSafeFraction(viewportWidth: number, rootFontSize: number): number {
  if (!Number.isFinite(viewportWidth) || viewportWidth <= 0) {
    return 0.5;
  }
  const rem = Number.isFinite(rootFontSize) && rootFontSize > 0 ? rootFontSize : 16;
  const gutter = Math.min(
    Math.max(viewportWidth * CAMERA_FRAMING.panelGutterRatio, rem),
    rem * CAMERA_FRAMING.gutterMaxRem,
  );
  const safeStart = gutter + rem * CAMERA_FRAMING.panelWidthRem;
  if (safeStart >= viewportWidth) {
    return 0.5;
  }
  return (safeStart + viewportWidth) / (2 * viewportWidth);
}

function findStopAt(
  stops: readonly RouteStopFrame[],
  progress: number,
): RouteStopFrame | undefined {
  let current = stops[0];
  for (const stop of stops) {
    if (stop.progress <= progress + EPSILON) {
      current = stop;
    } else {
      break;
    }
  }
  return current;
}

/**
 * Camera follow provvisoria e riutilizzabile: insegue il punto sul percorso
 * indicato da `DriveFrame.progress` con vista posteriore/laterale rialzata.
 * Il lato della camera segue il layout della tappa corrente ed è smorzato in modo
 * indipendente dal frame rate, così il passaggio tra pannelli alterni non salta.
 * Alla prima `update` (o con `snap`) il lato si aggancia subito: sulla tappa hero
 * l'inquadratura coincide con quella statica del #4.
 */
export function createCameraRig(camera: THREE.PerspectiveCamera, route: JourneyRoute): CameraRig {
  let viewport: CameraViewport = { width: 1, height: 1, overlay: false, safeFraction: 0.5 };
  let side = 0;
  let initialized = false;
  let settled = true;

  const forward = new THREE.Vector3();
  const right = new THREE.Vector3();
  const target = new THREE.Vector3();

  return {
    setViewport(next: CameraViewport): void {
      if (
        !Number.isFinite(next.width) ||
        !Number.isFinite(next.height) ||
        next.width <= 0 ||
        next.height <= 0
      ) {
        return;
      }
      const safeFraction = Number.isFinite(next.safeFraction)
        ? Math.min(1, Math.max(0, next.safeFraction))
        : 0.5;
      viewport = {
        width: next.width,
        height: next.height,
        overlay: next.overlay,
        safeFraction,
      };
    },

    update(frame: DriveFrame, deltaSeconds: number, snap = false): void {
      const progress = Number.isFinite(frame.progress)
        ? Math.min(1, Math.max(0, frame.progress))
        : 0;
      const stop = findStopAt(route.stops, progress);
      const wantedSide = stop?.layout === 'left' ? -1 : 1;
      const dt = Number.isFinite(deltaSeconds)
        ? Math.min(Math.max(deltaSeconds, 0), CAMERA_FRAMING.maxDelta)
        : 0;

      if (snap || !initialized) {
        side = wantedSide;
        initialized = true;
      } else if (dt > 0) {
        side += (wantedSide - side) * (1 - Math.exp(-CAMERA_FRAMING.sideDamping * dt));
      }
      side = Math.min(1, Math.max(-1, side));
      settled = Math.abs(wantedSide - side) <= CAMERA_FRAMING.sideSettle;

      const sample = route.sampleAt(progress);
      forward.set(sample.tangent.x, 0, sample.tangent.z);
      if (forward.lengthSq() < 1e-8) {
        forward.set(0, 0, -1);
      } else {
        forward.normalize();
      }
      right.set(-forward.z, 0, forward.x);

      const framing = viewport.overlay ? CAMERA_FRAMING.overlay : CAMERA_FRAMING.compact;
      let shift = 0;
      if (viewport.overlay) {
        const aspect = viewport.width / Math.max(1, viewport.height);
        const cameraDistance = Math.hypot(
          framing.back + framing.lookAhead,
          framing.up - framing.targetUp,
          framing.lateral,
        );
        const halfWidthAtTarget =
          Math.tan(THREE.MathUtils.degToRad(SCENE_FOV / 2)) * cameraDistance * aspect;
        shift =
          (viewport.safeFraction - 0.5) * 2 * halfWidthAtTarget * CAMERA_FRAMING.shiftStrength;
      }

      // La camera si sposta verso il pannello: il soggetto resta nella safe area opposta.
      target
        .copy(sample.position)
        .addScaledVector(forward, framing.lookAhead)
        .addScaledVector(UP, framing.targetUp)
        .addScaledVector(right, side * shift);
      camera.position
        .copy(sample.position)
        .addScaledVector(forward, -framing.back)
        .addScaledVector(right, side * framing.lateral)
        .addScaledVector(UP, framing.up);
      camera.lookAt(target);
    },

    get isSettled(): boolean {
      return settled;
    },
  };
}
