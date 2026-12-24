import * as THREE from 'three';
import type { SceneMaterials } from '../materials.ts';
import type { QualityProfile } from '../quality.ts';
import type { ResourceScope } from '../resources.ts';
import type { JourneyRoute, RouteSample } from '../route.ts';
import { ROAD_BED_DROP, ROAD_CORRIDOR_HALF_WIDTH } from './road.ts';

export const TERRAIN = {
  /** Margine del piano oltre i bounds del percorso. */
  margin: 30,
  /** Inizio del raccordo dal piano di posa della strada al rilievo. */
  blendStart: ROAD_CORRIDOR_HALF_WIDTH + 0.6,
  blendRadius: 10,
  minSegments: 8,
} as const;

const COLOR_MEADOW = new THREE.Color(0xa9bc90);
const COLOR_SAGE = new THREE.Color(0x7d997a);
const COLOR_DEEP = new THREE.Color(0x63826c);
const COLOR_STRAW = new THREE.Color(0xd8c08a);
const COLOR_SAND = new THREE.Color(0xd2bb95);

/** Piazzola livellata accanto a una tappa: il terreno tiene `y` dentro `radius`, poi raccorda. */
export interface TerrainPad {
  readonly id: string;
  readonly x: number;
  readonly z: number;
  /** Quota del piano di posa della piazzola (stessa convenzione del piano stradale). */
  readonly y: number;
  /** Raggio completamente piatto. */
  readonly radius: number;
  /** Larghezza del raccordo verso il rilievo circostante. */
  readonly feather: number;
}

export interface TerrainExtent {
  readonly minX: number;
  readonly maxX: number;
  readonly minZ: number;
  readonly maxZ: number;
  readonly width: number;
  readonly depth: number;
}

export interface TerrainSurface {
  readonly mesh: THREE.Mesh;
  readonly pads: readonly TerrainPad[];
  readonly extent: TerrainExtent;
  /** Quota della mesh renderizzata (interpolazione triangolare della griglia) in un punto XZ. */
  heightAt(x: number, z: number): number;
  /** Distanza orizzontale dal nastro stradale (polilinea dei campioni). */
  roadDistanceAt(x: number, z: number): number;
}

/** Punto più vicino del nastro stradale (in pianta) con quota interpolata. */
export interface NearestRoad {
  readonly distance: number;
  readonly y: number;
}

interface TerrainSample {
  readonly height: number;
  readonly roadDistance: number;
}

interface Grid {
  readonly minX: number;
  readonly minZ: number;
  readonly width: number;
  readonly depth: number;
  readonly cellsX: number;
  readonly cellsZ: number;
  readonly columns: number;
  readonly heights: Float32Array;
}

