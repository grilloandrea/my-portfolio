import * as THREE from 'three';
import type { DriveFrame } from '../../drive/DriveSource.ts';
import { CAR_SPEC } from '../car/createCar.ts';
import { DUST_BUDGETS, type QualityProfile, type QualityTier } from '../quality.ts';
import type { ResourceScope } from '../resources.ts';
import { ROAD } from './road.ts';

export { DUST_BUDGETS };

/** Parametri del pool di polvere: capacità massima (tier alto), soglia di velocità e vita breve. */
export const DUST = {
  capacity: DUST_BUDGETS.high,
  /** Sotto questa velocità (unità/s, in valore assoluto) non viene emessa polvere. */
  minSpeed: 2.2,
  /** Velocità a cui il ritmo di emissione satura. */
  fullSpeed: 12,
  emissionRate: 28,
  maxAccumulator: 4,
  minLife: 0.45,
  maxLife: 0.8,
  /** La vita si accorcia alle alte velocità per limitare la scia a una lunghezza finita. */
  trailSpeed: 9,
  minLifeScale: 0.28,
  minSize: 0.08,
  maxSize: 0.125,
  growth: 2.9,
  /** Schiacciamento verticale dei puff: nuvole basse, non sassi. */
  flatten: 0.72,
  fadeStart: 0.55,
  drag: 1.6,
  lift: 0.18,
  riseMin: 0.35,
  riseMax: 0.5,
  pushMin: 0.35,
  pushMax: 0.55,
  spreadMin: 0.08,
  spreadMax: 0.24,
  opacity: 0.4,
  maxDelta: 0.1,
} as const;

const DUST_PALETTE = [0xf3e8d4, 0xeadbc2, 0xe2d0b2] as const;

export interface DustOptions {
  readonly seed: number;
  readonly quality: QualityProfile;
  readonly scope: ResourceScope;
  /** Se true, il pool resta vuoto (reduced motion). */
  readonly reducedMotion?: () => boolean;
}

export interface DustSystem {
  /** Mesh pooled (`null` in qualità bassa): 1 draw call quando ci sono puff attivi. */
  readonly mesh: THREE.InstancedMesh | null;
  /** Capacità allocata per il tier iniziale (0 in qualità bassa). */
  readonly capacity: number;
  /** Limite di puff attivi corrente (cambia con `setTier`). */
  readonly budget: number;
  readonly activeCount: number;
  readonly isSettled: boolean;
  /** Aggiorna il pool; ritorna true se restano puff attivi (servono altri frame). */
  update(frame: DriveFrame, deltaSeconds: number, snap?: boolean): boolean;
  /** Cambia il budget runtime (adattamento qualità): 0 svuota e spegne il pool. */
  setTier(tier: QualityTier): void;
  clear(): void;
}

