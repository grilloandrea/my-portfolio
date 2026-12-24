import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { ResourceScope } from '../resources.ts';

/** Palette del camper: bicolore verde bosco + crema calda, accenti terracotta. */
export const CAR_COLORS = {
  cream: 0xf3ead7,
  forest: 0x355645,
  forestDark: 0x274437,
  terracotta: 0xc65f3d,
  tire: 0x252b27,
  glass: 0x3a5d5c,
  trim: 0x2b3430,
  stone: 0xcbb79b,
  rim: 0xeadfc8,
  rimShadow: 0x3a3832,
  headlight: 0xfff1d2,
  headlightEmissive: 0xffb457,
  taillight: 0x872017,
  taillightEmissive: 0xff3d1e,
} as const;

/** Ingombri del camper compatto in unità mondo (muso verso −Z, altezza da terra). */
export const CAR_SPEC = {
  length: 4.48,
  bodyWidth: 1.86,
  width: 1.94,
  height: 2.3,
  wheelbase: 2.78,
  frontAxleZ: -1.4,
  rearAxleZ: 1.38,
  trackHalf: 0.8,
  wheelRadius: 0.35,
  tireWidth: 0.276,
} as const;

/** Intensità emissive di base; `animateCar.ts` accende le luci posteriori in frenata. */
export const CAR_LIGHTING = {
  headlight: 1.3,
  tailBase: 0.35,
  tailBrake: 3.1,
} as const;

export interface WheelRig {
  /** Pivot sull'asse verticale: ruota per lo sterzo (solo anteriori). */
  readonly pivot: THREE.Group;
  /** Gruppo interno: ruota attorno all'asse X per l'avanzamento. */
  readonly spinner: THREE.Group;
  readonly front: boolean;
  readonly side: -1 | 1;
}

export interface CarRig {
  /** Radice posizionata a terra sul percorso; orientata da `animateCar`. */
  readonly root: THREE.Group;
  /** Carrozzeria: riceve rollio e beccheggio senza muovere le ruote. */
  readonly body: THREE.Group;
  readonly wheels: readonly [WheelRig, WheelRig, WheelRig, WheelRig];
  /** Materiale condiviso dei fari posteriori (emissive pilotata in frenata). */
  readonly tailMaterial: THREE.MeshStandardMaterial;
  readonly wheelRadius: number;
}

type BucketKey =
  | 'cream'
  | 'forest'
  | 'forestDark'
  | 'terracotta'
  | 'tire'
  | 'glass'
  | 'trim'
  | 'stone'
  | 'rim'
  | 'headlight'
  | 'taillight';

type Vec2 = readonly [number, number];

interface BodyStation {
  readonly z: number;
  readonly halfWidth: number;
  readonly bottom: number;
  readonly top: number;
}

interface UpperStation {
  readonly z: number;
  readonly baseY: number;
  readonly topY: number;
  readonly halfWidth: number;
}

const BUCKET_KEYS: readonly BucketKey[] = [
  'cream',
  'forest',
  'forestDark',
  'terracotta',
  'tire',
  'glass',
  'trim',
  'stone',
  'rim',
  'headlight',
  'taillight',
];

/** Sezioni longitudinali della fascia inferiore (verde bosco), muso → coda. */
const LOWER_STATIONS: readonly BodyStation[] = [
  { z: -2.15, halfWidth: 0.8, bottom: 0.52, top: 0.975 },
  { z: -2.07, halfWidth: 0.88, bottom: 0.44, top: 1.005 },
  { z: -1.88, halfWidth: 0.92, bottom: 0.37, top: 1.015 },
  { z: -1.4, halfWidth: 0.93, bottom: 0.34, top: 1.018 },
  { z: -0.4, halfWidth: 0.93, bottom: 0.33, top: 1.02 },
  { z: 0.6, halfWidth: 0.93, bottom: 0.33, top: 1.02 },
  { z: 1.4, halfWidth: 0.93, bottom: 0.34, top: 1.02 },
  { z: 1.88, halfWidth: 0.92, bottom: 0.385, top: 1.012 },
  { z: 2.08, halfWidth: 0.875, bottom: 0.45, top: 0.995 },
  { z: 2.14, halfWidth: 0.8, bottom: 0.525, top: 0.97 },
];

/**
 * Sezioni della fascia superiore (crema): il tratto fra cowl e header del
 * parabrezza è rettilineo, così il vetro piatto combacia con il guscio.
 */
const UPPER_STATIONS: readonly UpperStation[] = [
  { z: -2.0, baseY: 1.0, topY: 1.1, halfWidth: 0.82 },
  { z: -1.6, baseY: 1.0, topY: 1.925, halfWidth: 0.905 },
  { z: -1.1, baseY: 1.0, topY: 1.975, halfWidth: 0.908 },
  { z: 0.0, baseY: 1.0, topY: 1.985, halfWidth: 0.908 },
  { z: 1.2, baseY: 1.0, topY: 1.985, halfWidth: 0.908 },
  { z: 1.86, baseY: 1.0, topY: 1.965, halfWidth: 0.9 },
  { z: 2.06, baseY: 1.0, topY: 1.89, halfWidth: 0.875 },
  { z: 2.14, baseY: 1.0, topY: 1.72, halfWidth: 0.84 },
];

