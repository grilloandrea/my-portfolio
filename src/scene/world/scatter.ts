import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { QualityProfile, QualityTier } from '../quality.ts';
import type { ResourceScope } from '../resources.ts';
import type { JourneyRoute } from '../route.ts';
import type { LandmarkSite } from './landmarks.ts';
import { ROAD_CORRIDOR_HALF_WIDTH } from './road.ts';
import { nearestRoadPoint, valueNoise, type TerrainSurface } from './terrain.ts';

export interface ScatterBudget {
  readonly trees: number;
  readonly rocks: number;
  readonly grass: number;
}

/** Tetti di istanze per tier: il seed è stabile, cambia solo la densità. */
export const SCATTER_BUDGETS: Readonly<Record<QualityTier, ScatterBudget>> = {
  high: { trees: 84, rocks: 56, grass: 520 },
  medium: { trees: 62, rocks: 40, grass: 340 },
  low: { trees: 38, rocks: 24, grass: 160 },
};

/** Regole di rigetto e ingombri dello scatter, in unità mondo. */
export const SCATTER = {
  /** Margine dell'area seminata oltre i bounds del percorso (dentro la shadow camera). */
  margin: 14,
  /** Distanze minime dal ciglio della strada (oltre alla spalla). */
  roadClearance: { trees: 2.6, rocks: 1.2, grass: 0.55 },
  /** Distanze minime dalle zone libere dei landmark. */
  siteClearance: { trees: 1.4, rocks: 0.5, grass: 0.06 },
  /** Spaziature minime tra istanze e pendenza massima del terreno. */
  spacing: { treeTree: 2.7, treeRock: 1.5, rockRock: 1.5, grassGrass: 0.6 },
  maxSlope: { trees: 0.78, rocks: 1.15, grass: 0.95 },
  trunkHeight: 1.7,
  crownOffset: 0.62,
} as const;

const TREE_COLORS = [0x6f8f69, 0x7c9d72, 0x60836a, 0x89a57b, 0x6a8c64, 0x789a70] as const;
const TRUNK_COLORS = [0x7a5b40, 0x6d523b, 0x86654a] as const;
const ROCK_COLORS = [0xc7b59b, 0xb6a48a, 0xd5c5ad, 0xa5947c] as const;
const GRASS_COLORS = [0x9eb184, 0xb4bf8d, 0xc9bc82, 0x8ca47a, 0xa9b88b] as const;

interface TreeInstance {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly groundY: number;
  readonly rotY: number;
  readonly scaleX: number;
  readonly scaleY: number;
  readonly scaleZ: number;
  readonly phase: number;
}

interface Placement2D {
  readonly x: number;
  readonly z: number;
}

export interface ScatterSystem {
  readonly group: THREE.Group;
  /** Istanze generate al momento della creazione (budget del tier iniziale). */
  readonly counts: ScatterBudget;
  /** Ondeggio leggero delle chiome (solo mentre l'ambient è sveglio). */
  setWind(time: number): void;
  resetWind(): void;
  /** Riduce o ripristina le istanze disegnate in base al tier (adattamento runtime). */
  setTier(tier: QualityTier): void;
}

