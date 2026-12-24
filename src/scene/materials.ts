import * as THREE from 'three';
import type { ResourceScope } from './resources.ts';

/** Colori di scena allineati ai token CSS di `src/styles/tokens.css`. */
export const SCENE_COLORS = {
  /** Cielo e nebbia: `--color-sky-soft`. */
  sky: 0xdfe8e1,
  fog: 0xdfe8e1,
  /** Luce solare calda, vicina a `--color-paper-light`. */
  sun: 0xffe2ba,
  /** Emisfero cielo (`--color-sky`) e rimbalzo terra calda. */
  hemisphereSky: 0xd9e7e2,
  hemisphereGround: 0xcbb28c,
  /** Strada chiara con spalle in terra battuta, come la Tavola 01. */
  road: 0xefe1c9,
  shoulder: 0xb9a382,
  marking: 0x927f63,
} as const;

export interface SceneMaterials {
  readonly terrain: THREE.MeshStandardMaterial;
  readonly road: THREE.MeshStandardMaterial;
  readonly shoulder: THREE.MeshStandardMaterial;
  readonly marking: THREE.MeshStandardMaterial;
}

/** Materiali condivisi della scena; le risorse vengono tracciate nello scope. */
export function createMaterials(scope: ResourceScope): SceneMaterials {
  const terrain = scope.add(
    new THREE.MeshStandardMaterial({
      name: 'terrain',
      color: 0xffffff,
      vertexColors: true,
      roughness: 0.96,
      metalness: 0,
      flatShading: true,
    }),
  );

  // Superficie e spalle leggono le tinte per vertice (variazione tattile senza texture).
  const road = scope.add(
    new THREE.MeshStandardMaterial({
      name: 'road',
      color: 0xffffff,
      vertexColors: true,
      roughness: 0.88,
      metalness: 0,
    }),
  );

  const shoulder = scope.add(
    new THREE.MeshStandardMaterial({
      name: 'shoulder',
      color: 0xffffff,
      vertexColors: true,
      roughness: 1,
      metalness: 0,
      flatShading: true,
    }),
  );

  const marking = scope.add(
    new THREE.MeshStandardMaterial({
      name: 'marking',
      color: SCENE_COLORS.marking,
      roughness: 0.82,
      metalness: 0,
    }),
  );

  return { terrain, road, shoulder, marking };
}