/** Bordo rialzato crema del pop-top, appoggiato sul tetto. */
const POPTOP_CURB_STATIONS: readonly BodyStation[] = [
  { z: -1.12, halfWidth: 0.52, bottom: 1.93, top: 2.03 },
  { z: -0.98, halfWidth: 0.67, bottom: 1.93, top: 2.06 },
  { z: -0.8, halfWidth: 0.72, bottom: 1.93, top: 2.07 },
  { z: 0.9, halfWidth: 0.72, bottom: 1.93, top: 2.07 },
  { z: 1.08, halfWidth: 0.68, bottom: 1.93, top: 2.06 },
  { z: 1.22, halfWidth: 0.53, bottom: 1.93, top: 2.03 },
];

/** Calotta del pop-top in terracotta, appoggiata sul bordo crema. */
const POPTOP_LID_STATIONS: readonly BodyStation[] = [
  { z: -1.06, halfWidth: 0.5, bottom: 2.04, top: 2.16 },
  { z: -0.9, halfWidth: 0.64, bottom: 2.04, top: 2.24 },
  { z: -0.7, halfWidth: 0.69, bottom: 2.04, top: 2.29 },
  { z: 0.1, halfWidth: 0.7, bottom: 2.04, top: 2.3 },
  { z: 0.8, halfWidth: 0.7, bottom: 2.04, top: 2.3 },
  { z: 1.0, halfWidth: 0.66, bottom: 2.04, top: 2.26 },
  { z: 1.16, halfWidth: 0.51, bottom: 2.04, top: 2.15 },
];

/** Piano del parabrezza: cerniera tra cowl (z −2,00, y 1,10) e header (z −1,60, y 1,925). */
const WINDSHIELD = {
  angle: Math.atan2(0.4, 0.825),
  normalY: 0.4 / Math.hypot(0.4, 0.825),
  normalZ: -0.825 / Math.hypot(0.4, 0.825),
  midY: 1.5305,
  midZ: -1.7913,
} as const;

/** Fascia terracotta di cintura: profilo (z, y) con estremità smussate. */
const BELTLINE_OUTLINE: readonly Vec2[] = [
  [-1.94, 0.99],
  [-1.88, 0.972],
  [1.88, 0.972],
  [1.94, 0.99],
  [1.94, 1.048],
  [1.88, 1.066],
  [-1.88, 1.066],
  [-1.94, 1.048],
];

/**
 * Finestrino della cabina (profilo inclinato lungo il montante A): `outer` è il
 * bordo esterno della cornice, `hole` l'apertura e `glass` il vetro che scorre
 * dietro la cornice, così il bordo resta incassato di 13 mm.
 */
const CAB_WINDOW: { outer: readonly Vec2[]; hole: readonly Vec2[]; glass: readonly Vec2[] } = {
  outer: [
    [-1.85, 1.18],
    [-0.79, 1.18],
    [-0.875, 1.555],
    [-1.615, 1.555],
  ],
  hole: [
    [-1.828, 1.2],
    [-0.812, 1.2],
    [-0.892, 1.535],
    [-1.598, 1.535],
  ],
  glass: [
    [-1.844, 1.186],
    [-0.796, 1.186],
    [-0.879, 1.549],
    [-1.609, 1.549],
  ],
};

/** Finestra abitativa [z0, z1, y0, y1, raggio]: più lunga a sinistra, corta a destra sotto il tendalino. */
const LIVING_WINDOWS = {
  '-1': [-0.325, 1.045, 1.195, 1.585, 0.085],
  '1': [-0.005, 0.985, 1.195, 1.585, 0.085],
} as const;

/** Lunotto posteriore [x0, x1, y0, y1, raggio]. */
const REAR_WINDOW = [-0.545, 0.545, 1.185, 1.625, 0.095] as const;

/** Dimensioni del parabrezza: cornice esterna, apertura e vetro dietro la cornice. */
const WINDSHIELD_GLASS = {
  width: 1.38,
  height: 0.8,
  radius: 0.085,
  border: 0.028,
  tuck: 0.006,
  depth: 0.07,
  bevel: 0.014,
} as const;

/** Bordo visibile della cornice e sormonto del vetro dietro la cornice (unità mondo). */
const FRAME_BORDER = 0.028;
const GLASS_TUCK = 0.006;

/** Pannelli laterali: cornice con foro passante e vetro arretrato di 13 mm. */
const SIDE_PANEL = {
  /** Retro delle cornici, dentro il guscio (il muro crema è a x ≈ 0,908). */
  backOffset: 0.875,
  frameThickness: 0.06,
  glassThickness: 0.047,
} as const;

/** Lunotto: cornice e vetro partono da dentro il guscio (coda a z = 2,14). */
const REAR_PANEL = {
  backZ: 2.08,
  frameThickness: 0.088,
  glassThickness: 0.075,
} as const;

/** Sezione trasversale smussata della fascia inferiore (fondo → tetto → lato opposto). */
function buildLowerRing(station: BodyStation): Vec2[] {
  const { halfWidth: w, bottom, top } = station;
  const height = top - bottom;
  const right: Vec2[] = [
    [w * 0.6, bottom],
    [w * 0.9, bottom + height * 0.1],
    [w * 0.985, bottom + height * 0.28],
    [w, bottom + height * 0.5],
    [w, top - height * 0.18],
    [w * 0.97, top - height * 0.045],
    [w * 0.74, top],
  ];
  const left = right.map(([x, y]): Vec2 => [-x, y]).reverse();
  return [[0, bottom], ...right, [0, top + 0.01], ...left];
}

