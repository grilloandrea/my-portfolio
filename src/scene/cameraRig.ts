import * as THREE from 'three';
import type { LandmarkKind } from '../content/types.ts';
import type { DriveFrame } from '../drive/DriveSource.ts';
import { SCENE_FOV } from './renderer.ts';
import type { JourneyRoute, RouteStopFrame } from './route.ts';

const UP = new THREE.Vector3(0, 1, 0);
const EPSILON = 1e-6;
const TAN_HALF_FOV = Math.tan(THREE.MathUtils.degToRad(SCENE_FOV / 2));

/** Taratura della composizione e dello smorzamento della camera. */
export const CAMERA_FRAMING = {
  /** Larghezza del pannello desktop standard (rem): vedi `--panel-width`. */
  panelWidthRem: 41,
  /** Larghezza effettiva del pannello Progetti (rem): `--panel-width-wide` 47rem, limitata da `max-width: 46rem`. */
  panelWideWidthRem: 46,
  gutterMaxRem: 3.25,
  panelGutterRatio: 0.036,
  /**
   * Riferimento `safeWidth × aspect`: sotto questo valore (viewport desktop stretto
   * o pannello largo) la camera arretra fino a `fitMax` per non tagliare i soggetti.
   */
  fitReference: 0.75,
  fitMax: 1.8,
  /** Smorzamento esponenziale (1/s) dei parametri di shot, indipendente dal frame rate. */
  damping: 3.6,
  /** Sotto questa distanza (unità mondo) lo stato si aggancia al target e il rig è fermo. */
  settle: 0.002,
  maxDelta: 0.1,
} as const;

/**
 * Parametri di uno shot nel sistema locale del camper (P = posizione, F = avanti
 * orizzontale, R = destra orizzontale, Y = su):
 * camera = P − F·back + R·lateral + Y·height; mira = P + F·lookAhead + R·lookSide + Y·lookUp.
 */
export interface CameraShotFrame {
  /** Distanza dietro il camper (u). */
  readonly back: number;
  /** Altezza della camera sopra la quota strada del camper (u). */
  readonly height: number;
  readonly lateral: number;
  readonly lookAhead: number;
  readonly lookUp: number;
  readonly lookSide: number;
}

export interface OverlayShotFrame extends CameraShotFrame {
  /** Quota del pan di safe area (0..1) applicata al punto di mira. */
  readonly safeAim: number;
}

export interface CameraShotSet {
  /**
   * Desktop ≥68rem: `lateral` e `lookSide` sono magnitudini verso il lato del
   * pannello (il segno lo decide `layout`: left → −1, right → +1).
   */
  readonly overlay: OverlayShotFrame;
  /**
   * Mobile/tablet <68rem: `lateral` e `lookSide` hanno segno lungo la destra del
   * percorso e la camera guarda più dall'alto dentro la finestra scena superiore.
   */
  readonly compact: CameraShotFrame;
}

/**
 * Shot cinematografici per landmark. I valori sono tarati su route, siti e
 * piazzole esistenti (nessuna coordinata di tappa): la composizione desktop
 * deriva da `layout` e dalla safe area misurata, quella compatta è più alta.
 */
export const CAMERA_SHOTS: Readonly<Record<LandmarkKind, CameraShotSet>> = {
  gate: {
    overlay: {
      back: 14.6,
      height: 6.8,
      lateral: 4.2,
      lookAhead: 4.2,
      lookUp: 2.4,
      lookSide: 0,
      safeAim: 0.5,
    },
    compact: {
      back: 12.6,
      height: 7.4,
      lateral: -1.2,
      lookAhead: 5.9,
      lookUp: 0.45,
      lookSide: 1.1,
    },
  },
  studio: {
    overlay: {
      back: 12.2,
      height: 7.4,
      lateral: 4.3,
      lookAhead: 5.2,
      lookUp: 0.4,
      lookSide: 0.4,
      safeAim: 0.7,
    },
    compact: {
      back: 12.8,
      height: 8.0,
      lateral: -0.4,
      lookAhead: 5.8,
      lookUp: 0.45,
      lookSide: 0.5,
    },
  },
  depot: {
    overlay: {
      back: 12.2,
      height: 5.6,
      lateral: 4.0,
      lookAhead: 4.8,
      lookUp: 1.3,
      lookSide: 0.8,
      safeAim: 0.6,
    },
    compact: {
      back: 12.9,
      height: 8.1,
      lateral: -0.1,
      lookAhead: 4.3,
      lookUp: 1.0,
      lookSide: 0.7,
    },
  },
  pavilion: {
    overlay: {
      back: 12.8,
      height: 5.6,
      lateral: 4.3,
      lookAhead: 8.2,
      lookUp: 0.4,
      lookSide: 0.1,
      safeAim: 0.7,
    },
    compact: {
      back: 13.0,
      height: 7.5,
      lateral: -0.4,
      lookAhead: 6.4,
      lookUp: 0.5,
      lookSide: 0.9,
    },
  },
  lookout: {
    overlay: {
      back: 11.5,
      height: 6.1,
      lateral: 3.6,
      lookAhead: 5.4,
      lookUp: 0.5,
      lookSide: 0,
      safeAim: 0.6,
    },
    compact: {
      back: 13.4,
      height: 8.9,
      lateral: 1.3,
      lookAhead: 6.0,
      lookUp: 0.4,
      lookSide: -0.4,
    },
  },
};

