import * as THREE from 'three';
import type {
  JourneyLayout,
  JourneyStop,
  JourneyStopKind,
  LandmarkKind,
  SceneAccent,
} from '../content/types.ts';

/** Valori usati quando una tappa non fornisce hint (o li fornisce non validi). */
export const ROUTE_DEFAULTS = {
  length: 20,
  turn: 0,
  rise: 0,
  entryExtension: 9,
  exitExtension: 10,
} as const;

const ARC_DIVISIONS_PER_LEG = 64;
const SAMPLE_SPACING = 1.2;
const EPSILON = 1e-9;

export interface RouteBounds {
  readonly minX: number;
  readonly maxX: number;
  readonly minY: number;
  readonly maxY: number;
  readonly minZ: number;
  readonly maxZ: number;
  readonly width: number;
  readonly depth: number;
  readonly center: THREE.Vector3;
}

export interface RouteStopFrame {
  readonly id: string;
  readonly index: number;
  readonly kind: JourneyStopKind;
  readonly layout: JourneyLayout;
  readonly landmark: LandmarkKind;
  readonly accent: SceneAccent;
  readonly seed: number;
  readonly position: THREE.Vector3;
  readonly tangent: THREE.Vector3;
  /** Vettore laterale orizzontale normalizzato: `tangent × up`. */
  readonly right: THREE.Vector3;
  /** Direzione in radianti: 0 = nord (−Z), positivo = svolta a destra (+X). */
  readonly heading: number;
  /** Progresso ad arco di curva tra la prima e l'ultima tappa (0..1). */
  readonly progress: number;
  /** Distanza ad arco dalla prima tappa. */
  readonly distance: number;
}

export interface RouteSample {
  readonly position: THREE.Vector3;
  readonly tangent: THREE.Vector3;
  readonly right: THREE.Vector3;
  /** Distanza dalla prima tappa: negativa nel prolungamento iniziale, oltre `length` in quello finale. */
  readonly distance: number;
  /** Progresso ad arco di curva, limitato a 0..1. */
  readonly progress: number;
}

/** Bersaglio mutabile per il campionamento senza allocazioni (`writeSampleAt`). */
export interface RouteSampleTarget {
  position: THREE.Vector3;
  tangent: THREE.Vector3;
  right: THREE.Vector3;
  distance: number;
  progress: number;
}

export interface JourneyRoute {
  readonly curve: THREE.CatmullRomCurve3;
  readonly length: number;
  readonly seed: number;
  readonly stops: readonly RouteStopFrame[];
  readonly samples: readonly RouteSample[];
  readonly bounds: RouteBounds;
  readonly extension: { readonly entry: number; readonly exit: number };
  sampleAt(progress: number): RouteSample;
  /** Scrive lo stesso campione di `sampleAt` in `target` senza allocare (hot path del drive). */
  writeSampleAt(progress: number, target: RouteSampleTarget): void;
  sampleAtDistance(distance: number): RouteSample;
  getStop(id: string): RouteStopFrame | undefined;
}

interface ResolvedHint {
  readonly length: number;
  readonly turn: number;
  readonly rise: number;
}

function resolveHint(stop: JourneyStop): ResolvedHint {
  const hint = stop.route;
  const length =
    hint?.length !== undefined && Number.isFinite(hint.length) && hint.length > 0
      ? hint.length
      : ROUTE_DEFAULTS.length;
  const turn =
    hint?.turn !== undefined && Number.isFinite(hint.turn) ? hint.turn : ROUTE_DEFAULTS.turn;
  const rise =
    hint?.rise !== undefined && Number.isFinite(hint.rise) ? hint.rise : ROUTE_DEFAULTS.rise;
  return { length, turn, rise };
}

function createRight(tangent: THREE.Vector3): THREE.Vector3 {
  const right = new THREE.Vector3(-tangent.z, 0, tangent.x);
  if (right.lengthSq() < EPSILON) {
    right.set(1, 0, 0);
  } else {
    right.normalize();
  }
  return right;
}

function createSample(
  position: THREE.Vector3,
  tangent: THREE.Vector3,
  distance: number,
  progress: number,
): RouteSample {
  const forward = tangent.clone();
  const forwardLengthSq = forward.lengthSq();
  if (!Number.isFinite(forwardLengthSq) || forwardLengthSq < EPSILON) {
    forward.set(0, 0, -1);
  } else {
    forward.normalize();
  }

  return {
    position: position.clone(),
    tangent: forward,
    right: createRight(forward),
    distance,
    progress: THREE.MathUtils.clamp(progress, 0, 1),
  };
}

