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
  /** Piega intermedia della spalla: il bordo esterno rientra sotto il piano di posa del terreno. */
  shoulderMidOffset: 0.58,
  shoulderMidLift: 0.016,
  shoulderOuterLift: -0.072,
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

/** Tinte della carreggiata: centro consumato più chiaro, bordi leggermente più caldi. */
const ROAD_CENTER = 0xf3e7d2;
const ROAD_EDGE = 0xe8d8be;
/** Spalle in terra battuta: più chiare verso l'asfalto, più scure e infossate all'esterno. */
const SHOULDER_INNER = 0xc3ad8b;
const SHOULDER_MID = 0xb7a17f;
const SHOULDER_OUTER = 0xa68f6f;

interface Rgb {
  readonly r: number;
  readonly g: number;
  readonly b: number;
}

interface RibbonStrip {
  readonly from: number;
  readonly to: number;
  readonly fromLift: number;
  readonly toLift: number;
  readonly fromColor: number;
  readonly toColor: number;
  /** Ampiezza della variazione chiaro/scuro deterministica lungo il nastro. */
  readonly variation: number;
  /** Lato del nastro (per disallineare la variazione tra sinistra e destra). */
  readonly side: number;
}

interface RibbonBuffers {
  readonly positions: number[];
  readonly colors: number[];
  readonly uvs: number[];
  readonly indices: number[];
}

function hexToRgb(hex: number): Rgb {
  return {
    r: ((hex >> 16) & 0xff) / 255,
    g: ((hex >> 8) & 0xff) / 255,
    b: (hex & 0xff) / 255,
  };
}

/** Hash deterministica in [-1, 1] per la variazione cromatica dei vertici. */
function hashSigned(value: number): number {
  const s = Math.sin(value * 12.9898 + 4.1414) * 43758.5453;
  return (s - Math.floor(s)) * 2 - 1;
}

function pushColor(buffer: number[], rgb: Rgb, shade: number): void {
  buffer.push(
    THREE.MathUtils.clamp(rgb.r * shade, 0, 1),
    THREE.MathUtils.clamp(rgb.g * shade, 0, 1),
    THREE.MathUtils.clamp(rgb.b * shade, 0, 1),
  );
}

/** Aggiunge una striscia continua lungo i campioni; `from` è il lato sinistro, `to` il destro. */
function appendRibbon(
  buffers: RibbonBuffers,
  samples: readonly RouteSample[],
  strip: RibbonStrip,
): void {
  const baseVertex = buffers.positions.length / 3;
  const fromRgb = hexToRgb(strip.fromColor);
  const toRgb = hexToRgb(strip.toColor);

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

    const fromShade =
      1 + strip.variation * hashSigned(distance * 0.37 + strip.from * 1.3 + strip.side * 5.7);
    const toShade =
      1 + strip.variation * hashSigned(distance * 0.37 + strip.to * 1.3 + strip.side * 5.7);
    pushColor(buffers.colors, fromRgb, fromShade);
    pushColor(buffers.colors, toRgb, toShade);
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
  const buffers: RibbonBuffers = { positions: [], colors: [], uvs: [], indices: [] };
  for (const strip of strips) {
    appendRibbon(buffers, samples, strip);
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(buffers.positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(buffers.colors, 3));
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
 * Strada a nastro composta da superficie, due spalle in terra battuta con bordo
 * piegato sotto il terreno e segnaletica centrale tratteggiata. I colori per
 * vertice danno una variazione tattile senza texture; i materiali sono condivisi.
 */
export function createRoad(
  route: JourneyRoute,
  materials: SceneMaterials,
  scope: ResourceScope,
): THREE.Group {
  const group = new THREE.Group();
  group.name = 'road';

  const shoulderMid = ROAD_HALF_WIDTH + ROAD.shoulderMidOffset;

  const surfaceGeometry = scope.add(
    buildRibbonGeometry(route.samples, [
      {
        from: -ROAD_HALF_WIDTH,
        to: 0,
        fromLift: ROAD.surfaceLift,
        toLift: ROAD.surfaceLift,
        fromColor: ROAD_EDGE,
        toColor: ROAD_CENTER,
        variation: 0.035,
        side: -1,
      },
      {
        from: 0,
        to: ROAD_HALF_WIDTH,
        fromLift: ROAD.surfaceLift,
        toLift: ROAD.surfaceLift,
        fromColor: ROAD_CENTER,
        toColor: ROAD_EDGE,
        variation: 0.035,
        side: 1,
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
        to: -shoulderMid,
        fromLift: ROAD.shoulderOuterLift,
        toLift: ROAD.shoulderMidLift,
        fromColor: SHOULDER_OUTER,
        toColor: SHOULDER_MID,
        variation: 0.07,
        side: -1,
      },
      {
        from: -shoulderMid,
        to: -ROAD_HALF_WIDTH,
        fromLift: ROAD.shoulderMidLift,
        toLift: ROAD.shoulderInnerLift,
        fromColor: SHOULDER_MID,
        toColor: SHOULDER_INNER,
        variation: 0.07,
        side: -1,
      },
      {
        from: ROAD_HALF_WIDTH,
        to: shoulderMid,
        fromLift: ROAD.shoulderInnerLift,
        toLift: ROAD.shoulderMidLift,
        fromColor: SHOULDER_INNER,
        toColor: SHOULDER_MID,
        variation: 0.07,
        side: 1,
      },
      {
        from: shoulderMid,
        to: ROAD_CORRIDOR_HALF_WIDTH,
        fromLift: ROAD.shoulderMidLift,
        toLift: ROAD.shoulderOuterLift,
        fromColor: SHOULDER_MID,
        toColor: SHOULDER_OUTER,
        variation: 0.07,
        side: 1,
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