interface MutableShot {
  back: number;
  height: number;
  lateral: number;
  lookAhead: number;
  lookUp: number;
  lookSide: number;
}

export interface CameraViewport {
  readonly width: number;
  readonly height: number;
  /** Desktop ≥68rem: scena a viewport con pannello laterale e safe area opposta. */
  readonly overlay: boolean;
  /** Frazione orizzontale del centro della safe area per il pannello standard (41rem). */
  readonly safeFraction: number;
  /** Frazione orizzontale del centro della safe area per il pannello largo (47rem). */
  readonly wideSafeFraction: number;
}

export interface CameraRig {
  setViewport(viewport: CameraViewport): void;
  /** Aggiorna la camera sul frame; `snap` azzera lo smorzamento (init, reduced motion). */
  update(frame: DriveFrame, deltaSeconds: number, snap?: boolean): void;
  /** True quando i parametri di camera hanno raggiunto lo shot del progresso corrente. */
  readonly isSettled: boolean;
}

/**
 * Frazione orizzontale del centro della safe area desktop per un pannello a
 * sinistra (safe area a destra), dato il pannello in rem. Funzione pura: il
 * chiamante fornisce la root font-size in px. Per un pannello a destra il centro
 * è il complemento a 1. Sotto la larghezza di pannello + gutter restituisce 0.5.
 */
export function measureSafeFraction(
  viewportWidth: number,
  rootFontSize: number,
  panelWidthRem: number = CAMERA_FRAMING.panelWidthRem,
): number {
  if (!Number.isFinite(viewportWidth) || viewportWidth <= 0) {
    return 0.5;
  }
  const rem = Number.isFinite(rootFontSize) && rootFontSize > 0 ? rootFontSize : 16;
  const panel =
    Number.isFinite(panelWidthRem) && panelWidthRem > 0
      ? panelWidthRem
      : CAMERA_FRAMING.panelWidthRem;
  const gutter = Math.min(
    Math.max(viewportWidth * CAMERA_FRAMING.panelGutterRatio, rem),
    rem * CAMERA_FRAMING.gutterMaxRem,
  );
  const panelEdge = gutter + rem * panel;
  if (panelEdge >= viewportWidth) {
    return 0.5;
  }
  return (panelEdge + viewportWidth) / (2 * viewportWidth);
}

function clamp01(value: number): number {
  return Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0;
}

function smoothstep(t: number): number {
  const x = clamp01(t);
  return x * x * (3 - 2 * x);
}

function copyShot(target: MutableShot, source: CameraShotFrame): void {
  target.back = source.back;
  target.height = source.height;
  target.lateral = source.lateral;
  target.lookAhead = source.lookAhead;
  target.lookUp = source.lookUp;
  target.lookSide = source.lookSide;
}

function lerpShot(
  target: MutableShot,
  from: CameraShotFrame,
  to: CameraShotFrame,
  t: number,
): void {
  target.back = from.back + (to.back - from.back) * t;
  target.height = from.height + (to.height - from.height) * t;
  target.lateral = from.lateral + (to.lateral - from.lateral) * t;
  target.lookAhead = from.lookAhead + (to.lookAhead - from.lookAhead) * t;
  target.lookUp = from.lookUp + (to.lookUp - from.lookUp) * t;
  target.lookSide = from.lookSide + (to.lookSide - from.lookSide) * t;
}

function maxShotDelta(a: CameraShotFrame, b: CameraShotFrame): number {
  return Math.max(
    Math.abs(a.back - b.back),
    Math.abs(a.height - b.height),
    Math.abs(a.lateral - b.lateral),
    Math.abs(a.lookAhead - b.lookAhead),
    Math.abs(a.lookUp - b.lookUp),
    Math.abs(a.lookSide - b.lookSide),
  );
}