export interface CreateScatterOptions {
  readonly route: JourneyRoute;
  readonly terrain: TerrainSurface;
  readonly sites: readonly LandmarkSite[];
  readonly quality: QualityProfile;
  readonly scope: ResourceScope;
  /** Seed opzionale (default: `route.seed`). */
  readonly seed?: number;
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

function pick<T>(list: readonly T[], random: () => number): T {
  const index = Math.min(list.length - 1, Math.floor(random() * list.length));
  return list[index] as T;
}

/** Scelta stabile di una tinta a partire da indice e seed (senza consumare il PRNG). */
function stablePick<T>(list: readonly T[], index: number, seed: number): T {
  const value = Math.abs(Math.sin((index + 1) * 12.9898 + seed * 0.37)) % 1;
  const position = Math.min(list.length - 1, Math.floor(value * list.length));
  return list[position] as T;
}

/** Chioma low-poly a quattro lobi, origine alla base della corona. */
function createCanopyGeometry(): THREE.BufferGeometry {
  const blobs: Array<{ x: number; y: number; z: number; sx: number; sy: number; sz: number }> = [
    { x: 0, y: 1.15, z: 0, sx: 1.0, sy: 0.98, sz: 1.0 },
    { x: 0.52, y: 1.62, z: 0.22, sx: 0.64, sy: 0.6, sz: 0.62 },
    { x: -0.5, y: 0.98, z: -0.28, sx: 0.58, sy: 0.55, sz: 0.58 },
    { x: 0.06, y: 1.82, z: -0.36, sx: 0.5, sy: 0.48, sz: 0.5 },
  ];
  const parts = blobs.map((blob) => {
    const geometry = new THREE.IcosahedronGeometry(1, 0);
    geometry.scale(blob.sx, blob.sy, blob.sz);
    geometry.translate(blob.x, blob.y, blob.z);
    return geometry;
  });
  const merged = mergeGeometries(parts, false);
  for (const part of parts) {
    part.dispose();
  }
  if (!merged) {
    throw new Error('Impossibile creare la geometria delle chiome.');
  }
  return merged;
}

/** Tronco a sei lati senza basi (estremità nascoste da terreno e chioma). */
function createTrunkGeometry(): THREE.BufferGeometry {
  const geometry = new THREE.CylinderGeometry(0.11, 0.19, SCATTER.trunkHeight, 6, 1, true);
  geometry.translate(0, SCATTER.trunkHeight / 2, 0);
  return geometry;
}

/** Ciuffo d'erba a quattro fili piegati, con base più scura. */
function createGrassGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const colors: number[] = [];
  const blades = 4;
  const heights = [0.42, 0.5, 0.38, 0.46];
  const leans = [0.16, -0.14, 0.1, -0.12];