function computeBounds(samples: readonly RouteSample[]): RouteBounds {
  let minX = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  let minY = Number.POSITIVE_INFINITY;
  let maxY = Number.NEGATIVE_INFINITY;
  let minZ = Number.POSITIVE_INFINITY;
  let maxZ = Number.NEGATIVE_INFINITY;

  for (const sample of samples) {
    const { x, y, z } = sample.position;
    minX = Math.min(minX, x);
    maxX = Math.max(maxX, x);
    minY = Math.min(minY, y);
    maxY = Math.max(maxY, y);
    minZ = Math.min(minZ, z);
    maxZ = Math.max(maxZ, z);
  }

  return {
    minX,
    maxX,
    minY,
    maxY,
    minZ,
    maxZ,
    width: maxX - minX,
    depth: maxZ - minZ,
    center: new THREE.Vector3((minX + maxX) / 2, (minY + maxY) / 2, (minZ + maxZ) / 2),
  };
}

/**
 * Costruisce il percorso del diorama dai dati delle tappe.
 *
 * La prima tappa è l'origine; gli hint `route` delle tappe successive descrivono
 * il tratto che vi arriva: `length` = avanzamento orizzontale, `turn` = variazione
 * di direzione in radianti (positivo = destra), `rise` = dislivello verticale.
 * La curva è una Catmull-Rom centripeta; nessuna coordinata è hardcoded qui dentro.
 */