/** Sezione della fascia superiore: fianchi verticali fino alla spalla, tetto arrotondato. */
function buildUpperRing(station: UpperStation): Vec2[] {
  const { halfWidth: w, baseY, topY } = station;
  const height = Math.max(0.02, topY - baseY);
  const right: Vec2[] = [
    [w * 0.55, baseY],
    [w * 0.96, baseY + height * 0.02],
    [w, baseY + height * 0.09],
    [w, baseY + height * 0.63],
    [w * 0.985, baseY + height * 0.8],
    [w * 0.935, baseY + height * 0.915],
    [w * 0.78, baseY + height * 0.972],
    [w * 0.45, topY],
  ];
  const left = right.map(([x, y]): Vec2 => [-x, y]).reverse();
  return [[0, baseY], ...right, [0, topY + 0.012], ...left];
}

/** Sezione arrotondata di un elemento del pop-top (bordo o calotta). */
function buildCapRing(station: BodyStation): Vec2[] {
  const { halfWidth: w, bottom, top } = station;
  const height = top - bottom;
  const right: Vec2[] = [
    [w * 0.62, bottom],
    [w * 0.92, bottom + height * 0.16],
    [w, bottom + height * 0.42],
    [w * 0.965, top - height * 0.14],
    [w * 0.82, top - height * 0.03],
    [w * 0.52, top],
  ];
  const left = right.map(([x, y]): Vec2 => [-x, y]).reverse();
  return [[0, bottom], ...right, [0, top + 0.016], ...left];
}

/** Loft chiuso lungo Z: anelli con lo stesso numero di punti, ordinati dal basso a destra verso l'alto. */
function createLoftGeometry(
  stations: readonly { readonly z: number }[],
  rings: readonly (readonly Vec2[])[],
  closed = true,
): THREE.BufferGeometry {
  const firstRing = rings[0];
  if (!firstRing || stations.length !== rings.length) {
    throw new Error('Loft non valido: servono almeno un anello e una quota per anello.');
  }

  const pointsPerRing = firstRing.length;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let s = 0; s < rings.length; s += 1) {
    const ring = rings[s];
    const station = stations[s];
    if (!ring || !station) {
      continue;
    }
    for (let j = 0; j < pointsPerRing; j += 1) {
      const point = ring[j] ?? [0, 0];
      positions.push(point[0], point[1], station.z);
      uvs.push(j / pointsPerRing, s / Math.max(1, rings.length - 1));
    }
  }

  for (let s = 0; s < rings.length - 1; s += 1) {
    for (let j = 0; j < pointsPerRing; j += 1) {
      const next = (j + 1) % pointsPerRing;
      const a = s * pointsPerRing + j;
      const b = s * pointsPerRing + next;
      const c = (s + 1) * pointsPerRing + next;
      const d = (s + 1) * pointsPerRing + j;
      indices.push(a, b, c, a, c, d);
    }
  }

  const addCap = (stationIndex: number, front: boolean): void => {
    const ring = rings[stationIndex];
    const station = stations[stationIndex];
    if (!ring || !station) {
      return;
    }
    let centerX = 0;
    let centerY = 0;
    for (const [x, y] of ring) {
      centerX += x;
      centerY += y;
    }
    centerX /= ring.length;
    centerY /= ring.length;
    const centerIndex = positions.length / 3;
    positions.push(centerX, centerY, station.z);
    uvs.push(0.5, 0.5);
    const base = stationIndex * pointsPerRing;
    for (let j = 0; j < pointsPerRing; j += 1) {
      const next = (j + 1) % pointsPerRing;
      if (front) {
        indices.push(centerIndex, base + next, base + j);
      } else {
        indices.push(centerIndex, base + j, base + next);
      }
    }
  };

  if (closed) {
    addCap(0, true);
    addCap(rings.length - 1, false);
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  return geometry;
}

/** Barra smussata (paraurti, cornici, maniglie, tendalino) con spigoli arrotondati. */
function createRoundedBarGeometry(
  width: number,
  height: number,
  depth: number,
  radius: number,
  bevel = 0.014,
): THREE.BufferGeometry {
  const safeBevel = Math.max(0, Math.min(bevel, width * 0.2, height * 0.2, depth * 0.24));
  const innerWidth = Math.max(0.01, width - safeBevel * 2);
  const innerHeight = Math.max(0.01, height - safeBevel * 2);
  const innerDepth = Math.max(0.005, depth - safeBevel * 2);
  const innerRadius = Math.max(
    0,
    Math.min(radius - safeBevel, innerWidth * 0.48, innerHeight * 0.48),
  );

  const x0 = -innerWidth / 2;
  const x1 = innerWidth / 2;
  const y0 = -innerHeight / 2;
  const y1 = innerHeight / 2;
  const shape = new THREE.Shape();
  shape.moveTo(x0 + innerRadius, y0);
  shape.lineTo(x1 - innerRadius, y0);
  shape.quadraticCurveTo(x1, y0, x1, y0 + innerRadius);
  shape.lineTo(x1, y1 - innerRadius);
  shape.quadraticCurveTo(x1, y1, x1 - innerRadius, y1);
  shape.lineTo(x0 + innerRadius, y1);
  shape.quadraticCurveTo(x0, y1, x0, y1 - innerRadius);
  shape.lineTo(x0, y0 + innerRadius);
  shape.quadraticCurveTo(x0, y0, x0 + innerRadius, y0);

  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: innerDepth,
    bevelEnabled: safeBevel > 0.0005,
    bevelThickness: safeBevel,
    bevelSize: safeBevel,
    bevelSegments: 2,
    curveSegments: 3,
    steps: 1,
  });
  geometry.translate(0, 0, -innerDepth / 2);
  geometry.computeBoundingSphere();
  return geometry;
}