interface DustParticle {
  readonly position: THREE.Vector3;
  readonly velocity: THREE.Vector3;
  age: number;
  life: number;
  size: number;
  spinX: number;
  spinY: number;
  spinRate: number;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function smoothstep(edge0: number, edge1: number, value: number): number {
  if (edge1 <= edge0) {
    return value < edge0 ? 0 : 1;
  }
  const t = clamp((value - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function createDisabledDust(): DustSystem {
  return {
    mesh: null,
    capacity: 0,
    get budget(): number {
      return 0;
    },
    get activeCount(): number {
      return 0;
    },
    get isSettled(): boolean {
      return true;
    },
    update(): boolean {
      return false;
    },
    setTier(): void {
      // Nessun pool allocato in qualità bassa.
    },
    clear(): void {
      // Nessun pool allocato in qualità bassa.
    },
  };
}

/**
 * Polvere pooled dietro le ruote: `InstancedMesh` con capacità fissa per tier
 * (26 alto, 18 medio, 0 basso) e nessuna allocazione per frame. Viene emessa
 * solo oltre `DUST.minSpeed`, da zero puff in qualità bassa o con reduced motion,
 * e si esaurisce da sola a veicolo fermo così il loop RAF può fermarsi.
 */
export function createDust(options: DustOptions): DustSystem {
  const initialBudget = DUST_BUDGETS[options.quality.tier];
  if (initialBudget <= 0) {
    return createDisabledDust();
  }

  const { scope } = options;
  let budget = initialBudget;
  const geometry = scope.add(new THREE.IcosahedronGeometry(1, 1));
  const material = scope.add(
    new THREE.MeshStandardMaterial({
      name: 'dust',
      color: 0xffffff,
      roughness: 1,
      metalness: 0,
      transparent: true,
      opacity: DUST.opacity,
      depthWrite: false,
    }),
  );
  const mesh = new THREE.InstancedMesh(geometry, material, initialBudget);
  scope.add(mesh);
  mesh.name = 'dust';
  mesh.count = 0;
  mesh.visible = false;
  mesh.frustumCulled = false;
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  mesh.renderOrder = 1;
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

  const palette = DUST_PALETTE.map((hex) => new THREE.Color(hex));
  for (let index = 0; index < initialBudget; index += 1) {
    const color = palette[index % palette.length];
    if (color) {
      mesh.setColorAt(index, color);
    }
  }
  if (mesh.instanceColor) {
    mesh.instanceColor.needsUpdate = true;
  }

  // Pool fisso: i puff vivi occupano sempre i primi `count` slot.
  const particles: DustParticle[] = Array.from({ length: initialBudget }, () => ({
    position: new THREE.Vector3(),
    velocity: new THREE.Vector3(),
    age: 0,
    life: 0,
    size: 0,
    spinX: 0,
    spinY: 0,
    spinRate: 0,
  }));

  const dummy = new THREE.Object3D();
  const horizontalForward = new THREE.Vector3(0, 0, -1);
  const right = new THREE.Vector3(1, 0, 0);

  const seed = Number.isFinite(options.seed) ? Math.trunc(options.seed) : 1;
  let randomState = (Math.imul(seed, 2654435761) ^ 0x9e3779b9) >>> 0;
  if (randomState === 0) {
    randomState = 0x6d2b79f5;
  }
  const random = (): number => {
    randomState ^= randomState << 13;
    randomState >>>= 0;
    randomState ^= randomState >>> 17;
    randomState ^= randomState << 5;
    randomState >>>= 0;
    return randomState / 4294967296;
  };

  let count = 0;
  let accumulator = 0;

  const removeParticle = (index: number): void => {
    const last = count - 1;
    const current = particles[index];
    const replacement = particles[last];
    if (index !== last && current && replacement) {
      particles[index] = replacement;
      particles[last] = current;
    }
    count = Math.max(0, last);
  };

  const clear = (): void => {
    count = 0;
    accumulator = 0;
    mesh.count = 0;
    mesh.visible = false;
  };

  const emit = (frame: DriveFrame, moveDirection: 1 | -1, absSpeed: number): void => {
    const particle = particles[count];
    if (!particle) {
      return;
    }
    count += 1;

    const side = random() < 0.5 ? -1 : 1;
    const axleZ = moveDirection > 0 ? CAR_SPEC.rearAxleZ : CAR_SPEC.frontAxleZ;
    const lateral = side * CAR_SPEC.trackHalf * (0.82 + random() * 0.2);
    const height = ROAD.surfaceLift + 0.11 + random() * 0.05;

    particle.position
      .set(frame.position.x, frame.position.y, frame.position.z)
      .addScaledVector(horizontalForward, -axleZ)
      .addScaledVector(right, lateral);
    particle.position.y += height;

    const push = DUST.pushMin + random() * DUST.pushMax;
    const spread = DUST.spreadMin + random() * DUST.spreadMax;
    const rise = DUST.riseMin + random() * DUST.riseMax;
    particle.velocity
      .set(0, rise, 0)
      .addScaledVector(horizontalForward, -moveDirection * push)
      .addScaledVector(right, side * spread);

    const speedScale = clamp(DUST.trailSpeed / Math.max(absSpeed, 0.001), DUST.minLifeScale, 1);
    particle.age = 0;
    particle.life = (DUST.minLife + random() * (DUST.maxLife - DUST.minLife)) * speedScale;
    particle.size = DUST.minSize + random() * (DUST.maxSize - DUST.minSize);
    particle.spinX = (random() - 0.5) * 0.8;
    particle.spinY = random() * Math.PI * 2;
    particle.spinRate = (random() - 0.5) * 2.4;
  };

  const writeInstances = (): void => {
    for (let index = 0; index < count; index += 1) {
      const particle = particles[index];
      if (!particle) {
        continue;
      }
      const t = clamp(particle.age / Math.max(particle.life, 0.0001), 0, 1);
      const ease = 1 - (1 - t) * (1 - t);
      const fade = 1 - smoothstep(DUST.fadeStart, 1, t);
      const scale = particle.size * (1 + (DUST.growth - 1) * ease) * fade;
      dummy.position.copy(particle.position);
      dummy.rotation.set(
        particle.spinX,
        particle.spinY + particle.spinRate * particle.age,
        particle.spinX * 0.5,
      );
      dummy.scale.set(
        Math.max(0.0001, scale),
        Math.max(0.0001, scale * DUST.flatten),
        Math.max(0.0001, scale),
      );
      dummy.updateMatrix();
      mesh.setMatrixAt(index, dummy.matrix);
    }
    mesh.count = count;
    mesh.visible = count > 0;
    mesh.instanceMatrix.needsUpdate = true;
  };

  const setTier = (tier: QualityTier): void => {
    const next = Math.min(DUST_BUDGETS[tier], initialBudget);
    if (next === budget) {
      return;
    }
    budget = next;
    if (budget <= 0) {
      clear();
    } else if (count > budget) {
      count = budget;
      mesh.count = count;
      mesh.visible = count > 0;
    }
  };

  return {
    mesh,
    capacity: initialBudget,

    get budget(): number {
      return budget;
    },

    get activeCount(): number {
      return count;
    },

    get isSettled(): boolean {
      return count === 0;
    },

    update(frame: DriveFrame, deltaSeconds: number, snap = false): boolean {
      if (snap || options.reducedMotion?.() || budget <= 0) {
        clear();
        return false;
      }

      const dt = Number.isFinite(deltaSeconds) ? clamp(deltaSeconds, 0, DUST.maxDelta) : 0;
      const speed = Number.isFinite(frame.speed) ? frame.speed : 0;
      const absSpeed = Math.abs(speed);

      if (dt > 0) {
        for (let index = count - 1; index >= 0; index -= 1) {
          const particle = particles[index];
          if (!particle) {
            continue;
          }
          particle.age += dt;
          if (particle.age >= particle.life) {
            removeParticle(index);
            continue;
          }
          const drag = Math.exp(-DUST.drag * dt);
          particle.velocity.multiplyScalar(drag);
          particle.position.addScaledVector(particle.velocity, dt);
          particle.position.y += DUST.lift * dt;
        }

        const position = frame.position;
        const forward = frame.forward;
        const valid =
          Number.isFinite(position.x) &&
          Number.isFinite(position.y) &&
          Number.isFinite(position.z) &&
          Number.isFinite(forward.x) &&
          Number.isFinite(forward.z);

        if (valid && absSpeed > DUST.minSpeed) {
          horizontalForward.set(forward.x, 0, forward.z);
          if (horizontalForward.lengthSq() < 1e-8) {
            horizontalForward.set(0, 0, -1);
          } else {
            horizontalForward.normalize();
          }
          right.set(-horizontalForward.z, 0, horizontalForward.x);

          const ratio = clamp((absSpeed - DUST.minSpeed) / (DUST.fullSpeed - DUST.minSpeed), 0, 1);
          const rate = DUST.emissionRate * (0.25 + 0.75 * ratio);
          accumulator = Math.min(DUST.maxAccumulator, accumulator + rate * dt);
          const moveDirection: 1 | -1 = speed >= 0 ? 1 : -1;

          while (accumulator >= 1 && count < budget) {
            accumulator -= 1;
            emit(frame, moveDirection, absSpeed);
          }
          if (count >= budget) {
            accumulator = Math.min(accumulator, 0.99);
          }
        } else {
          accumulator = 0;
        }
      }

      if (count === 0) {
        mesh.count = 0;
        mesh.visible = false;
        return false;
      }

      writeInstances();
      return true;
    },

    setTier,
    clear,
  };
}