function smoothstep(edge0: number, edge1: number, value: number): number {
  if (edge1 <= edge0) {
    return value < edge0 ? 0 : 1;
  }
  const t = THREE.MathUtils.clamp((value - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/** Hash intero deterministico (Math.imul) → valore in [0, 1]. */
function hash2(ix: number, iz: number, seed: number): number {
  let h = Math.imul(ix, 374761393) + Math.imul(iz, 668265263) + Math.imul(seed + 1, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967295;
}

/** Value noise bilineare liscio in [-1, 1]. */
export function valueNoise(x: number, z: number, seed: number): number {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const sx = fx * fx * (3 - 2 * fx);
  const sz = fz * fz * (3 - 2 * fz);
  const a = hash2(ix, iz, seed);
  const b = hash2(ix + 1, iz, seed);
  const c = hash2(ix, iz + 1, seed);
  const d = hash2(ix + 1, iz + 1, seed);
  const top = a + (b - a) * sx;
  const bottom = c + (d - c) * sx;
  return (top + (bottom - top) * sz) * 2 - 1;
}

/** Punto più vicino della polilinea stradale (in pianta) con quota interpolata. */
export function nearestRoadPoint(
  samples: readonly RouteSample[],
  x: number,
  z: number,
): NearestRoad {
  let bestDistanceSq = Number.POSITIVE_INFINITY;
  let bestY = 0;

  for (let index = 0; index < samples.length - 1; index += 1) {
    const before = samples[index];
    const after = samples[index + 1];
    if (!before || !after) {
      continue;
    }
    const ax = before.position.x;
    const az = before.position.z;
    const dx = after.position.x - ax;
    const dz = after.position.z - az;
    const lengthSq = dx * dx + dz * dz;
    let t = lengthSq > 1e-12 ? ((x - ax) * dx + (z - az) * dz) / lengthSq : 0;
    t = THREE.MathUtils.clamp(t, 0, 1);
    const px = ax + dx * t;
    const pz = az + dz * t;
    const offsetX = x - px;
    const offsetZ = z - pz;
    const distanceSq = offsetX * offsetX + offsetZ * offsetZ;
    if (distanceSq < bestDistanceSq) {
      bestDistanceSq = distanceSq;
      bestY = before.position.y + (after.position.y - before.position.y) * t;
    }
  }

  return { distance: Math.sqrt(bestDistanceSq), y: bestY };
}

/** Distanza orizzontale di un punto XZ dal percorso. */
export function distanceToRoute(route: JourneyRoute, x: number, z: number): number {
  return nearestRoadPoint(route.samples, x, z).distance;
}

/**
 * Quota analitica del terreno: piano di posa sotto la strada vicino al nastro,
 * rilievo collinare deterministico che sfuma con la distanza e piazzole livellate.
 */
function sampleTerrain(
  x: number,
  z: number,
  samples: readonly RouteSample[],
  seed: number,
  pads: readonly TerrainPad[],
): TerrainSample {
  const nearest = nearestRoadPoint(samples, x, z);
  const flat = nearest.y - ROAD_BED_DROP;
  const blend = smoothstep(
    TERRAIN.blendStart,
    TERRAIN.blendStart + TERRAIN.blendRadius,
    nearest.distance,
  );

  let height = flat;
  if (blend > 0) {
    const broad = valueNoise(x * 0.042, z * 0.042, seed);
    const ridge = valueNoise(x * 0.021 - 31.4, z * 0.021 + 12.7, seed + 211);
    const detail = valueNoise(x * 0.13 + 17.3, z * 0.13 - 9.1, seed + 97);
    const relief = Math.max(-0.9, broad * 2.3 + ridge * 1.35 + detail * 0.55 + 0.28);
    height = flat + blend * relief;
  }

  // Il piano di posa della strada vince sempre vicino all'asfalto; le piazzole
  // livellano il terreno oltre la spalla e si raccordano al rilievo.
  const padRoadGate = smoothstep(
    ROAD_CORRIDOR_HALF_WIDTH + 0.1,
    ROAD_CORRIDOR_HALF_WIDTH + 1.1,
    nearest.distance,
  );
  if (padRoadGate > 0) {
    for (const pad of pads) {
      const reach = pad.radius + pad.feather;
      const distance = Math.hypot(x - pad.x, z - pad.z);
      if (distance < reach) {
        const hold = (1 - smoothstep(pad.radius, reach, distance)) * padRoadGate;
        height += (pad.y - height) * hold;
      }
    }
  }

  return { height, roadDistance: nearest.distance };
}

/** Quota analitica del terreno (senza mesh), utile per test e verifiche. */
export function sampleTerrainHeight(
  route: JourneyRoute,
  x: number,
  z: number,
  pads: readonly TerrainPad[] = [],
): number {
  return sampleTerrain(x, z, route.samples, route.seed, pads).height;
}

function terrainColor(
  x: number,
  z: number,
  roadDistance: number,
  seed: number,
  pads: readonly TerrainPad[],
  target: THREE.Color,
): THREE.Color {
  const n = valueNoise(x * 0.055 + 31.7, z * 0.055 - 13.4, seed + 7) * 0.5 + 0.5;
  const m = valueNoise(x * 0.021 - 5.2, z * 0.021 + 9.6, seed + 23) * 0.5 + 0.5;
  const deep = valueNoise(x * 0.09 - 21.4, z * 0.09 + 41.8, seed + 53) * 0.5 + 0.5;

  target.copy(COLOR_MEADOW).lerp(COLOR_SAGE, THREE.MathUtils.clamp(n, 0, 1));
  target.lerp(COLOR_DEEP, smoothstep(0.62, 0.9, deep) * 0.38);
  target.lerp(COLOR_STRAW, smoothstep(0.55, 0.92, m) * 0.7);

  const edge = 1 - smoothstep(TERRAIN.blendStart, TERRAIN.blendStart + 6.5, roadDistance);
  target.lerp(COLOR_SAND, edge * 0.85);

  for (const pad of pads) {
    const distance = Math.hypot(x - pad.x, z - pad.z);
    const worn = 1 - smoothstep(pad.radius * 0.9, pad.radius + pad.feather * 0.7, distance);
    if (worn > 0) {
      target.lerp(COLOR_SAND, worn * 0.6);
    }
  }
  return target;
}

/** Interpolazione triangolare coerente con il winding della griglia (NW-SW-SE / NW-SE-NE). */
function sampleGridHeight(grid: Grid, x: number, z: number): number {
  const { minX, minZ, width, depth, cellsX, cellsZ, columns, heights } = grid;
  const safeX = Number.isFinite(x) ? x : minX;
  const safeZ = Number.isFinite(z) ? z : minZ;
  const clampedX = THREE.MathUtils.clamp(safeX, minX, minX + width);
  const clampedZ = THREE.MathUtils.clamp(safeZ, minZ, minZ + depth);
  const gx = ((clampedX - minX) / width) * cellsX;
  const gz = ((clampedZ - minZ) / depth) * cellsZ;
  const column = Math.min(cellsX - 1, Math.max(0, Math.floor(gx)));
  const row = Math.min(cellsZ - 1, Math.max(0, Math.floor(gz)));
  const u = THREE.MathUtils.clamp(gx - column, 0, 1);
  const v = THREE.MathUtils.clamp(gz - row, 0, 1);

  const northWest = heights[row * columns + column] ?? 0;
  const northEast = heights[row * columns + column + 1] ?? northWest;
  const southWest = heights[(row + 1) * columns + column] ?? northWest;
  const southEast = heights[(row + 1) * columns + column + 1] ?? southWest;

  if (u >= v) {
    return northWest + (northEast - northWest) * u + (southEast - northEast) * v;
  }
  return northWest + (southEast - southWest) * u + (southWest - northWest) * v;
}

/**
 * Terreno low-poly: griglia XZ con colori per vertice, facce piatte, piano di posa
 * vicino alla strada e piazzole livellate. Restituisce anche `heightAt` (quota
 * della mesh) per appoggiare scatter e landmark senza galleggiamenti.
 */
export function createTerrain(
  route: JourneyRoute,
  materials: SceneMaterials,
  quality: QualityProfile,
  scope: ResourceScope,
  pads: readonly TerrainPad[] = [],
): TerrainSurface {
  const { bounds, seed } = route;
  const minX = bounds.minX - TERRAIN.margin;
  const maxX = bounds.maxX + TERRAIN.margin;
  const minZ = bounds.minZ - TERRAIN.margin;
  const maxZ = bounds.maxZ + TERRAIN.margin;
  const width = maxX - minX;
  const depth = maxZ - minZ;

  const cellsX = THREE.MathUtils.clamp(
    Math.ceil(width / quality.terrainCellSize),
    TERRAIN.minSegments,
    quality.terrainMaxSegments,
  );
  const cellsZ = THREE.MathUtils.clamp(
    Math.ceil(depth / quality.terrainCellSize),
    TERRAIN.minSegments,
    quality.terrainMaxSegments,
  );
  const columns = cellsX + 1;
  const rows = cellsZ + 1;
  const vertexCount = columns * rows;
  const positions = new Float32Array(vertexCount * 3);
  const colors = new Float32Array(vertexCount * 3);
  const heights = new Float32Array(vertexCount);
  const indices =
    vertexCount > 65535
      ? new Uint32Array(cellsX * cellsZ * 6)
      : new Uint16Array(cellsX * cellsZ * 6);
  const color = new THREE.Color();

  let vertex = 0;
  for (let row = 0; row < rows; row += 1) {
    const z = minZ + (row / cellsZ) * depth;
    for (let column = 0; column < columns; column += 1) {
      const x = minX + (column / cellsX) * width;
      const sample = sampleTerrain(x, z, route.samples, seed, pads);
      positions[vertex * 3] = x;
      positions[vertex * 3 + 1] = sample.height;
      positions[vertex * 3 + 2] = z;
      heights[vertex] = sample.height;
      terrainColor(x, z, sample.roadDistance, seed, pads, color);
      colors[vertex * 3] = color.r;
      colors[vertex * 3 + 1] = color.g;
      colors[vertex * 3 + 2] = color.b;
      vertex += 1;
    }
  }

  let triangle = 0;
  for (let row = 0; row < cellsZ; row += 1) {
    for (let column = 0; column < cellsX; column += 1) {
      const northWest = row * columns + column;
      const northEast = northWest + 1;
      const southWest = northWest + columns;
      const southEast = southWest + 1;
      // Winding antiorario visto dall'alto (+Y): row cresce verso +Z.
      indices[triangle] = northWest;
      indices[triangle + 1] = southWest;
      indices[triangle + 2] = southEast;
      indices[triangle + 3] = northWest;
      indices[triangle + 4] = southEast;
      indices[triangle + 5] = northEast;
      triangle += 6;
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geometry.setIndex(new THREE.BufferAttribute(indices, 1));
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  scope.add(geometry);

  const mesh = new THREE.Mesh(geometry, materials.terrain);
  mesh.name = 'terrain';
  mesh.receiveShadow = true;

  const grid: Grid = { minX, minZ, width, depth, cellsX, cellsZ, columns, heights };
  const extent: TerrainExtent = { minX, maxX, minZ, maxZ, width, depth };

  return {
    mesh,
    pads,
    extent,
    heightAt: (x: number, z: number): number => sampleGridHeight(grid, x, z),
    roadDistanceAt: (x: number, z: number): number =>
      nearestRoadPoint(route.samples, Number.isFinite(x) ? x : minX, Number.isFinite(z) ? z : minZ)
        .distance,
  };
}