/** Contorno rettangolare arrotondato in senso antiorario nel piano (u, v). */
function roundedRectOutline(
  u0: number,
  u1: number,
  v0: number,
  v1: number,
  radius: number,
  segments = 3,
): Vec2[] {
  const r = Math.max(0.001, Math.min(radius, (u1 - u0) / 2 - 0.001, (v1 - v0) / 2 - 0.001));
  const corners: readonly [number, number, number][] = [
    [u1 - r, v0 + r, -Math.PI / 2],
    [u1 - r, v1 - r, 0],
    [u0 + r, v1 - r, Math.PI / 2],
    [u0 + r, v0 + r, Math.PI],
  ];
  const points: Vec2[] = [];
  for (const [cu, cv, start] of corners) {
    for (let step = 0; step <= segments; step += 1) {
      const angle = start + (step / segments) * (Math.PI / 2);
      points.push([cu + Math.cos(angle) * r, cv + Math.sin(angle) * r]);
    }
  }
  return points;
}

/** Traccia un contorno (z, y) in un Shape/Path; sul lato destro x = −z. */
function traceSideOutline(
  target: THREE.Shape | THREE.Path,
  outline: readonly Vec2[],
  side: -1 | 1,
): void {
  const points = side > 0 ? [...outline].reverse() : outline;
  for (let index = 0; index < points.length; index += 1) {
    const point = points[index];
    if (!point) {
      continue;
    }
    const x = side > 0 ? -point[0] : point[0];
    if (index === 0) {
      target.moveTo(x, point[1]);
    } else {
      target.lineTo(x, point[1]);
    }
  }
  target.closePath();
}

function traceXYOutline(target: THREE.Shape | THREE.Path, outline: readonly Vec2[]): void {
  for (let index = 0; index < outline.length; index += 1) {
    const point = outline[index];
    if (!point) {
      continue;
    }
    if (index === 0) {
      target.moveTo(point[0], point[1]);
    } else {
      target.lineTo(point[0], point[1]);
    }
  }
  target.closePath();
}

/**
 * Pannello estruso lungo X (vetri, fascia di cintura): il contorno è in (z, y),
 * l'estrusione esce verso l'esterno del lato indicato.
 */
function createSidePanelGeometry(
  outline: readonly Vec2[],
  thickness: number,
  side: -1 | 1,
  backOffset: number,
): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  traceSideOutline(shape, outline, side);
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: false,
    curveSegments: 1,
    steps: 1,
  });
  geometry.rotateY((Math.PI / 2) * side);
  geometry.translate(side * backOffset, 0, 0);
  geometry.computeBoundingSphere();
  return geometry;
}

/** Cornice laterale con foro passante: il vetro resta dietro il bordo della cornice. */
function createSideFrameGeometry(
  outer: readonly Vec2[],
  hole: readonly Vec2[],
  thickness: number,
  side: -1 | 1,
  backOffset: number,
): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  traceSideOutline(shape, outer, side);
  const opening = new THREE.Path();
  traceSideOutline(opening, hole, side);
  shape.holes.push(opening);
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: false,
    curveSegments: 1,
    steps: 1,
  });
  geometry.rotateY((Math.PI / 2) * side);
  geometry.translate(side * backOffset, 0, 0);
  geometry.computeBoundingSphere();
  return geometry;
}

/** Pannello estruso lungo +Z (lunotto posteriore, contorno in (x, y)). */
function createRearPanelGeometry(
  outline: readonly Vec2[],
  thickness: number,
  backZ: number,
): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  traceXYOutline(shape, outline);
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: false,
    curveSegments: 1,
    steps: 1,
  });
  geometry.translate(0, 0, backZ);
  geometry.computeBoundingSphere();
  return geometry;
}

/** Cornice del lunotto con foro passante. */
function createRearFrameGeometry(
  outer: readonly Vec2[],
  hole: readonly Vec2[],
  thickness: number,
  backZ: number,
): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  traceXYOutline(shape, outer);
  const opening = new THREE.Path();
  traceXYOutline(opening, hole);
  shape.holes.push(opening);
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: false,
    curveSegments: 1,
    steps: 1,
  });
  geometry.translate(0, 0, backZ);
  geometry.computeBoundingSphere();
  return geometry;
}

/** Traccia un rettangolo arrotondato centrato in (0, 0) in uno Shape o Path. */
function traceRoundedRect(
  target: THREE.Shape | THREE.Path,
  width: number,
  height: number,
  radius: number,
): void {
  const x = width / 2;
  const y = height / 2;
  const r = Math.max(0.001, Math.min(radius, x - 0.001, y - 0.001));
  target.moveTo(-x + r, -y);
  target.lineTo(x - r, -y);
  target.absarc(x - r, -y + r, r, -Math.PI / 2, 0, false);
  target.lineTo(x, y - r);
  target.absarc(x - r, y - r, r, 0, Math.PI / 2, false);
  target.lineTo(-x + r, y);
  target.absarc(-x + r, y - r, r, Math.PI / 2, Math.PI, false);
  target.lineTo(-x, -y + r);
  target.absarc(-x + r, -y + r, r, Math.PI, Math.PI * 1.5, false);
  target.closePath();
}

