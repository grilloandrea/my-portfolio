import * as THREE from 'three';
import type { SceneMaterials } from '../materials.ts';
import type { ResourceScope } from '../resources.ts';
import type { JourneyRoute, RouteSample } from '../route.ts';

/** Geometria trasversale della strada, in unità mondo. */
export const ROAD = {
  width: 4.8,
  shoulderWidth: 1.15,
  surfaceLift: 0.065,
  shoulderInnerLift: 0.05,
  shoulderOuterLift: 0,
  markingLift: 0.082,
  markingWidth: 0.14,
  dashLength: 1.45,
  dashGap: 1.95,
  endInset: 1.4,
} as const;

export const ROAD_HALF_WIDTH = ROAD.width / 2;
export const ROAD_CORRIDOR_HALF_WIDTH = ROAD_HALF_WIDTH + ROAD.shoulderWidth;
/** Dislivello del piano di posa del terreno rispetto alla quota della curva. */
export const ROAD_BED_DROP = 0.04;

const RIBBON_UV_SCALE = 0.22;

interface RibbonStrip {
  readonly from: number;
  readonly to: number;
  readonly fromLift: number;
  readonly toLift: number;
}

interface RibbonBuffers {
  readonly positions: number[];
  readonly uvs: number[];
  readonly indices: number[];
}

/** Aggiunge una striscia continua lungo i campioni; `from` è il lato sinistro, `to` il destro. */
function appendRibbon(
  buffers: RibbonBuffers,
  samples: readonly RouteSample[],
  strip: RibbonStrip,
): void {
  const baseVertex = buffers.positions.length / 3;

  for (const sample of samples) {
    const { position, right, distance } = sample;
    const fromX = position.x + right.x * strip.from;
    const fromZ = position.z + right.z * strip.from;
    const toX = position.x + right.x * strip.to;
    const toZ = position.z + right.z * strip.to;

    buffers.positions.push(
      fromX,
      position.y + strip.fromLift,
      fromZ,
      toX,
      position.y + strip.toLift,
      toZ,
    );
    buffers.uvs.push(0, distance * RIBBON_UV_SCALE, 1, distance * RIBBON_UV_SCALE);
  }

  for (let index = 0; index < samples.length - 1; index += 1) {
    const left = baseVertex + index * 2;
    const right = left + 1;
    const nextLeft = left + 2;
    const nextRight = left + 3;
    // Winding antiorario visto dall'alto: normali verso +Y.
    buffers.indices.push(left, right, nextRight, left, nextRight, nextLeft);
  }
}

function buildRibbonGeometry(
  samples: readonly RouteSample[],
  strips: readonly RibbonStrip[],
): THREE.BufferGeometry {
  const buffers: RibbonBuffers = { positions: [], uvs: [], indices: [] };
  for (const strip of strips) {
    appendRibbon(buffers, samples, strip);
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(buffers.positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(buffers.uvs, 2));
  geometry.setIndex(buffers.indices);
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  return geometry;
}

function buildMarkingGeometry(route: JourneyRoute): THREE.BufferGeometry | null {
  const positions: number[] = [];
  const indices: number[] = [];
  const halfWidth = ROAD.markingWidth / 2;
  const start = -route.extension.entry + ROAD.endInset;
  const end = route.length + route.extension.exit - ROAD.endInset;
  const step = ROAD.dashLength + ROAD.dashGap;

  const pushVertex = (sample: RouteSample, lateral: number): void => {
    positions.push(
      sample.position.x + sample.right.x * lateral,
      sample.position.y + ROAD.markingLift,
      sample.position.z + sample.right.z * lateral,
    );
  };

  for (let cursor = start; cursor + ROAD.dashLength <= end; cursor += step) {
    const from = route.sampleAtDistance(cursor);
    const to = route.sampleAtDistance(cursor + ROAD.dashLength);
    const base = positions.length / 3;
    pushVertex(from, -halfWidth);
    pushVertex(from, halfWidth);
    pushVertex(to, halfWidth);
    pushVertex(to, -halfWidth);
    indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }

  if (positions.length === 0) {
    return null;
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  return geometry;
}

/**
 * Strada a nastro composta da superficie, due spalle in terra battuta e
 * segnaletica centrale tratteggiata. Ogni mesh condivide i materiali della scena.
 */
export function createRoad(
  route: JourneyRoute,
  materials: SceneMaterials,
  scope: ResourceScope,
): THREE.Group {
  const group = new THREE.Group();
  group.name = 'road';

  const surfaceGeometry = scope.add(
    buildRibbonGeometry(route.samples, [
      {
        from: -ROAD_HALF_WIDTH,
        to: ROAD_HALF_WIDTH,
        fromLift: ROAD.surfaceLift,
        toLift: ROAD.surfaceLift,
      },
    ]),
  );
  const surface = new THREE.Mesh(surfaceGeometry, materials.road);
  surface.name = 'road-surface';
  surface.receiveShadow = true;
  group.add(surface);

  const shoulderGeometry = scope.add(
    buildRibbonGeometry(route.samples, [
      {
        from: -ROAD_CORRIDOR_HALF_WIDTH,
        to: -ROAD_HALF_WIDTH,
        fromLift: ROAD.shoulderOuterLift,
        toLift: ROAD.shoulderInnerLift,
      },
      {
        from: ROAD_HALF_WIDTH,
        to: ROAD_CORRIDOR_HALF_WIDTH,
        fromLift: ROAD.shoulderInnerLift,
        toLift: ROAD.shoulderOuterLift,
      },
    ]),
  );
  const shoulders = new THREE.Mesh(shoulderGeometry, materials.shoulder);
  shoulders.name = 'road-shoulders';
  shoulders.receiveShadow = true;
  group.add(shoulders);

  const markingGeometry = buildMarkingGeometry(route);
  if (markingGeometry) {
    scope.add(markingGeometry);
    const marking = new THREE.Mesh(markingGeometry, materials.marking);
    marking.name = 'road-marking';
    marking.receiveShadow = true;
    group.add(marking);
  }

  return group;
}
