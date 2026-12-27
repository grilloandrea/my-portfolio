import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { QualityProfile, QualityTier } from '../quality.ts';
import type { ResourceScope } from '../resources.ts';
import type { JourneyRoute } from '../route.ts';

/** Parametri dell'atmosfera: nuvole leggere, vento e tempo di risveglio dopo il movimento. */
export const AMBIENT = {
  cloudBudgets: { high: 12, medium: 9, low: 6 } as Readonly<Record<QualityTier, number>>,
  cloudMargin: 26,
  /** Ogni nuvola nasce davanti a una tappa: avanzamento e scostamento laterale lungo la tangente. */
  cloudAheadMin: 26,
  cloudAheadMax: 52,
  cloudLateralMin: 3,
  cloudLateralMax: 19,
  /** Distanza minima delle nuvole dal percorso: niente nuvoloni sopra la camera. */
  cloudRoadClearance: 13,
  cloudSpacing: 10,
  /** Quote basse rispetto ai bounds: entrano nella fascia di cielo visibile dalla follow camera. */
  cloudMinHeight: 3.8,
  cloudMaxHeight: 5.1,
  cloudDrift: 0.42,
  /** Secondi di brezza residua dopo che drive, camera e camper si sono assestati. */
  holdSeconds: 2.4,
  maxDelta: 0.1,
} as const;

/** Direzione del vento (la stessa di bandiere e chiome). */
export const AMBIENT_WIND = new THREE.Vector3(0.84, 0, 0.54).normalize();

const CLOUD_COLORS = [0xfff9ee, 0xf8f1e4, 0xffffff] as const;

export interface WindTarget {
  setWind(time: number): void;
}

export interface AmbientSystem {
  readonly group: THREE.Group;
  /** Nuvole disegnate nel tier corrente (≤ capacità generata). */
  readonly cloudCount: number;
  /** Tempo del vento in secondi (0 a riposo o in reduced motion). */
  readonly time: number;
  readonly isSettled: boolean;
  /**
   * Avanza nuvole, chiome e bandiere. `motionActive` tiene sveglia la brezza
   * finché drive, camera, camper o polvere si muovono; poi la brezza si spegne
   * da sola dopo `holdSeconds`, così il loop RAF unico può fermarsi.
   * Restituisce true se servono altri frame.
   */
  update(deltaSeconds: number, snap?: boolean, motionActive?: boolean): boolean;
  /** Riduce o ripristina le nuvole disegnate in base al tier (adattamento runtime). */
  setTier(tier: QualityTier): void;
}

export interface CreateAmbientOptions {
  readonly route: JourneyRoute;
  readonly quality: QualityProfile;
  readonly scope: ResourceScope;
  readonly windTargets?: readonly WindTarget[];
  /** Se true, nuvole e vento restano fermi (reduced motion). */
  readonly reducedMotion?: () => boolean;
  /** Seed opzionale (default: `route.seed`). */
  readonly seed?: number;
}

interface CloudInstance {
  readonly lateral: number;
  readonly along: number;
  readonly y: number;
  readonly scaleX: number;
  readonly scaleY: number;
  readonly scaleZ: number;
  readonly rotY: number;
  readonly speed: number;
}

function createSeedRandom(seed: number): () => number {
  let state = (Math.imul(Math.trunc(seed), 2654435761) ^ 0x9e3779b9) >>> 0;
  if (state === 0) {
    state = 0x6d2b79f5;
  }
  return () => {
    state ^= state << 13;
    state >>>= 0;
    state ^= state >>> 17;
    state ^= state << 5;
    state >>>= 0;
    return state / 4294967296;
  };
}

/** Nuvola low-poly: quattro lobi facettati, origine al centro. */
function createCloudGeometry(): THREE.BufferGeometry {
  const puffs: Array<{
    x: number;
    y: number;
    z: number;
    sx: number;
    sy: number;
    sz: number;
    detail: 0 | 1;
  }> = [
    { x: 0, y: 0, z: 0, sx: 1.35, sy: 0.95, sz: 1.0, detail: 1 },
    { x: -1.22, y: -0.08, z: 0.14, sx: 0.92, sy: 0.68, sz: 0.8, detail: 0 },
    { x: 1.18, y: -0.12, z: -0.06, sx: 0.96, sy: 0.7, sz: 0.84, detail: 0 },
    { x: 0.38, y: 0.42, z: 0.34, sx: 0.72, sy: 0.56, sz: 0.64, detail: 0 },
  ];
  const parts = puffs.map((puff) => {
    const geometry = new THREE.IcosahedronGeometry(1, puff.detail);
    geometry.scale(puff.sx, puff.sy, puff.sz);
    geometry.translate(puff.x, puff.y, puff.z);
    return geometry;
  });
  const merged = mergeGeometries(parts, false);
  for (const part of parts) {
    part.dispose();
  }
  if (!merged) {
    throw new Error('Impossibile creare la geometria delle nuvole.');
  }
  return merged;
}