/** Cornice arrotondata smussata (parabrezza) con apertura passante. */
function createRoundedFrameGeometry(
  width: number,
  height: number,
  radius: number,
  border: number,
  depth: number,
  bevel: number,
): THREE.BufferGeometry {
  const safeBevel = Math.max(0, Math.min(bevel, border * 0.6, depth * 0.24));
  const innerDepth = Math.max(0.005, depth - safeBevel * 2);
  const shape = new THREE.Shape();
  traceRoundedRect(shape, width, height, radius);
  const opening = new THREE.Path();
  traceRoundedRect(opening, width - border * 2, height - border * 2, radius - border);
  shape.holes.push(opening);
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: innerDepth,
    bevelEnabled: safeBevel > 0.0005,
    bevelThickness: safeBevel,
    bevelSize: safeBevel,
    bevelSegments: 2,
    curveSegments: 4,
    steps: 1,
  });
  geometry.translate(0, 0, -innerDepth / 2);
  geometry.computeBoundingSphere();
  return geometry;
}

/** Converte in non indicizzato e applica la matrice: tutte le parti statiche sono fondibili. */
function bake(geometry: THREE.BufferGeometry, matrix?: THREE.Matrix4): THREE.BufferGeometry {
  const result = geometry.index ? geometry.toNonIndexed() : geometry;
  if (matrix) {
    result.applyMatrix4(matrix);
  }
  result.computeBoundingSphere();
  return result;
}

/** Matrice sul piano del parabrezza: trasla lungo la normale inclinata del vetro. */
function windshieldMatrix(offset: number): THREE.Matrix4 {
  const matrix = new THREE.Matrix4().makeRotationX(WINDSHIELD.angle);
  matrix.setPosition(
    0,
    WINDSHIELD.midY + WINDSHIELD.normalY * offset,
    WINDSHIELD.midZ + WINDSHIELD.normalZ * offset,
  );
  return matrix;
}

function createTireGeometry(): THREE.BufferGeometry {
  const profile = [
    [0.205, -0.128],
    [0.288, -0.138],
    [0.332, -0.112],
    [0.35, -0.062],
    [0.35, 0.062],
    [0.332, 0.112],
    [0.288, 0.138],
    [0.205, 0.128],
  ].map(([radius, axial]) => new THREE.Vector2(radius, axial));
  const geometry = new THREE.LatheGeometry(profile, 18);
  geometry.rotateZ(Math.PI / 2);
  // Un vertice del battistrada cade esattamente a terra (270°): a riposo la gomma tocca la strada.
  geometry.rotateX(Math.PI / 18);
  geometry.computeBoundingSphere();
  return geometry;
}

/** Cerchio destro/sinistro: canale, anello e 5 razze fusi in un'unica geometria. */
function createRimGeometry(side: -1 | 1): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];

  const barrel = new THREE.CylinderGeometry(0.208, 0.208, 0.236, 16, 1);
  barrel.rotateZ(Math.PI / 2);
  parts.push(bake(barrel));

  const lip = new THREE.TorusGeometry(0.172, 0.022, 6, 16);
  lip.rotateY(Math.PI / 2);
  lip.translate(side * 0.121, 0, 0);
  parts.push(bake(lip));

  for (let index = 0; index < 5; index += 1) {
    const spoke = new THREE.BoxGeometry(0.032, 0.15, 0.068);
    spoke.translate(0, 0.104, 0);
    const matrix = new THREE.Matrix4().makeRotationX((index / 5) * Math.PI * 2);
    matrix.setPosition(side * 0.123, 0, 0);
    parts.push(bake(spoke, matrix));
  }

  const merged = mergeGeometries(parts, false);
  if (!merged) {
    throw new Error('Impossibile comporre il cerchio del camper.');
  }
  merged.computeBoundingSphere();
  return merged;
}

function createCarMaterials(scope: ResourceScope): {
  readonly buckets: Readonly<Record<BucketKey, THREE.Material>>;
  readonly tire: THREE.MeshStandardMaterial;
  readonly rimShadow: THREE.MeshStandardMaterial;
  readonly taillight: THREE.MeshStandardMaterial;
} {
  const standard = (
    name: string,
    color: number,
    roughness: number,
    metalness = 0,
    extra: Partial<THREE.MeshStandardMaterialParameters> = {},
  ): THREE.MeshStandardMaterial =>
    scope.add(
      new THREE.MeshStandardMaterial({
        name: `car-${name}`,
        color,
        roughness,
        metalness,
        ...extra,
      }),
    );

  const tire = standard('tire', CAR_COLORS.tire, 0.96, 0, { flatShading: true });
  const buckets: Record<BucketKey, THREE.Material> = {
    cream: standard('cream', CAR_COLORS.cream, 0.56, 0.03),
    forest: standard('forest', CAR_COLORS.forest, 0.54, 0.05),
    forestDark: standard('forest-dark', CAR_COLORS.forestDark, 0.72, 0.02),
    terracotta: standard('terracotta', CAR_COLORS.terracotta, 0.6, 0.03),
    tire,
    glass: standard('glass', CAR_COLORS.glass, 0.22, 0.06),
    trim: standard('trim', CAR_COLORS.trim, 0.82),
    stone: standard('stone', CAR_COLORS.stone, 0.78),
    rim: standard('rim', CAR_COLORS.rim, 0.5, 0.16),
    headlight: standard('headlight', CAR_COLORS.headlight, 0.3, 0, {
      emissive: CAR_COLORS.headlightEmissive,
      emissiveIntensity: CAR_LIGHTING.headlight,
    }),
    taillight: standard('taillight', CAR_COLORS.taillight, 0.32, 0, {
      emissive: CAR_COLORS.taillightEmissive,
      emissiveIntensity: CAR_LIGHTING.tailBase,
    }),
  };

  return {
    buckets,
    tire,
    rimShadow: standard('rim-shadow', CAR_COLORS.rimShadow, 0.86),
    taillight: buckets.taillight as THREE.MeshStandardMaterial,
  };
}