function sanitizeCoordinate(value: number): number {
  return Number.isFinite(value) ? value : 0;
}

/**
 * Camera cinematografica del viaggio: per ogni tappa compone uno shot derivato
 * da `layout` (pannello e safe area, con pannello largo per Progetti) e dal
 * landmark, e lo fonde con lo shot successivo lungo il tratto di percorso.
 *
 * - Input: `DriveFrame` (posizione, avanti orizzontale, `progress` per la posa e
 *   `targetProgress` dello scroll per scegliere lo shot e il layout), `JourneyRoute`
 *   (tappe con progress/layout/landmark), `CameraViewport` (dimensioni, overlay,
 *   frazioni di safe area). Output: posa della camera (position + lookAt), FOV mai
 *   modificato.
 * - Desktop ≥68rem: camera sul lato del pannello e mira spostata verso la safe
 *   area, così camper e landmark restano opposti al testo; su viewport stretto o
 *   con pannello largo lo shot arretra (`fitReference`/`fitMax`) senza cambiare FOV.
 * - Mobile/tablet <68rem: shot compatto più alto e più inclinato verso il basso
 *   dentro la finestra scena superiore, senza pan di safe area.
 * - Smorzamento esponenziale dei parametri di shot (λ `damping`, indipendente dal
 *   frame rate, nessun overshoot); `snap` (init, resize, reduced motion) aggancia
 *   subito lo shot, quindi in reduced motion ogni tappa è una posa statica.
 */