/**
 * Atmosfera leggera: un unico `InstancedMesh` di nuvole che scorrono lentamente
 * lungo il vento e un orologio di brezza che muove chiome e bandiere solo mentre
 * la scena è in movimento (più una coda breve). In reduced motion tutto resta
 * fermo e non viene chiesto nessun frame.
 */
export function createAmbient(options: CreateAmbientOptions): AmbientSystem {
  const { route, quality, scope } = options;
  const seed = Number.isFinite(options.seed) ? Math.trunc(options.seed ?? route.seed) : route.seed;
  const { bounds } = route;
  const count = AMBIENT.cloudBudgets[quality.tier];
  const span = Math.max(bounds.width, bounds.depth) + AMBIENT.cloudMargin * 2;
  const halfSpan = span / 2;
  const random = createSeedRandom(seed * 37 + 613);
  const grandCenterX = bounds.center.x;
  const grandCenterZ = bounds.center.z;
  const perpX = -AMBIENT_WIND.z;
  const perpZ = AMBIENT_WIND.x;

  const cloudDistanceToRoad = (x: number, z: number): number => {
    let best = Number.POSITIVE_INFINITY;
    for (let index = 0; index < route.samples.length - 1; index += 1) {
      const before = route.samples[index];
      const after = route.samples[index + 1];
      if (!before || !after) {
        continue;
      }
      const ax = before.position.x;
      const az = before.position.z;
      const dx = after.position.x - ax;
      const dz = after.position.z - az;
      const lengthSq = dx * dx + dz * dz;
      let t = lengthSq > 1e-12 ? ((x - ax) * dx + (z - az) * dz) / lengthSq : 0;
      t = Math.min(1, Math.max(0, t));
      const px = ax + dx * t;
      const pz = az + dz * t;
      const distance = Math.hypot(x - px, z - pz);
      if (distance < best) {
        best = distance;
      }
    }
    return best;
  };

  // Ogni nuvola è ancorata davanti a una tappa lungo la sua tangente, con
  // scostamento laterale seedato: resta nella fascia di cielo visibile dalla
  // follow camera a ogni stop, senza mai finire sopra la strada.
  const clouds: CloudInstance[] = [];
  const cloudPositions: Array<{ x: number; z: number }> = [];
  const stopsList = route.stops;
  for (let slot = 0; slot < count && stopsList.length > 0; slot += 1) {
    const stop = stopsList[slot % stopsList.length];
    if (!stop) {
      continue;
    }
    const forward = new THREE.Vector3(stop.tangent.x, 0, stop.tangent.z);
    if (forward.lengthSq() < 1e-8) {
      forward.set(0, 0, -1);
    } else {
      forward.normalize();
    }
    const right = new THREE.Vector3(-forward.z, 0, forward.x);
    for (let attempt = 0; attempt < 48; attempt += 1) {
      const ahead =
        AMBIENT.cloudAheadMin + random() * (AMBIENT.cloudAheadMax - AMBIENT.cloudAheadMin);
      const side = (slot + attempt) % 2 === 0 ? 1 : -1;
      const lateral =
        side *
        (AMBIENT.cloudLateralMin + random() * (AMBIENT.cloudLateralMax - AMBIENT.cloudLateralMin));
      const px = stop.position.x + forward.x * ahead + right.x * lateral;
      const pz = stop.position.z + forward.z * ahead + right.z * lateral;
      if (cloudDistanceToRoad(px, pz) < AMBIENT.cloudRoadClearance) {
        continue;
      }
      if (
        cloudPositions.some(
          (cloud) => Math.hypot(cloud.x - px, cloud.z - pz) < AMBIENT.cloudSpacing,
        )
      ) {
        continue;
      }
      const offsetX = px - grandCenterX;
      const offsetZ = pz - grandCenterZ;
      cloudPositions.push({ x: px, z: pz });
      clouds.push({
        along: offsetX * AMBIENT_WIND.x + offsetZ * AMBIENT_WIND.z,
        lateral: offsetX * perpX + offsetZ * perpZ,
        y:
          bounds.maxY +
          AMBIENT.cloudMinHeight +
          random() * (AMBIENT.cloudMaxHeight - AMBIENT.cloudMinHeight),
        scaleX: 2.0 + random() * 1.3,
        scaleY: 0.68 + random() * 0.34,
        scaleZ: 1.3 + random() * 0.6,
        rotY: (random() - 0.5) * 0.45,
        speed: AMBIENT.cloudDrift * (0.78 + random() * 0.5),
      });
      break;
    }
  }

  const geometry = scope.add(createCloudGeometry());
  const material = scope.add(
    new THREE.MeshStandardMaterial({
      name: 'ambient-clouds',
      color: 0xfffaf0,
      emissive: 0xf4ecdc,
      emissiveIntensity: 0.36,
      roughness: 1,
      metalness: 0,
      flatShading: true,
    }),
  );
  const generatedCount = clouds.length;
  const cloudMesh = new THREE.InstancedMesh(geometry, material, Math.max(1, generatedCount));
  cloudMesh.name = 'ambient-clouds';
  cloudMesh.count = Math.min(AMBIENT.cloudBudgets[quality.tier], generatedCount);
  cloudMesh.castShadow = false;
  cloudMesh.receiveShadow = false;
  cloudMesh.frustumCulled = false;
  cloudMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  scope.add(cloudMesh);

  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  for (let index = 0; index < generatedCount; index += 1) {
    cloudMesh.setColorAt(
      index,
      color.set(CLOUD_COLORS[index % CLOUD_COLORS.length] ?? CLOUD_COLORS[0]),
    );
  }
  if (cloudMesh.instanceColor) {
    cloudMesh.instanceColor.needsUpdate = true;
  }

  const writeClouds = (time: number): void => {
    // Scrive tutte le nuvole generate: se il tier risale, le matrici sono già pronte.
    for (let index = 0; index < generatedCount; index += 1) {
      const cloud = clouds[index];
      if (!cloud) {
        continue;
      }
      // Scorrimento lungo il vento con avvolgimento ai bordi (fuori vista, nella nebbia).
      const raw = cloud.along + time * cloud.speed;
      const wrapped =
        ((((raw + halfSpan) % (halfSpan * 2)) + halfSpan * 2) % (halfSpan * 2)) - halfSpan;
      const px = grandCenterX + AMBIENT_WIND.x * wrapped + perpX * cloud.lateral;
      const pz = grandCenterZ + AMBIENT_WIND.z * wrapped + perpZ * cloud.lateral;
      dummy.position.set(px, cloud.y, pz);
      dummy.rotation.set(0, cloud.rotY, 0);
      dummy.scale.set(cloud.scaleX, cloud.scaleY, cloud.scaleZ);
      dummy.updateMatrix();
      cloudMesh.setMatrixAt(index, dummy.matrix);
    }
    cloudMesh.instanceMatrix.needsUpdate = true;
  };

  const targets = options.windTargets ?? [];
  let time = 0;
  let hold = 0;
  let appliedTime = Number.NaN;

  const applyTime = (next: number): void => {
    if (next === appliedTime) {
      return;
    }
    appliedTime = next;
    writeClouds(next);
    for (const target of targets) {
      target.setWind(next);
    }
  };

  applyTime(0);

  return {
    group: (() => {
      const group = new THREE.Group();
      group.name = 'ambient';
      group.add(cloudMesh);
      return group;
    })(),

    get cloudCount(): number {
      return cloudMesh.count;
    },

    get time(): number {
      return time;
    },

    get isSettled(): boolean {
      return hold <= 0;
    },

    setTier(tier: QualityTier): void {
      cloudMesh.count = Math.min(AMBIENT.cloudBudgets[tier], generatedCount);
    },

    update(deltaSeconds: number, snap = false, motionActive = false): boolean {
      if (snap || options.reducedMotion?.()) {
        time = 0;
        hold = 0;
        applyTime(0);
        return false;
      }

      const dt = Number.isFinite(deltaSeconds)
        ? Math.min(Math.max(deltaSeconds, 0), AMBIENT.maxDelta)
        : 0;

      if (motionActive) {
        hold = AMBIENT.holdSeconds;
      }
      if (hold <= 0) {
        return false;
      }
      if (dt > 0) {
        hold = Math.max(0, hold - dt);
        time += dt;
        applyTime(time);
      }
      return hold > 0;
    },
  };
}