/**
 * Camper compatto low-poly procedurale senza marchio: van arrotondato bicolore
 * (fascia inferiore verde bosco, superiore crema calda) con fascia di cintura,
 * pop-top e tendalino terracotta, parabrezza e finestrini incassati, ruota di
 * scorta posteriore, paraurti in pietra, cerchi crema a 5 razze, fari tondi
 * caldi e stop emissivi. Le parti statiche sono fuse per materiale (11 draw
 * call); le 4 ruote restano gruppi separati.
 */
export function createCar(scope: ResourceScope): CarRig {
  const materials = createCarMaterials(scope);
  const buckets: Record<BucketKey, THREE.BufferGeometry[]> = {
    cream: [],
    forest: [],
    forestDark: [],
    terracotta: [],
    tire: [],
    glass: [],
    trim: [],
    stone: [],
    rim: [],
    headlight: [],
    taillight: [],
  };
  const add = (key: BucketKey, geometry: THREE.BufferGeometry, matrix?: THREE.Matrix4): void => {
    buckets[key].push(bake(geometry, matrix));
  };

  const tireGeometry = scope.add(createTireGeometry());

  // Guscio: fascia inferiore verde bosco, superiore crema, bordo e calotta del pop-top.
  add(
    'forest',
    createLoftGeometry(
      LOWER_STATIONS,
      LOWER_STATIONS.map((station) => buildLowerRing(station)),
    ),
  );
  add(
    'cream',
    createLoftGeometry(
      UPPER_STATIONS,
      UPPER_STATIONS.map((station) => buildUpperRing(station)),
    ),
  );
  add(
    'cream',
    createLoftGeometry(
      POPTOP_CURB_STATIONS,
      POPTOP_CURB_STATIONS.map((station) => buildCapRing(station)),
    ),
  );
  add(
    'terracotta',
    createLoftGeometry(
      POPTOP_LID_STATIONS,
      POPTOP_LID_STATIONS.map((station) => buildCapRing(station)),
    ),
  );

  // Parabrezza: cornice smussata con foro passante e vetro arretrato lungo il piano inclinato.
  add(
    'trim',
    createRoundedFrameGeometry(
      WINDSHIELD_GLASS.width,
      WINDSHIELD_GLASS.height,
      WINDSHIELD_GLASS.radius,
      WINDSHIELD_GLASS.border,
      WINDSHIELD_GLASS.depth,
      WINDSHIELD_GLASS.bevel,
    ),
    windshieldMatrix(0.018),
  );
  add(
    'glass',
    createRoundedBarGeometry(
      WINDSHIELD_GLASS.width - WINDSHIELD_GLASS.tuck * 2,
      WINDSHIELD_GLASS.height - WINDSHIELD_GLASS.tuck * 2,
      0.05,
      WINDSHIELD_GLASS.radius - WINDSHIELD_GLASS.tuck,
      0.012,
    ),
    windshieldMatrix(0.008),
  );
  for (const [x, angle] of [
    [-0.36, 0.1],
    [0.26, -0.06],
  ] as const) {
    const wiper = new THREE.BoxGeometry(0.024, 0.3, 0.014);
    const matrix = windshieldMatrix(0.04)
      .multiply(new THREE.Matrix4().makeRotationZ(angle))
      .multiply(new THREE.Matrix4().makeTranslation(x, -0.14, 0));
    add('trim', wiper, matrix);
  }

  // Telaio scuro sotto la carrozzeria.
  const chassis = new THREE.BoxGeometry(1.36, 0.22, 3.7);
  chassis.translate(0, 0.3, 0);
  add('trim', chassis);

  // Paraurti in pietra.
  const frontBumper = createRoundedBarGeometry(1.76, 0.17, 0.18, 0.075, 0.02);
  frontBumper.translate(0, 0.47, -2.16);
  add('stone', frontBumper);
  const rearBumper = createRoundedBarGeometry(1.76, 0.17, 0.18, 0.075, 0.02);
  rearBumper.translate(0, 0.47, 2.14);
  add('stone', rearBumper);

  // Emblema tondo terracotta con anello e baffi crema fra i fari.
  const emblem = new THREE.CylinderGeometry(0.088, 0.088, 0.05, 16, 1);
  emblem.rotateX(Math.PI / 2);
  emblem.translate(0, 0.8, -2.165);
  add('terracotta', emblem);
  const emblemRing = new THREE.TorusGeometry(0.094, 0.016, 6, 16);
  emblemRing.translate(0, 0.8, -2.186);
  add('rim', emblemRing);
  for (const side of [-1, 1] as const) {
    const slat = createRoundedBarGeometry(0.16, 0.036, 0.04, 0.017, 0.007);
    slat.translate(side * 0.27, 0.8, -2.16);
    add('rim', slat);
  }

  // Lunotto posteriore: cornice con foro passante e vetro arretrato di 13 mm.
  const [rearZ0, rearZ1, rearY0, rearY1, rearRadius] = REAR_WINDOW;
  add(
    'trim',
    createRearFrameGeometry(
      roundedRectOutline(rearZ0, rearZ1, rearY0, rearY1, rearRadius),
      roundedRectOutline(
        rearZ0 + FRAME_BORDER,
        rearZ1 - FRAME_BORDER,
        rearY0 + FRAME_BORDER,
        rearY1 - FRAME_BORDER,
        rearRadius - FRAME_BORDER,
      ),
      REAR_PANEL.frameThickness,
      REAR_PANEL.backZ,
    ),
  );
  add(
    'glass',
    createRearPanelGeometry(
      roundedRectOutline(
        rearZ0 + GLASS_TUCK,
        rearZ1 - GLASS_TUCK,
        rearY0 + GLASS_TUCK,
        rearY1 - GLASS_TUCK,
        rearRadius - GLASS_TUCK,
      ),
      REAR_PANEL.glassThickness,
      REAR_PANEL.backZ,
    ),
  );

  // Ruota di scorta posteriore: gomma, disco crema e mozzo terracotta.
  const spareMatrix = new THREE.Matrix4().compose(
    new THREE.Vector3(0, 0.88, 2.235),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.PI / 2, 0)),
    new THREE.Vector3(0.82, 0.82, 0.82),
  );
  add('tire', tireGeometry, spareMatrix);
  const spareRim = new THREE.CylinderGeometry(0.17, 0.17, 0.06, 16, 1);
  spareRim.rotateX(Math.PI / 2);
  spareRim.translate(0, 0.88, 2.315);
  add('rim', spareRim);
  const spareHub = new THREE.CylinderGeometry(0.05, 0.062, 0.05, 10, 1);
  spareHub.rotateX(Math.PI / 2);
  spareHub.translate(0, 0.88, 2.365);
  add('terracotta', spareHub);

  // Tendalino laterale chiuso sul lato destro, sotto la spalla del tetto.
  const awning = createRoundedBarGeometry(0.13, 0.105, 2.2, 0.045, 0.022);
  awning.translate(0.945, 1.72, 0.42);
  add('terracotta', awning);

  for (const side of [-1, 1] as const) {
    // Fascia di cintura terracotta fra le due tinte.
    add('terracotta', createSidePanelGeometry(BELTLINE_OUTLINE, 0.054, side, 0.89));

    // Finestrino cabina e finestra abitativa: cornice con foro e vetro incassato di 13 mm.
    add(
      'trim',
      createSideFrameGeometry(
        CAB_WINDOW.outer,
        CAB_WINDOW.hole,
        SIDE_PANEL.frameThickness,
        side,
        SIDE_PANEL.backOffset,
      ),
    );
    add(
      'glass',
      createSidePanelGeometry(
        CAB_WINDOW.glass,
        SIDE_PANEL.glassThickness,
        side,
        SIDE_PANEL.backOffset,
      ),
    );
    const [z0, z1, y0, y1, radius] = LIVING_WINDOWS[side < 0 ? '-1' : '1'];
    add(
      'trim',
      createSideFrameGeometry(
        roundedRectOutline(z0, z1, y0, y1, radius),
        roundedRectOutline(
          z0 + FRAME_BORDER,
          z1 - FRAME_BORDER,
          y0 + FRAME_BORDER,
          y1 - FRAME_BORDER,
          radius - FRAME_BORDER,
        ),
        SIDE_PANEL.frameThickness,
        side,
        SIDE_PANEL.backOffset,
      ),
    );
    add(
      'glass',
      createSidePanelGeometry(
        roundedRectOutline(
          z0 + GLASS_TUCK,
          z1 - GLASS_TUCK,
          y0 + GLASS_TUCK,
          y1 - GLASS_TUCK,
          radius - GLASS_TUCK,
        ),
        SIDE_PANEL.glassThickness,
        side,
        SIDE_PANEL.backOffset,
      ),
    );

    // Specchietti: testa crema e stelo scuro.
    const mirror = createRoundedBarGeometry(0.07, 0.15, 0.1, 0.033, 0.012);
    mirror.translate(side * 0.965, 1.31, -1.83);
    add('cream', mirror);
    const stalk = new THREE.BoxGeometry(0.16, 0.035, 0.05);
    stalk.translate(side * 0.87, 1.275, -1.8);
    add('trim', stalk);

    // Maniglie porta in tinta scura, appena sotto il finestrino.
    const handle = createRoundedBarGeometry(0.03, 0.036, 0.13, 0.014, 0.008);
    handle.translate(side * 0.922, 1.125, -0.7);
    add('trim', handle);

    // Fari anteriori tondi con cornice crema.
    const headX = side * 0.55;
    const headY = 0.8;
    const headZ = -2.16;
    const headLens = new THREE.CylinderGeometry(0.118, 0.118, 0.06, 16, 1);
    headLens.rotateX(Math.PI / 2);
    headLens.translate(headX, headY, headZ);
    add('headlight', headLens);
    const headBezel = new THREE.TorusGeometry(0.13, 0.022, 6, 16);
    headBezel.translate(headX, headY, headZ - 0.026);
    add('rim', headBezel);

    // Luci posteriori tonde con cornice crema.
    const tailX = side * 0.62;
    const tailY = 0.83;
    const tailZ = 2.15;
    const tailLens = new THREE.CylinderGeometry(0.098, 0.098, 0.06, 16, 1);
    tailLens.rotateX(Math.PI / 2);
    tailLens.translate(tailX, tailY, tailZ);
    add('taillight', tailLens);
    const tailBezel = new THREE.TorusGeometry(0.11, 0.019, 6, 16);
    tailBezel.translate(tailX, tailY, tailZ + 0.026);
    add('rim', tailBezel);

    // Passaruota: disco scuro e sopralzo verde bosco scuro.
    for (const axleZ of [CAR_SPEC.frontAxleZ, CAR_SPEC.rearAxleZ]) {
      const disc = new THREE.CylinderGeometry(0.43, 0.43, 0.026, 20, 1);
      disc.rotateZ(Math.PI / 2);
      disc.translate(side * 0.917, CAR_SPEC.wheelRadius, axleZ);
      add('trim', disc);

      const flare = new THREE.TorusGeometry(0.455, 0.045, 6, 16, Math.PI);
      flare.rotateY(Math.PI / 2);
      flare.translate(side * 0.925, CAR_SPEC.wheelRadius, axleZ);
      add('forestDark', flare);
    }
  }

  // Fusione per materiale: una mesh statica per bucket.
  const staticGroup = new THREE.Group();
  staticGroup.name = 'car-static';
  for (const key of BUCKET_KEYS) {
    const parts = buckets[key];
    if (parts.length === 0) {
      continue;
    }
    const first = parts[0];
    let merged: THREE.BufferGeometry;
    if (parts.length === 1 && first) {
      merged = first;
    } else {
      const result = mergeGeometries(parts, false);
      if (!result) {
        throw new Error(`Impossibile unire le geometrie statiche del camper (${key}).`);
      }
      merged = result;
    }
    merged.computeBoundingSphere();
    scope.add(merged);
    const mesh = new THREE.Mesh(merged, materials.buckets[key]);
    mesh.name = `car-${key}`;
    mesh.castShadow = true;
    // Niente auto-ombre sul veicolo: proietta sul mondo ma evita acne sui bordi smussati.
    mesh.receiveShadow = false;
    staticGroup.add(mesh);
  }

  const body = new THREE.Group();
  body.name = 'car-body';
  body.add(staticGroup);

  const root = new THREE.Group();
  root.name = 'car';
  root.add(body);

  // Ruote condivise: gomme, canali crema, fondi scuri e mozzi terracotta.
  const rimRightGeometry = scope.add(createRimGeometry(1));
  const rimLeftGeometry = scope.add(createRimGeometry(-1));
  const backingGeometry = scope.add(
    new THREE.CylinderGeometry(0.186, 0.186, 0.028, 16, 1).rotateZ(Math.PI / 2),
  );
  const hubGeometry = scope.add(
    new THREE.CylinderGeometry(0.05, 0.066, 0.058, 10, 1).rotateZ(Math.PI / 2),
  );

  const createWheel = (side: -1 | 1, front: boolean): WheelRig => {
    const pivot = new THREE.Group();
    pivot.name = `car-wheel-${front ? 'front' : 'rear'}-${side < 0 ? 'left' : 'right'}`;
    pivot.position.set(
      side * CAR_SPEC.trackHalf,
      CAR_SPEC.wheelRadius,
      front ? CAR_SPEC.frontAxleZ : CAR_SPEC.rearAxleZ,
    );

    const spinner = new THREE.Group();
    spinner.name = 'car-wheel-spin';
    pivot.add(spinner);

    const tire = new THREE.Mesh(tireGeometry, materials.tire);
    tire.name = 'car-tire';
    tire.castShadow = true;
    spinner.add(tire);

    const rim = new THREE.Mesh(
      side > 0 ? rimRightGeometry : rimLeftGeometry,
      materials.buckets.rim,
    );
    rim.name = 'car-rim';
    rim.castShadow = true;
    spinner.add(rim);

    const backing = new THREE.Mesh(backingGeometry, materials.rimShadow);
    backing.name = 'car-rim-recess';
    backing.position.x = side * 0.106;
    spinner.add(backing);

    const hub = new THREE.Mesh(hubGeometry, materials.buckets.terracotta);
    hub.name = 'car-hub';
    hub.position.x = side * 0.12;
    hub.castShadow = true;
    spinner.add(hub);

    return { pivot, spinner, front, side };
  };

  const wheels: [WheelRig, WheelRig, WheelRig, WheelRig] = [
    createWheel(-1, true),
    createWheel(1, true),
    createWheel(-1, false),
    createWheel(1, false),
  ];
  for (const wheel of wheels) {
    root.add(wheel.pivot);
  }

  return {
    root,
    body,
    wheels,
    tailMaterial: materials.taillight,
    wheelRadius: CAR_SPEC.wheelRadius,
  };
}
