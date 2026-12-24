import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { ResourceScope } from '../resources.ts';

/** Palette della macchinina, allineata ai token caldi di `src/styles/tokens.css`. */
export const CAR_COLORS = {
  body: 0xb65335,
  bodyDark: 0x8e3c29,
  paper: 0xf1e6d2,
  glass: 0x2f4b4b,
  trim: 0x2b3430,
  stone: 0xcbb79b,
  cream: 0xeadfc8,
  rimShadow: 0x3a3832,
  ochre: 0xd9a441,
  tire: 0x252b27,
  headlight: 0xfff1d2,
  headlightEmissive: 0xffb457,
  taillight: 0x872017,
  taillightEmissive: 0xff3d1e,
} as const;

/** Ingombri reali della coupé in unità mondo (muso verso −Z, altezza da terra). */
export const CAR_SPEC = {
  length: 4.13,
  bodyWidth: 1.8,
  width: 1.91,
  height: 1.44,
  wheelbase: 2.48,
  frontAxleZ: -1.25,
  rearAxleZ: 1.23,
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
  | 'body'
  | 'bodyDark'
  | 'paper'
  | 'glass'
  | 'trim'
  | 'stone'
  | 'cream'
  | 'ochre'
  | 'headlight'
  | 'taillight';

type Vec2 = readonly [number, number];
type Vec3 = readonly [number, number, number];

interface BodyStation {
  readonly z: number;
  readonly halfWidth: number;
  readonly bottom: number;
  readonly top: number;
}

interface CabinStation {
  readonly z: number;
  readonly baseHalfWidth: number;
  readonly baseY: number;
  readonly topHalfWidth: number;
  readonly topY: number;
}

interface RoofStation {
  readonly z: number;
  readonly halfWidth: number;
  readonly bottom: number;
  readonly top: number;
}

const BUCKET_KEYS: readonly BucketKey[] = [
  'body',
  'bodyDark',
  'paper',
  'glass',
  'trim',
  'stone',
  'cream',
  'ochre',
  'headlight',
  'taillight',
];

/** Sezioni longitudinali della carrozzeria inferiore (muso → coda). */
const BODY_STATIONS: readonly BodyStation[] = [
  { z: -1.99, halfWidth: 0.68, bottom: 0.47, top: 0.715 },
  { z: -1.91, halfWidth: 0.82, bottom: 0.37, top: 0.765 },
  { z: -1.72, halfWidth: 0.885, bottom: 0.3, top: 0.8 },
  { z: -1.42, halfWidth: 0.9, bottom: 0.27, top: 0.815 },
  { z: -1.08, halfWidth: 0.895, bottom: 0.255, top: 0.84 },
  { z: -0.68, halfWidth: 0.88, bottom: 0.245, top: 0.862 },
  { z: -0.25, halfWidth: 0.872, bottom: 0.24, top: 0.868 },
  { z: 0.22, halfWidth: 0.87, bottom: 0.24, top: 0.868 },
  { z: 0.68, halfWidth: 0.875, bottom: 0.242, top: 0.868 },
  { z: 1.08, halfWidth: 0.892, bottom: 0.25, top: 0.872 },
  { z: 1.45, halfWidth: 0.895, bottom: 0.275, top: 0.862 },
  { z: 1.76, halfWidth: 0.87, bottom: 0.315, top: 0.838 },
  { z: 1.92, halfWidth: 0.8, bottom: 0.385, top: 0.79 },
  { z: 1.99, halfWidth: 0.68, bottom: 0.47, top: 0.71 },
];

/** Volume vetrato della cabina: parabrezza, padiglione e lunotto inclinato. */
const CABIN_STATIONS: readonly CabinStation[] = [
  { z: -0.66, baseHalfWidth: 0.742, baseY: 0.845, topHalfWidth: 0.7, topY: 0.872 },
  { z: -0.46, baseHalfWidth: 0.76, baseY: 0.845, topHalfWidth: 0.69, topY: 1.03 },
  { z: -0.22, baseHalfWidth: 0.765, baseY: 0.845, topHalfWidth: 0.65, topY: 1.27 },
  { z: 0.0, baseHalfWidth: 0.765, baseY: 0.845, topHalfWidth: 0.622, topY: 1.35 },
  { z: 0.3, baseHalfWidth: 0.765, baseY: 0.845, topHalfWidth: 0.622, topY: 1.375 },
  { z: 0.58, baseHalfWidth: 0.762, baseY: 0.845, topHalfWidth: 0.615, topY: 1.365 },
  { z: 0.82, baseHalfWidth: 0.758, baseY: 0.845, topHalfWidth: 0.63, topY: 1.285 },
  { z: 1.04, baseHalfWidth: 0.752, baseY: 0.845, topHalfWidth: 0.66, topY: 1.09 },
  { z: 1.28, baseHalfWidth: 0.738, baseY: 0.845, topHalfWidth: 0.7, topY: 0.872 },
];

/** Calotta del tetto in carta: guscio sottile che avvolge la sommità del padiglione. */
const ROOF_STATIONS: readonly RoofStation[] = [
  { z: -0.27, halfWidth: 0.7, bottom: 1.19, top: 1.273 },
  { z: -0.13, halfWidth: 0.695, bottom: 1.265, top: 1.348 },
  { z: 0.02, halfWidth: 0.658, bottom: 1.33, top: 1.403 },
  { z: 0.3, halfWidth: 0.658, bottom: 1.345, top: 1.42 },
  { z: 0.58, halfWidth: 0.65, bottom: 1.335, top: 1.41 },
  { z: 0.82, halfWidth: 0.665, bottom: 1.255, top: 1.33 },
  { z: 0.93, halfWidth: 0.7, bottom: 1.14, top: 1.243 },
];

/** Sezione trasversale smussata della carrozzeria: fondo → fianco destro → tetto → sinistro. */
function buildBodyRing(station: BodyStation): Vec2[] {
  const { halfWidth: w, bottom, top } = station;
  const height = top - bottom;
  const right: Vec2[] = [
    [w * 0.62, bottom],
    [w * 0.9, bottom + height * 0.16],
    [w, bottom + height * 0.3],
    [w, top - height * 0.3],
    [w * 0.955, top - height * 0.11],
    [w * 0.78, top - height * 0.02],
  ];
  const left = right.map(([x, y]): Vec2 => [-x, y]).reverse();
  return [[0, bottom], ...right, [0, top + 0.022], ...left];
}

function buildCabinRing(station: CabinStation): Vec2[] {
  const height = Math.max(0.01, station.topY - station.baseY);
  const midHalfWidth =
    station.baseHalfWidth + (station.topHalfWidth - station.baseHalfWidth) * 0.56 + 0.016;
  const midY = station.baseY + height * 0.55;
  const shoulderY = station.topY - Math.min(0.065, height * 0.3);
  return [
    [0, station.baseY],
    [station.baseHalfWidth, station.baseY],
    [midHalfWidth, midY],
    [station.topHalfWidth, shoulderY],
    [station.topHalfWidth * 0.78, station.topY],
    [0, station.topY + 0.016],
    [-station.topHalfWidth * 0.78, station.topY],
    [-station.topHalfWidth, shoulderY],
    [-midHalfWidth, midY],
    [-station.baseHalfWidth, station.baseY],
  ];
}

function buildRoofRing(station: RoofStation): Vec2[] {
  const height = station.top - station.bottom;
  const w = station.halfWidth;
  return [
    [0, station.bottom],
    [w * 0.8, station.bottom],
    [w, station.bottom + height * 0.42],
    [w * 0.97, station.top - 0.028],
    [w * 0.8, station.top],
    [0, station.top + 0.018],
    [-w * 0.8, station.top],
    [-w * 0.97, station.top - 0.028],
    [-w, station.bottom + height * 0.42],
    [-w * 0.8, station.bottom],
  ];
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

/** Barra smussata (paraurti, cornici, maniglie) con spigoli arrotondati. */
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

/** Converte in non indicizzato e applica la matrice: tutte le parti statiche sono fondibili. */
function bake(geometry: THREE.BufferGeometry, matrix?: THREE.Matrix4): THREE.BufferGeometry {
  const result = geometry.index ? geometry.toNonIndexed() : geometry;
  if (matrix) {
    result.applyMatrix4(matrix);
  }
  result.computeBoundingSphere();
  return result;
}

/** Matrice di una trave (montante): Y lungo la trave, X verso l'esterno, Z ortogonale. */
function createBeamMatrix(from: THREE.Vector3, to: THREE.Vector3, side: -1 | 1): THREE.Matrix4 {
  const yAxis = to.clone().sub(from);
  yAxis.normalize();
  const outward = new THREE.Vector3(side, 0, 0);
  const xAxis = outward.addScaledVector(yAxis, -outward.dot(yAxis)).normalize();
  const zAxis = new THREE.Vector3().crossVectors(xAxis, yAxis).normalize();
  const quaternion = new THREE.Quaternion().setFromRotationMatrix(
    new THREE.Matrix4().makeBasis(xAxis, yAxis, zAxis),
  );
  const middle = from.clone().add(to).multiplyScalar(0.5);
  return new THREE.Matrix4().compose(middle, quaternion, new THREE.Vector3(1, 1, 1));
}

function bakeBeam(
  thickness: number,
  width: number,
  from: Vec3,
  to: Vec3,
  side: -1 | 1,
): THREE.BufferGeometry {
  const start = new THREE.Vector3(from[0] * side, from[1], from[2]);
  const end = new THREE.Vector3(to[0] * side, to[1], to[2]);
  const length = start.distanceTo(end);
  const geometry = new THREE.BoxGeometry(thickness, length, width);
  return bake(geometry, createBeamMatrix(start, end, side));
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
    throw new Error('Impossibile comporre il cerchio della macchinina.');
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

  const buckets: Record<BucketKey, THREE.Material> = {
    body: standard('body', CAR_COLORS.body, 0.58, 0.04),
    bodyDark: standard('body-dark', CAR_COLORS.bodyDark, 0.7, 0.02),
    paper: standard('paper', CAR_COLORS.paper, 0.84),
    glass: standard('glass', CAR_COLORS.glass, 0.24, 0.1),
    trim: standard('trim', CAR_COLORS.trim, 0.82),
    stone: standard('stone', CAR_COLORS.stone, 0.78),
    cream: standard('cream', CAR_COLORS.cream, 0.5, 0.16),
    ochre: standard('ochre', CAR_COLORS.ochre, 0.56, 0.08),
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
    tire: standard('tire', CAR_COLORS.tire, 0.96, 0, { flatShading: true }),
    rimShadow: standard('rim-shadow', CAR_COLORS.rimShadow, 0.86),
    taillight: buckets.taillight as THREE.MeshStandardMaterial,
  };
}

/**
 * Coupé low-poly procedurale senza marchio: carrozzeria in terracotta con loft
 * smussato, tetto in carta, vetri blu-verde, cerchi chiari a 5 razze, paraurti
 * in pietra, fari caldi e luci posteriori emissive. Le parti statiche sono
 * fuse per materiale (10 draw call); le 4 ruote restano gruppi separati.
 */
export function createCar(scope: ResourceScope): CarRig {
  const materials = createCarMaterials(scope);
  const buckets: Record<BucketKey, THREE.BufferGeometry[]> = {
    body: [],
    bodyDark: [],
    paper: [],
    glass: [],
    trim: [],
    stone: [],
    cream: [],
    ochre: [],
    headlight: [],
    taillight: [],
  };
  const add = (key: BucketKey, geometry: THREE.BufferGeometry, matrix?: THREE.Matrix4): void => {
    buckets[key].push(bake(geometry, matrix));
  };

  // Corpo, cabina vetrata e tetto.
  add(
    'body',
    createLoftGeometry(
      BODY_STATIONS,
      BODY_STATIONS.map((station) => buildBodyRing(station)),
    ),
  );
  add(
    'glass',
    createLoftGeometry(
      CABIN_STATIONS,
      CABIN_STATIONS.map((station) => buildCabinRing(station)),
    ),
  );
  add(
    'paper',
    createLoftGeometry(
      ROOF_STATIONS,
      ROOF_STATIONS.map((station) => buildRoofRing(station)),
    ),
  );

  for (const side of [-1, 1] as const) {
    // Montanti: A e C in tinta carrozzeria (sotto il tetto e dentro la spalla), B scuro.
    add('body', bakeBeam(0.055, 0.075, [0.75, 0.855, -0.61], [0.66, 1.24, -0.23], side));
    add('body', bakeBeam(0.075, 0.1, [0.628, 1.24, 0.89], [0.748, 0.82, 1.27], side));
    add('trim', bakeBeam(0.048, 0.065, [0.768, 0.855, 0.35], [0.64, 1.325, 0.34], side));

    // Specchietti: testa in tinta, stelo scuro.
    const mirror = createRoundedBarGeometry(0.13, 0.085, 0.11, 0.03, 0.01);
    mirror.translate(side * 0.955, 0.945, -0.42);
    add('body', mirror);
    const stalk = new THREE.BoxGeometry(0.12, 0.032, 0.05);
    stalk.translate(side * 0.885, 0.912, -0.44);
    add('trim', stalk);

    // Maniglie porta in carta.
    const handle = createRoundedBarGeometry(0.03, 0.036, 0.17, 0.012, 0.008);
    handle.translate(side * 0.881, 0.77, 0.12);
    add('paper', handle);

    // Freccette laterali ocra sui parafanghi anteriori.
    const marker = createRoundedBarGeometry(0.036, 0.05, 0.12, 0.015, 0.008);
    marker.translate(side * 0.885, 0.62, -1.7);
    add('ochre', marker);

    // Passaruota: disco scuro e sopralzo terracotta scuro.
    for (const axleZ of [CAR_SPEC.frontAxleZ, CAR_SPEC.rearAxleZ]) {
      const disc = new THREE.CylinderGeometry(0.43, 0.43, 0.026, 20, 1);
      disc.rotateZ(Math.PI / 2);
      disc.translate(side * 0.899, CAR_SPEC.wheelRadius, axleZ);
      add('trim', disc);

      const flare = new THREE.TorusGeometry(0.45, 0.04, 6, 16, Math.PI);
      flare.rotateY(Math.PI / 2);
      flare.translate(side * 0.895, CAR_SPEC.wheelRadius, axleZ);
      add('bodyDark', flare);
    }

    // Fari anteriori tondi con cornice crema.
    const headX = side * 0.52;
    const headY = 0.615;
    const headZ = -1.982;
    const headLens = new THREE.CylinderGeometry(0.115, 0.115, 0.06, 16, 1);
    headLens.rotateX(Math.PI / 2);
    headLens.translate(headX, headY, headZ);
    add('headlight', headLens);
    const headBezel = new THREE.TorusGeometry(0.127, 0.021, 6, 16);
    headBezel.translate(headX, headY, headZ - 0.03);
    add('cream', headBezel);

    // Luci posteriori tonde con cornice crema.
    const tailX = side * 0.5;
    const tailY = 0.595;
    const tailZ = 1.982;
    const tailLens = new THREE.CylinderGeometry(0.1, 0.1, 0.06, 16, 1);
    tailLens.rotateX(Math.PI / 2);
    tailLens.translate(tailX, tailY, tailZ);
    add('taillight', tailLens);
    const tailBezel = new THREE.TorusGeometry(0.111, 0.019, 6, 16);
    tailBezel.translate(tailX, tailY, tailZ + 0.03);
    add('cream', tailBezel);
  }

  // Telaio scuro sotto la carrozzeria.
  const chassis = new THREE.BoxGeometry(1.3, 0.18, 3.42);
  chassis.translate(0, 0.255, 0);
  add('trim', chassis);

  // Paraurti in pietra.
  const frontBumper = createRoundedBarGeometry(1.62, 0.16, 0.17, 0.06, 0.015);
  frontBumper.translate(0, 0.405, -1.98);
  add('stone', frontBumper);
  const rearBumper = createRoundedBarGeometry(1.62, 0.16, 0.17, 0.06, 0.015);
  rearBumper.translate(0, 0.42, 1.98);
  add('stone', rearBumper);

  // Calandra scura con due listelli crema.
  const grille = createRoundedBarGeometry(0.56, 0.13, 0.06, 0.045, 0.012);
  grille.translate(0, 0.615, -1.998);
  add('trim', grille);
  for (const offset of [-0.032, 0.032]) {
    const slat = createRoundedBarGeometry(0.46, 0.022, 0.028, 0.01, 0.005);
    slat.translate(0, 0.615 + offset, -2.022);
    add('cream', slat);
  }

  // Terminale di scarico.
  const exhaust = new THREE.CylinderGeometry(0.042, 0.042, 0.26, 8, 1);
  exhaust.rotateX(Math.PI / 2);
  exhaust.translate(-0.44, 0.29, 1.98);
  add('trim', exhaust);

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
        throw new Error(`Impossibile unire le geometrie statiche della macchinina (${key}).`);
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

  // Ruote condivise: gomme, canali, fondi scuri e mozzi ocra.
  const tireGeometry = scope.add(createTireGeometry());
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
      materials.buckets.cream,
    );
    rim.name = 'car-rim';
    rim.castShadow = true;
    spinner.add(rim);

    const backing = new THREE.Mesh(backingGeometry, materials.rimShadow);
    backing.name = 'car-rim-recess';
    backing.position.x = side * 0.106;
    spinner.add(backing);

    const hub = new THREE.Mesh(hubGeometry, materials.buckets.ochre);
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
