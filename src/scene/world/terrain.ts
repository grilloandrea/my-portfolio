import * as THREE from 'three';
import type { SceneMaterials } from '../materials.ts';
import type { QualityProfile } from '../quality.ts';
import type { ResourceScope } from '../resources.ts';
import type { JourneyRoute, RouteSample } from '../route.ts';
import { ROAD_BED_DROP, ROAD_CORRIDOR_HALF_WIDTH } from './road.ts';

const TERRAIN_MARGIN = 30;
const TERRAIN_BLEND_START = ROAD_CORRIDOR_HALF_WIDTH + 0.6;
const TERRAIN_BLEND_RADIUS = 10;
const TERRAIN_MIN_SEGMENTS = 8;

const COLOR_MEADOW = new THREE.Color(0xa9bc90);
const COLOR_SAGE = new THREE.Color(0x7d997a);
const COLOR_DEEP = new THREE.Color(0x63826c);
const COLOR_STRAW = new THREE.Color(0xd8c08a);
const COLOR_SAND = new THREE.Color(0xd2bb95);

interface NearestRoad {
  readonly distance: number;
  readonly y: number;
}

interface TerrainSample {
  readonly height: number;
  readonly roadDistance: number;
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
function valueNoise(x: number, z: number, seed: number): number {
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

/** Punto più vicino del nastro stradale (in pianta) con quota interpolata. */
function nearestRoadSample(samples: readonly RouteSample[], x: number, z: number): NearestRoad {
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

/**
 * Quota del terreno: piano di posa sotto la strada vicino al nastro,
 * poi rilievo collinare deterministico che sfuma con la distanza.
 */
function sampleTerrain(
  x: number,
  z: number,
  samples: readonly RouteSample[],
  seed: number,
): TerrainSample {
  const nearest = nearestRoadSample(samples, x, z);
  const flat = nearest.y - ROAD_BED_DROP;
  const blend = smoothstep(
    TERRAIN_BLEND_START,
    TERRAIN_BLEND_START + TERRAIN_BLEND_RADIUS,
    nearest.distance,
  );

  if (blend <= 0) {
    return { height: flat, roadDistance: nearest.distance };
  }

  const broad = valueNoise(x * 0.042, z * 0.042, seed);
  const detail = valueNoise(x * 0.13 + 17.3, z * 0.13 - 9.1, seed + 97);
  const relief = Math.max(-0.75, broad * 2.45 + detail * 0.5 + 0.3);
  return { height: flat + blend * relief, roadDistance: nearest.distance };
}

function terrainColor(
  x: number,
  z: number,
  roadDistance: number,
  seed: number,
  target: THREE.Color,
): THREE.Color {
  const n = valueNoise(x * 0.055 + 31.7, z * 0.055 - 13.4, seed + 7) * 0.5 + 0.5;
  const m = valueNoise(x * 0.021 - 5.2, z * 0.021 + 9.6, seed + 23) * 0.5 + 0.5;
  const deep = valueNoise(x * 0.09 - 21.4, z * 0.09 + 41.8, seed + 53) * 0.5 + 0.5;

  target.copy(COLOR_MEADOW).lerp(COLOR_SAGE, THREE.MathUtils.clamp(n, 0, 1));
  target.lerp(COLOR_DEEP, smoothstep(0.62, 0.9, deep) * 0.38);
  target.lerp(COLOR_STRAW, smoothstep(0.55, 0.92, m) * 0.7);

  const edge = 1 - smoothstep(TERRAIN_BLEND_START, TERRAIN_BLEND_START + 6.5, roadDistance);
  target.lerp(COLOR_SAND, edge * 0.85);
  return target;
}

/** Prima superficie di terreno low-poly: griglia XZ con colori per vertice e facce piatte. */
export function createTerrain(
  route: JourneyRoute,
  materials: SceneMaterials,
  quality: QualityProfile,
  scope: ResourceScope,
): THREE.Mesh {
  const { bounds, seed } = route;
  const minX = bounds.minX - TERRAIN_MARGIN;
  const maxX = bounds.maxX + TERRAIN_MARGIN;
  const minZ = bounds.minZ - TERRAIN_MARGIN;
  const maxZ = bounds.maxZ + TERRAIN_MARGIN;
  const width = maxX - minX;
  const depth = maxZ - minZ;

  const cellsX = THREE.MathUtils.clamp(
    Math.ceil(width / quality.terrainCellSize),
    TERRAIN_MIN_SEGMENTS,
    quality.terrainMaxSegments,
  );
  const cellsZ = THREE.MathUtils.clamp(
    Math.ceil(depth / quality.terrainCellSize),
    TERRAIN_MIN_SEGMENTS,
    quality.terrainMaxSegments,
  );
  const columns = cellsX + 1;
  const rows = cellsZ + 1;
  const vertexCount = columns * rows;
  const positions = new Float32Array(vertexCount * 3);
  const colors = new Float32Array(vertexCount * 3);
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
      const sample = sampleTerrain(x, z, route.samples, seed);
      positions[vertex * 3] = x;
      positions[vertex * 3 + 1] = sample.height;
      positions[vertex * 3 + 2] = z;
      terrainColor(x, z, sample.roadDistance, seed, color);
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
  return mesh;
}