  for (let blade = 0; blade < blades; blade += 1) {
    const angle = (blade / blades) * Math.PI + 0.35 * blade;
    const dx = Math.cos(angle);
    const dz = Math.sin(angle);
    const sx = -dz;
    const sz = dx;
    const h = heights[blade] ?? 0.42;
    const lean = leans[blade] ?? 0.1;
    const halfBase = 0.055;
    const halfTip = 0.014;
    const bx = dx * 0.05;
    const bz = dz * 0.05;
    const tx = dx * lean;
    const tz = dz * lean;

    const verts: Array<[number, number, number, number]> = [
      [bx - sx * halfBase, 0, bz - sz * halfBase, 0.7],
      [bx + sx * halfBase, 0, bz + sz * halfBase, 0.7],
      [tx + sx * halfTip, h, tz + sz * halfTip, 1],
      [tx - sx * halfTip, h, tz - sz * halfTip, 1],
    ];
    for (const index of [0, 1, 2, 0, 2, 3]) {
      const vertex = verts[index];
      if (!vertex) {
        continue;
      }
      positions.push(vertex[0], vertex[1], vertex[2]);
      colors.push(vertex[3], vertex[3], vertex[3]);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  return geometry;
}

function tooClose(list: readonly Placement2D[], x: number, z: number, spacing: number): boolean {
  const limitSq = spacing * spacing;
  for (const item of list) {
    const dx = item.x - x;
    const dz = item.z - z;
    if (dx * dx + dz * dz < limitSq) {
      return true;
    }
  }
  return false;
}

function isClearOfSites(
  sites: readonly LandmarkSite[],
  x: number,
  z: number,
  margin: number,
): boolean {
  for (const site of sites) {
    for (const clearing of site.clearings) {
      const dx = clearing.x - x;
      const dz = clearing.z - z;
      const limit = clearing.radius + margin;
      if (dx * dx + dz * dz < limit * limit) {
        return false;
      }
    }
  }
  return true;
}

function terrainSlope(terrain: TerrainSurface, x: number, z: number): number {
  const eps = 0.7;
  const dx = terrain.heightAt(x + eps, z) - terrain.heightAt(x - eps, z);
  const dz = terrain.heightAt(x, z + eps) - terrain.heightAt(x, z - eps);
  return Math.hypot(dx, dz) / (eps * 2);
}

/**
 * Scatter deterministico: alberi, rocce e ciuffi d'erba con `InstancedMesh`.
 * I candidati sono estratti con PRNG seedato, rifiutati se cadono su strada,
 * piazzole/zone landmark, versanti troppo ripidi o troppo vicini tra loro.
 */
export function createScatter(options: CreateScatterOptions): ScatterSystem {
  const { route, terrain, sites, quality, scope } = options;
  const seed = Number.isFinite(options.seed) ? Math.trunc(options.seed ?? route.seed) : route.seed;
  const budget = SCATTER_BUDGETS[quality.tier];
  const { bounds } = route;
  const minX = bounds.minX - SCATTER.margin;
  const maxX = bounds.maxX + SCATTER.margin;
  const minZ = bounds.minZ - SCATTER.margin;
  const maxZ = bounds.maxZ + SCATTER.margin;

  const group = new THREE.Group();
  group.name = 'scatter';

  const trees: TreeInstance[] = [];
  const rocks: Placement2D[] = [];
  const grass: Placement2D[] = [];

  const roadDistance = (x: number, z: number): number =>
    nearestRoadPoint(route.samples, x, z).distance;

  // --- Alberi -------------------------------------------------------------
  {
    const random = createSeedRandom(seed * 13 + 101);
    const maxAttempts = Math.max(80, budget.trees * 50);
    for (let attempt = 0; attempt < maxAttempts && trees.length < budget.trees; attempt += 1) {
      const x = minX + (maxX - minX) * random();
      const z = minZ + (maxZ - minZ) * random();
      // Boschetti: maschera di noise a bassa frequenza lascia radure aperte.
      const grove = valueNoise(x * 0.048 + 12.3, z * 0.048 - 7.1, seed + 301);
      if (grove < -0.14) {
        continue;
      }
      if (roadDistance(x, z) < ROAD_CORRIDOR_HALF_WIDTH + SCATTER.roadClearance.trees) {
        continue;
      }
      if (!isClearOfSites(sites, x, z, SCATTER.siteClearance.trees)) {
        continue;
      }
      if (terrainSlope(terrain, x, z) > SCATTER.maxSlope.trees) {
        continue;
      }
      if (
        tooClose(trees, x, z, SCATTER.spacing.treeTree) ||
        tooClose(rocks, x, z, SCATTER.spacing.treeRock)
      ) {
        continue;
      }

      const groundY = terrain.heightAt(x, z);
      const scale = 0.84 + random() * 0.6;
      const canopyY = scale * (0.84 + random() * 0.24);
      trees.push({
        x,
        y: groundY + SCATTER.crownOffset * scale - 0.06,
        z,
        groundY,
        rotY: random() * Math.PI * 2,
        scaleX: scale * (0.86 + random() * 0.26),
        scaleY: canopyY,
        scaleZ: scale * (0.86 + random() * 0.26),
        phase: random() * Math.PI * 2,
      });
    }
  }

  // --- Rocce --------------------------------------------------------------
  {
    const random = createSeedRandom(seed * 17 + 211);
    const maxAttempts = Math.max(80, budget.rocks * 50);
    for (let attempt = 0; attempt < maxAttempts && rocks.length < budget.rocks; attempt += 1) {
      const x = minX + (maxX - minX) * random();
      const z = minZ + (maxZ - minZ) * random();
      const cluster = valueNoise(x * 0.075 - 4.4, z * 0.075 + 18.6, seed + 401);
      if (cluster < -0.25) {
        continue;
      }
      if (roadDistance(x, z) < ROAD_CORRIDOR_HALF_WIDTH + SCATTER.roadClearance.rocks) {
        continue;
      }
      if (!isClearOfSites(sites, x, z, SCATTER.siteClearance.rocks)) {
        continue;
      }
      if (terrainSlope(terrain, x, z) > SCATTER.maxSlope.rocks) {
        continue;
      }
      if (
        tooClose(rocks, x, z, SCATTER.spacing.rockRock) ||
        tooClose(trees, x, z, SCATTER.spacing.treeRock)
      ) {
        continue;
      }
      rocks.push({ x, z });
    }
  }

  // --- Erba ---------------------------------------------------------------
  {
    const random = createSeedRandom(seed * 19 + 307);
    const maxAttempts = Math.max(200, budget.grass * 24);
    for (let attempt = 0; attempt < maxAttempts && grass.length < budget.grass; attempt += 1) {
      const x = minX + (maxX - minX) * random();
      const z = minZ + (maxZ - minZ) * random();
      const distance = roadDistance(x, z);
      if (distance < ROAD_CORRIDOR_HALF_WIDTH + SCATTER.roadClearance.grass) {
        continue;
      }
      // Preferenza per i bordi strada e le radure visibili, con qualche ciuffo lontano.
      if (distance > 24 && random() > 0.18) {
        continue;
      }
      const patch = valueNoise(x * 0.12 + 5.7, z * 0.12 - 11.2, seed + 503);
      if (patch < -0.3 && random() > 0.35) {
        continue;
      }
      if (!isClearOfSites(sites, x, z, SCATTER.siteClearance.grass)) {
        continue;
      }
      if (terrainSlope(terrain, x, z) > SCATTER.maxSlope.grass) {
        continue;
      }
      if (tooClose(grass, x, z, SCATTER.spacing.grassGrass)) {
        continue;
      }
      grass.push({ x, z });
    }
  }

  // --- Mesh istanziate ----------------------------------------------------
  const dummy = new THREE.Object3D();
  let applyWind: (time: number) => void = () => {
    // Nessuna chioma da muovere.
  };
  let resetWind: () => void = () => {
    // Nessuna chioma da ripristinare.
  };

  let canopyMesh: THREE.InstancedMesh | null = null;
  let trunkMesh: THREE.InstancedMesh | null = null;
  let rockMesh: THREE.InstancedMesh | null = null;
  let grassMesh: THREE.InstancedMesh | null = null;
  if (trees.length > 0) {
    const canopyGeometry = scope.add(createCanopyGeometry());
    const canopyMaterial = scope.add(
      new THREE.MeshStandardMaterial({
        name: 'scatter-canopy',
        color: 0xffffff,
        roughness: 0.92,
        metalness: 0,
        flatShading: true,
      }),
    );
    canopyMesh = new THREE.InstancedMesh(canopyGeometry, canopyMaterial, trees.length);
    canopyMesh.name = 'scatter-canopy';
    canopyMesh.castShadow = true;
    canopyMesh.receiveShadow = true;
    canopyMesh.frustumCulled = false;
    canopyMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    scope.add(canopyMesh);

    const trunkGeometry = scope.add(createTrunkGeometry());
    const trunkMaterial = scope.add(
      new THREE.MeshStandardMaterial({
        name: 'scatter-trunk',
        color: 0xffffff,
        roughness: 0.96,
        metalness: 0,
        flatShading: true,
      }),
    );
    const trunks = new THREE.InstancedMesh(trunkGeometry, trunkMaterial, trees.length);
    trunkMesh = trunks;
    trunks.name = 'scatter-trunk';
    trunks.castShadow = true;
    trunks.receiveShadow = true;
    trunks.frustumCulled = false;
    scope.add(trunks);
    group.add(canopyMesh, trunks);

    const color = new THREE.Color();
    trees.forEach((tree, index) => {
      const trunkScale = tree.scaleX * 0.55 + tree.scaleZ * 0.45;
      dummy.position.set(tree.x, tree.groundY - 0.08, tree.z);
      dummy.rotation.set(0, tree.rotY, 0);
      dummy.scale.set(trunkScale, Math.max(tree.scaleX, tree.scaleZ), trunkScale);
      dummy.updateMatrix();
      trunks.setMatrixAt(index, dummy.matrix);
      trunks.setColorAt(index, color.set(stablePick(TRUNK_COLORS, index + 3, seed + 17)));
      canopyMesh?.setColorAt(index, color.set(stablePick(TREE_COLORS, index, seed)));
    });
    trunks.instanceMatrix.needsUpdate = true;
    if (trunks.instanceColor) {
      trunks.instanceColor.needsUpdate = true;
    }
    if (canopyMesh?.instanceColor) {
      canopyMesh.instanceColor.needsUpdate = true;
    }

    const setCanopyMatrices = (time: number): void => {
      if (!canopyMesh) {
        return;
      }
      // Solo le chiome attive (il tier può ridurre `count` a runtime).
      const active = Math.min(canopyMesh.count, trees.length);
      for (let index = 0; index < active; index += 1) {
        const tree = trees[index];
        if (!tree) {
          continue;
        }
        const swayX = Math.sin(time * 1.15 + tree.phase) * 0.034;
        const swayZ = Math.cos(time * 0.93 + tree.phase * 1.37) * 0.028;
        dummy.position.set(tree.x, tree.y, tree.z);
        dummy.rotation.set(swayX, tree.rotY, swayZ);
        dummy.scale.set(tree.scaleX, tree.scaleY, tree.scaleZ);
        dummy.updateMatrix();
        canopyMesh.setMatrixAt(index, dummy.matrix);
      }
      canopyMesh.instanceMatrix.needsUpdate = true;
    };
    setCanopyMatrices(0);

    let windTime = 0;
    applyWind = (time: number): void => {
      const safe = Number.isFinite(time) ? time : 0;
      if (safe === windTime) {
        return;
      }
      windTime = safe;
      setCanopyMatrices(safe);
    };
    resetWind = (): void => {
      applyWind(0);
    };
  }

  if (rocks.length > 0) {
    const rockGeometry = scope.add(new THREE.DodecahedronGeometry(1, 0));
    const rockMaterial = scope.add(
      new THREE.MeshStandardMaterial({
        name: 'scatter-rocks',
        color: 0xffffff,
        roughness: 0.94,
        metalness: 0,
        flatShading: true,
      }),
    );
    const rocksMesh = new THREE.InstancedMesh(rockGeometry, rockMaterial, rocks.length);
    rockMesh = rocksMesh;
    rocksMesh.name = 'scatter-rocks';
    rocksMesh.castShadow = true;
    rocksMesh.receiveShadow = true;
    rocksMesh.frustumCulled = false;
    scope.add(rocksMesh);
    group.add(rocksMesh);

    const random = createSeedRandom(seed * 23 + 419);
    const color = new THREE.Color();
    rocks.forEach((rock, index) => {
      const sx = 0.45 + random() * 0.85;
      const sy = 0.32 + random() * 0.5;
      const sz = 0.45 + random() * 0.8;
      const groundY = terrain.heightAt(rock.x, rock.z);
      dummy.position.set(rock.x, groundY + sy * 0.32, rock.z);
      dummy.rotation.set((random() - 0.5) * 0.5, random() * Math.PI * 2, (random() - 0.5) * 0.5);
      dummy.scale.set(sx, sy, sz);
      dummy.updateMatrix();
      rocksMesh.setMatrixAt(index, dummy.matrix);
      rocksMesh.setColorAt(index, color.set(pick(ROCK_COLORS, random)));
    });
    rocksMesh.instanceMatrix.needsUpdate = true;
    if (rocksMesh.instanceColor) {
      rocksMesh.instanceColor.needsUpdate = true;
    }
  }

  if (grass.length > 0) {
    const grassGeometry = scope.add(createGrassGeometry());
    const grassMaterial = scope.add(
      new THREE.MeshStandardMaterial({
        name: 'scatter-grass',
        color: 0xffffff,
        vertexColors: true,
        roughness: 0.96,
        metalness: 0,
        side: THREE.DoubleSide,
        flatShading: true,
      }),
    );
    const grassInstances = new THREE.InstancedMesh(grassGeometry, grassMaterial, grass.length);
    grassMesh = grassInstances;
    grassInstances.name = 'scatter-grass';
    grassInstances.castShadow = false;
    grassInstances.receiveShadow = false;
    grassInstances.frustumCulled = false;
    scope.add(grassInstances);
    group.add(grassInstances);

    const random = createSeedRandom(seed * 29 + 523);
    const color = new THREE.Color();
    grass.forEach((tuft, index) => {
      const scale = 0.72 + random() * 0.62;
      const groundY = terrain.heightAt(tuft.x, tuft.z);
      dummy.position.set(tuft.x, groundY - 0.015, tuft.z);
      dummy.rotation.set(0, random() * Math.PI * 2, 0);
      dummy.scale.set(scale * (0.85 + random() * 0.3), scale, scale * (0.85 + random() * 0.3));
      dummy.updateMatrix();
      grassInstances.setMatrixAt(index, dummy.matrix);
      grassInstances.setColorAt(index, color.set(pick(GRASS_COLORS, random)));
    });
    grassInstances.instanceMatrix.needsUpdate = true;
    if (grassInstances.instanceColor) {
      grassInstances.instanceColor.needsUpdate = true;
    }
  }

  const setTier = (tier: QualityTier): void => {
    const tierBudget = SCATTER_BUDGETS[tier];
    if (canopyMesh) {
      canopyMesh.count = Math.min(tierBudget.trees, trees.length);
    }
    if (trunkMesh) {
      trunkMesh.count = Math.min(tierBudget.trees, trees.length);
    }
    if (rockMesh) {
      rockMesh.count = Math.min(tierBudget.rocks, rocks.length);
    }
    if (grassMesh) {
      grassMesh.count = Math.min(tierBudget.grass, grass.length);
    }
  };

  return {
    group,
    counts: {
      trees: trees.length,
      rocks: rocks.length,
      grass: grass.length,
    },
    setWind: applyWind,
    resetWind,
    setTier,
  };
}