export function buildRoute(stops: readonly JourneyStop[]): JourneyRoute {
  const firstStop = stops[0];
  if (!firstStop) {
    throw new Error('buildRoute richiede almeno una tappa.');
  }

  const controlPoints: THREE.Vector3[] = [new THREE.Vector3(0, 0, 0)];
  const headings: number[] = [0];
  let heading = 0;
  let x = 0;
  let y = 0;
  let z = 0;

  for (let index = 1; index < stops.length; index += 1) {
    const stop = stops[index];
    if (!stop) {
      continue;
    }
    const hint = resolveHint(stop);
    heading += hint.turn;
    x += Math.sin(heading) * hint.length;
    z -= Math.cos(heading) * hint.length;
    y += hint.rise;
    controlPoints.push(new THREE.Vector3(x, y, z));
    headings.push(heading);
  }

  // Una sola tappa: aggiunge un tratto rettilineo di default per avere una curva valida.
  if (controlPoints.length === 1) {
    controlPoints.push(new THREE.Vector3(0, 0, -ROUTE_DEFAULTS.length));
    headings.push(0);
  }

  const curve = new THREE.CatmullRomCurve3(controlPoints, false, 'centripetal');
  const legs = controlPoints.length - 1;
  const divisions = legs * ARC_DIVISIONS_PER_LEG;
  curve.arcLengthDivisions = divisions;
  curve.updateArcLengths();
  const lengths = curve.getLengths(divisions);
  const length = lengths[divisions] ?? Number.NaN;

  if (!Number.isFinite(length) || length <= 0) {
    throw new Error('Impossibile costruire il percorso: lunghezza della curva non valida.');
  }

  const stopsFrames: RouteStopFrame[] = [];
  let previousProgress = 0;

  for (let index = 0; index < stops.length; index += 1) {
    const stop = stops[index];
    if (!stop) {
      continue;
    }
    const controlIndex = Math.min(index, controlPoints.length - 1);
    const controlPoint = controlPoints[controlIndex];
    if (!controlPoint) {
      continue;
    }

    const divisionIndex = Math.round((controlIndex / legs) * divisions);
    const distance = lengths[divisionIndex] ?? 0;
    let progress: number;
    if (index === 0) {
      progress = 0;
    } else if (index === stops.length - 1) {
      progress = 1;
    } else {
      progress = THREE.MathUtils.clamp(distance / length, previousProgress, 1);
    }
    previousProgress = progress;

    const sample = createSample(controlPoint, curve.getTangentAt(progress), distance, progress);
    stopsFrames.push({
      id: stop.id,
      index,
      kind: stop.kind,
      layout: stop.layout,
      landmark: stop.scene.landmark,
      accent: stop.scene.accent,
      seed: stop.scene.seed,
      position: controlPoint.clone(),
      tangent: sample.tangent,
      right: sample.right,
      heading: headings[controlIndex] ?? 0,
      progress,
      distance,
    });
  }

  const entry = ROUTE_DEFAULTS.entryExtension;
  const exit = ROUTE_DEFAULTS.exitExtension;
  const samples: RouteSample[] = [];
  const firstFrame = stopsFrames[0];
  const lastFrame = stopsFrames[stopsFrames.length - 1];

  if (firstFrame) {
    const entrySteps = Math.max(1, Math.round(entry / SAMPLE_SPACING));
    for (let step = entrySteps; step >= 1; step -= 1) {
      const offset = -(step / entrySteps) * entry;
      const position = firstFrame.position.clone().addScaledVector(firstFrame.tangent, offset);
      samples.push(createSample(position, firstFrame.tangent, offset, 0));
    }
  }

  const curveSteps = Math.max(divisions, Math.ceil(length / SAMPLE_SPACING));
  for (let step = 0; step <= curveSteps; step += 1) {
    const progress = step / curveSteps;
    const position = curve.getPointAt(progress);
    const tangent = curve.getTangentAt(progress);
    samples.push(createSample(position, tangent, progress * length, progress));
  }

  if (lastFrame) {
    const exitSteps = Math.max(1, Math.round(exit / SAMPLE_SPACING));
    for (let step = 1; step <= exitSteps; step += 1) {
      const offset = (step / exitSteps) * exit;
      const position = lastFrame.position.clone().addScaledVector(lastFrame.tangent, offset);
      samples.push(createSample(position, lastFrame.tangent, length + offset, 1));
    }
  }

  const bounds = computeBounds(samples);
  const seed = stops.reduce((total, stop) => total + stop.scene.seed, 0);
  const stopById = new Map(stopsFrames.map((frame) => [frame.id, frame]));

  // Stessi scratch di `Curve#getTangent`: il drive campiona ogni frame senza allocare.
  const samplePoint = new THREE.Vector3();
  const sampleBefore = new THREE.Vector3();
  const sampleAfter = new THREE.Vector3();

  const writeSampleAt = (progress: number, target: RouteSampleTarget): void => {
    const clamped = THREE.MathUtils.clamp(Number.isFinite(progress) ? progress : 0, 0, 1);
    const t = curve.getUtoTmapping(clamped);
    let t1 = t - 0.0001;
    let t2 = t + 0.0001;
    if (t1 < 0) t1 = 0;
    if (t2 > 1) t2 = 1;
    curve.getPoint(t, samplePoint);
    curve.getPoint(t1, sampleBefore);
    curve.getPoint(t2, sampleAfter);

    target.position.copy(samplePoint);
    target.tangent.copy(sampleAfter).sub(sampleBefore).normalize();
    const forward = target.tangent;
    const forwardLengthSq = forward.lengthSq();
    if (!Number.isFinite(forwardLengthSq) || forwardLengthSq < EPSILON) {
      forward.set(0, 0, -1);
    } else {
      forward.normalize();
    }
    const right = target.right;
    right.set(-forward.z, 0, forward.x);
    if (right.lengthSq() < EPSILON) {
      right.set(1, 0, 0);
    } else {
      right.normalize();
    }
    target.distance = clamped * length;
    target.progress = clamped;
  };

  const sampleAt = (progress: number): RouteSample => {
    const target: RouteSampleTarget = {
      position: new THREE.Vector3(),
      tangent: new THREE.Vector3(),
      right: new THREE.Vector3(),
      distance: 0,
      progress: 0,
    };
    writeSampleAt(progress, target);
    return target;
  };

  const sampleAtDistance = (distance: number): RouteSample => {
    const target = Number.isFinite(distance) ? distance : 0;
    const first = samples[0];
    const last = samples[samples.length - 1];
    if (!first || !last) {
      return sampleAt(0);
    }
    if (target <= first.distance) {
      return createSample(first.position, first.tangent, first.distance, 0);
    }
    if (target >= last.distance) {
      return createSample(last.position, last.tangent, last.distance, 1);
    }

    let low = 0;
    let high = samples.length - 1;
    while (high - low > 1) {
      const middle = (low + high) >> 1;
      const middleSample = samples[middle];
      if (!middleSample) {
        break;
      }
      if (middleSample.distance <= target) {
        low = middle;
      } else {
        high = middle;
      }
    }

    const before = samples[low];
    const after = samples[high];
    if (!before || !after) {
      return sampleAt(0);
    }
    const span = after.distance - before.distance;
    const t = span > EPSILON ? THREE.MathUtils.clamp((target - before.distance) / span, 0, 1) : 0;
    const position = before.position.clone().lerp(after.position, t);
    const tangent = before.tangent.clone().lerp(after.tangent, t).normalize();
    return createSample(
      position,
      tangent,
      target,
      before.progress + (after.progress - before.progress) * t,
    );
  };

  return {
    curve,
    length,
    seed,
    stops: stopsFrames,
    samples,
    bounds,
    extension: { entry, exit },
    sampleAt,
    writeSampleAt,
    sampleAtDistance,
    getStop: (id: string) => stopById.get(id),
  };
}