export function createCameraRig(camera: THREE.PerspectiveCamera, route: JourneyRoute): CameraRig {
  let viewport: CameraViewport = {
    width: 1,
    height: 1,
    overlay: false,
    safeFraction: 0.5,
    wideSafeFraction: 0.5,
  };
  let initialized = false;
  let resnap = true;
  let settled = true;

  const current: MutableShot = {
    back: 0,
    height: 0,
    lateral: 0,
    lookAhead: 0,
    lookUp: 0,
    lookSide: 0,
  };
  const target: MutableShot = { ...current };
  const shotFrom: MutableShot = { ...current };
  const shotTo: MutableShot = { ...current };

  const forward = new THREE.Vector3();
  const right = new THREE.Vector3();
  const lookTarget = new THREE.Vector3();

  const fallbackShot = CAMERA_SHOTS.gate;

  const writeOverlayShot = (stop: RouteStopFrame, out: MutableShot): void => {
    const set = CAMERA_SHOTS[stop.landmark] ?? fallbackShot;
    const shot = set.overlay;
    const fraction = stop.kind === 'projects' ? viewport.wideSafeFraction : viewport.safeFraction;
    const base = clamp01(fraction);
    const safeCenter = stop.layout === 'left' ? base : 1 - base;
    const delta = Math.min(0.5, Math.abs(safeCenter - 0.5));
    const safeWidth = Math.max(0.05, 1 - 2 * delta);
    const aspect = viewport.width / Math.max(1, viewport.height);
    const fit = Math.min(
      CAMERA_FRAMING.fitMax,
      Math.max(1, CAMERA_FRAMING.fitReference / (safeWidth * aspect)),
    );
    const panelSign = stop.layout === 'left' ? -1 : 1;
    const lateral = Math.abs(shot.lateral) * fit;
    const back = shot.back * fit;
    const height = shot.height * fit;
    const lookAhead = shot.lookAhead * fit;
    const camDistance = Math.hypot(back + lookAhead, height - shot.lookUp * fit, lateral);
    const pan = 2 * delta * TAN_HALF_FOV * camDistance * aspect * Math.max(0, shot.safeAim);

    out.back = back;
    out.height = height;
    out.lateral = panelSign * lateral;
    out.lookAhead = lookAhead;
    out.lookUp = shot.lookUp * fit;
    out.lookSide = panelSign * (Math.abs(shot.lookSide) * fit + pan);
  };

  const writeCompactShot = (stop: RouteStopFrame, out: MutableShot): void => {
    const set = CAMERA_SHOTS[stop.landmark] ?? fallbackShot;
    copyShot(out, set.compact);
  };

  const writeStopShot = (stop: RouteStopFrame, out: MutableShot): void => {
    if (viewport.overlay) {
      writeOverlayShot(stop, out);
    } else {
      writeCompactShot(stop, out);
    }
  };

  const writeTargetShot = (progress: number, out: MutableShot): void => {
    const stops = route.stops;
    const count = stops.length;
    const first = stops[0];
    if (!first) {
      out.back = 0;
      out.height = 0;
      out.lateral = 0;
      out.lookAhead = 0;
      out.lookUp = 0;
      out.lookSide = 0;
      return;
    }
    const last = stops[count - 1] ?? first;
    if (progress <= first.progress || count === 1) {
      writeStopShot(first, out);
      return;
    }
    if (progress >= last.progress) {
      writeStopShot(last, out);
      return;
    }

    let fromStop = first;
    let toStop = last;
    let t = 1;
    for (let index = 0; index < count - 1; index += 1) {
      const a = stops[index];
      const b = stops[index + 1];
      if (!a || !b) {
        continue;
      }
      if (progress >= a.progress && progress <= b.progress) {
        fromStop = a;
        toStop = b;
        const span = b.progress - a.progress;
        t = span > EPSILON ? smoothstep((progress - a.progress) / span) : 1;
        break;
      }
    }

    if (t <= 0) {
      writeStopShot(fromStop, out);
      return;
    }
    if (t >= 1) {
      writeStopShot(toStop, out);
      return;
    }
    writeStopShot(fromStop, shotFrom);
    writeStopShot(toStop, shotTo);
    lerpShot(out, shotFrom, shotTo, t);
  };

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
      const safeFraction = Number.isFinite(next.safeFraction) ? clamp01(next.safeFraction) : 0.5;
      const wideSafeFraction = Number.isFinite(next.wideSafeFraction)
        ? clamp01(next.wideSafeFraction)
        : 0.5;
      const changed =
        next.width !== viewport.width ||
        next.height !== viewport.height ||
        next.overlay !== viewport.overlay ||
        safeFraction !== viewport.safeFraction ||
        wideSafeFraction !== viewport.wideSafeFraction;
      if (!changed) {
        return;
      }
      viewport = {
        width: next.width,
        height: next.height,
        overlay: next.overlay,
        safeFraction,
        wideSafeFraction,
      };
      resnap = true;
    },

    update(frame: DriveFrame, deltaSeconds: number, snap = false): void {
      // Lo shot (lato pannello, altezza, lookahead) segue il progresso richiesto
      // dallo scroll: la UI e i pannelli sono già nella nuova tappa, il camper ci
      // arriva con lo smorzamento del drive. Senza targetProgress si usa progress.
      const shotProgress = clamp01(frame.targetProgress ?? frame.progress);
      writeTargetShot(shotProgress, target);

      const dt = Number.isFinite(deltaSeconds)
        ? Math.min(Math.max(deltaSeconds, 0), CAMERA_FRAMING.maxDelta)
        : 0;

      if (snap || !initialized || resnap) {
        copyShot(current, target);
        initialized = true;
        resnap = false;
        settled = true;
      } else if (dt > 0) {
        const alpha = 1 - Math.exp(-CAMERA_FRAMING.damping * dt);
        current.back += (target.back - current.back) * alpha;
        current.height += (target.height - current.height) * alpha;
        current.lateral += (target.lateral - current.lateral) * alpha;
        current.lookAhead += (target.lookAhead - current.lookAhead) * alpha;
        current.lookUp += (target.lookUp - current.lookUp) * alpha;
        current.lookSide += (target.lookSide - current.lookSide) * alpha;
        if (maxShotDelta(current, target) <= CAMERA_FRAMING.settle) {
          copyShot(current, target);
          settled = true;
        } else {
          settled = false;
        }
      } else if (maxShotDelta(current, target) <= CAMERA_FRAMING.settle) {
        copyShot(current, target);
        settled = true;
      } else {
        settled = false;
      }

      const originX = sanitizeCoordinate(frame.position.x);
      const originY = sanitizeCoordinate(frame.position.y);
      const originZ = sanitizeCoordinate(frame.position.z);
      forward.set(sanitizeCoordinate(frame.forward.x), 0, sanitizeCoordinate(frame.forward.z));
      if (forward.lengthSq() < 1e-8) {
        forward.set(0, 0, -1);
      } else {
        forward.normalize();
      }
      right.set(-forward.z, 0, forward.x);

      camera.position.set(
        originX - forward.x * current.back + right.x * current.lateral,
        originY + current.height,
        originZ - forward.z * current.back + right.z * current.lateral,
      );
      lookTarget.set(
        originX + forward.x * current.lookAhead + right.x * current.lookSide,
        originY + current.lookUp,
        originZ + forward.z * current.lookAhead + right.z * current.lookSide,
      );
      camera.up.copy(UP);
      camera.lookAt(lookTarget);
    },

    get isSettled(): boolean {
      return settled;
    },
  };
}
