import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  LANDMARK_KINDS,
  type JourneyLayout,
  type JourneyStopKind,
  type LandmarkKind,
  type SceneAccent,
} from '../../content/types.ts';
import type { ResourceScope } from '../resources.ts';
import type { JourneyRoute } from '../route.ts';
import { ROAD_BED_DROP, ROAD_CORRIDOR_HALF_WIDTH } from './road.ts';
import type { TerrainPad, TerrainSurface } from './terrain.ts';

/**
 * Geometria delle piazzole: piazzole ellittiche allungate lungo la strada
 * (come lay-by di campagna), appoggiate sul piano di posa con bordo interno
 * a 30 cm dalla spalla. Il centro resta vicino alla carreggiata (~6,17 u).
 */
export const PAD = {
  halfLength: 4.8,
  halfWidth: 2.25,
  /** Distanza tra bordo interno della piazzola e bordo esterno della spalla. */
  edgeOffset: 0.3,
  radiusMin: 0.955,
  radiusMax: 1.03,
  /** Spessore della lastra sopra il piano di posa del terreno. */
  slabLift: 0.035,
  /** Quanto la lastra scende sotto il piano di posa (nessun buco sui bordi). */
  slabDepth: 0.34,
  /** Raggio piatto del terreno attorno alla piazzola e raccordo verso il rilievo. */
  flatRadius: 5.1,
  feather: 3.2,
} as const;

/** Quota locale del piano calpestabile della piazzola (y=0 = quota strada all'ancora). */
export const PAD_TOP = -ROAD_BED_DROP + PAD.slabLift;

/** Distanza del centro piazzola dal centro strada, in coordinate locali del sito. */
export const PAD_CENTER_Z =
  ROAD_CORRIDOR_HALF_WIDTH + PAD.edgeOffset + PAD.halfWidth * PAD.radiusMax;

/** Cartello di tappa: pannello secondario con atlante canvas locale, all'ingresso della piazzola. */
export const SIGN = {
  /** Scostamento lungo il percorso rispetto all'ancora del sito (negativo = verso il camper in arrivo). */
  ahead: -2.3,
  z: 4.1,
  centerY: 1.72,
  width: 1.36,
  height: 0.64,
  cellWidthPx: 256,
  cellHeightPx: 64,
} as const;

export const LANDMARK_COLORS = {
  plaster: 0xefe4cf,
  plasterWarm: 0xe6d6ba,
  plasterShade: 0xd9c8ac,
  stone: 0xc9b79b,
  stoneDark: 0xae997e,
  stoneLight: 0xdccfba,
  terracotta: 0xc65f3d,
  terracottaDark: 0x9b432d,
  terracottaLight: 0xd98262,
  ochre: 0xd9a441,
  ochreDark: 0xb27f2f,
  ochreLight: 0xe6bc63,
  sage: 0x71836a,
  sageDark: 0x5a6f5b,
  sageLight: 0x93a487,
  forest: 0x2f4a3d,
  leafDeep: 0x3c6050,
  leafMid: 0x51755e,
  leafLight: 0x6f9270,
  wood: 0x8a6a4a,
  woodDark: 0x5f4734,
  woodLight: 0xa8835c,
  cream: 0xf3ead7,
  paper: 0xf8f1e3,
  glassWall: 0x3d6462,
  glassRoof: 0x5f8885,
  ink: 0x2d3632,
  sky: 0x7fa6a0,
  skyInk: 0x4f7f7c,
} as const;

export const LANDMARK_SIGN_LABELS: Readonly<Record<LandmarkKind, string>> = {
  gate: 'INIZIO',
  studio: 'PROFILO',
  depot: 'ESPERIENZE',
  pavilion: 'PROGETTI',
  lookout: 'CONTATTI',
};

const SIGN_ACCENTS: Readonly<Record<LandmarkKind, number>> = {
  gate: LANDMARK_COLORS.terracotta,
  studio: LANDMARK_COLORS.sage,
  depot: LANDMARK_COLORS.ochre,
  pavilion: LANDMARK_COLORS.terracotta,
  lookout: LANDMARK_COLORS.skyInk,
};

/** Registry dei landmark: anticipo sulla tappa, lato, etichetta cartello, bandiera e builder. */
export interface LandmarkSpec {
  readonly label: string;
  /** Distanza ad arco dalla tappa a cui sorge il sito (piazzola + landmark). */
  readonly lead: number;
  /** Lato del sito rispetto alla direzione di marcia (scelto per la safe area della camera). */
  readonly side: 'right' | 'left';
  /** Solo per il gate: distanza ad arco dall'arco sulla strada. */
  readonly archLead?: number;
  readonly flag: {
    /** Coordinata X locale al sito (X = avanti×lato). */
    readonly x: number;
    readonly y: number;
    readonly z: number;
    readonly color: number;
  };
}

interface SiteClearing {
  readonly x: number;
  readonly z: number;
  readonly radius: number;
}

export interface LandmarkSite {
  readonly id: string;
  readonly index: number;
  readonly kind: JourneyStopKind;
  readonly landmark: LandmarkKind;
  readonly accent: SceneAccent;
  readonly seed: number;
  readonly layout: JourneyLayout;
  /** +1 = sito sul lato `right` della direzione di marcia, −1 = sul lato sinistro. */
  readonly side: 1 | -1;
  /** Distanza ad arco dalla tappa dell'ancora del sito. */
  readonly lead: number;
  readonly pad: TerrainPad;
  /** Centro della piazzola a quota strada dell'ancora. */
  readonly center: THREE.Vector3;
  /** Base locale: X = avanti×lato, Y = su, Z = lato landmark (destrorsa). */
  readonly base: THREE.Matrix4;
  /** Solo per il gate: base dell'arco campionata sul percorso a `archLead` dalla tappa. */
  readonly archBase?: THREE.Matrix4;
  readonly sign: {
    readonly position: THREE.Vector3;
    /** Base del cartello: X = destra di marcia, Y = su, Z = verso il camper in arrivo. */
    readonly basis: THREE.Matrix4;
  };
  readonly flag: {
    readonly anchor: THREE.Vector3;
    readonly color: number;
  };
  /** Zone XZ da tenere libere dallo scatter (piazzola, arco, edifici). */
  readonly clearings: readonly SiteClearing[];
}

export interface LandmarkPlan {
  readonly sites: readonly LandmarkSite[];
  readonly pads: readonly TerrainPad[];
}

export type LandmarkRegistryEntry = LandmarkSpec & { readonly build: (ctx: BuildContext) => void };

export const LANDMARK_REGISTRY: Readonly<Record<LandmarkKind, LandmarkRegistryEntry>> = {
  gate: {
    label: LANDMARK_SIGN_LABELS.gate,
    lead: 15,
    side: 'right',
    archLead: 5.6,
    flag: { x: 0, y: 5.06, z: 4.45, color: LANDMARK_COLORS.terracotta },
    build: buildGate,
  },
  studio: {
    label: LANDMARK_SIGN_LABELS.studio,
    lead: 10.5,
    side: 'right',
    flag: { x: -0.8, y: 4.96, z: 6.15, color: LANDMARK_COLORS.sage },
    build: buildStudio,
  },
  depot: {
    label: LANDMARK_SIGN_LABELS.depot,
    lead: 12.5,
    side: 'left',
    flag: { x: 1.8, y: 4.84, z: 6.15, color: LANDMARK_COLORS.ochre },
    build: buildDepot,
  },
  pavilion: {
    label: LANDMARK_SIGN_LABELS.pavilion,
    lead: 16,
    side: 'left',
    flag: { x: -1.4, y: 4.93, z: 6.1, color: LANDMARK_COLORS.terracotta },
    build: buildPavilion,
  },
  lookout: {
    label: LANDMARK_SIGN_LABELS.lookout,
    lead: 12.5,
    side: 'right',
    flag: { x: 2.05, y: 4.83, z: 7.85, color: LANDMARK_COLORS.sky },
    build: buildLookout,
  },
};

const KIND_ORDER: readonly LandmarkKind[] = LANDMARK_KINDS;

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

/** Converte un punto locale del sito in coordinate mondo. */
export function siteLocalToWorld(
  site: LandmarkSite,
  lx: number,
  ly: number,
  lz: number,
): THREE.Vector3 {
  return new THREE.Vector3(lx, ly, lz).applyMatrix4(site.base);
}

interface AnchorSample {
  readonly position: THREE.Vector3;
  readonly forward: THREE.Vector3;
  readonly right: THREE.Vector3;
}

/**
 * Campiona l'ancora del sito `lead` unità ad arco dopo la tappa. Oltre
 * l'estensione finale del percorso prosegue lungo l'ultima tangente, così anche
 * l'ultima tappa può avere il suo landmark poco più avanti.
 */
function sampleSiteAnchor(route: JourneyRoute, targetDistance: number): AnchorSample {
  const last = route.samples[route.samples.length - 1];
  if (last && targetDistance > last.distance) {
    const forward = new THREE.Vector3(last.tangent.x, 0, last.tangent.z);
    if (forward.lengthSq() < 1e-8) {
      forward.set(0, 0, -1);
    } else {
      forward.normalize();
    }
    const extra = targetDistance - last.distance;
    const position = last.position.clone().addScaledVector(forward, extra);
    return { position, forward, right: new THREE.Vector3(-forward.z, 0, forward.x) };
  }

  const sample = route.sampleAtDistance(targetDistance);
  const forward = new THREE.Vector3(sample.tangent.x, 0, sample.tangent.z);
  if (forward.lengthSq() < 1e-8) {
    forward.set(0, 0, -1);
  } else {
    forward.normalize();
  }
  return {
    position: sample.position.clone(),
    forward,
    right: new THREE.Vector3(-forward.z, 0, forward.x),
  };
}

/**
 * Punto puro: deriva piazzola, cartello, bandiera e zone libere per ogni tappa.
 * L'ancora del sito è campionata sul percorso `lead` unità dopo la tappa (registro
 * per landmark), così ogni landmark cade nella safe area della camera; posizione,
 * orientamento, quota e seed vengono sempre dagli stop frame e dalla route.
 */
export function planLandmarks(route: JourneyRoute): LandmarkPlan {
  const sites: LandmarkSite[] = [];

  for (const frame of route.stops) {
    const landmark = LANDMARK_REGISTRY[frame.landmark] ? frame.landmark : 'gate';
    const spec = LANDMARK_REGISTRY[landmark];
    const side: 1 | -1 = spec.side === 'right' ? 1 : -1;
    const anchor = sampleSiteAnchor(route, frame.distance + spec.lead);
    const forward = anchor.forward;
    const right = anchor.right;
    const up = new THREE.Vector3(0, 1, 0);
    const outward = right.clone().multiplyScalar(side);
    const base = new THREE.Matrix4()
      .makeBasis(forward.clone().multiplyScalar(side), up, outward)
      .setPosition(anchor.position.x, anchor.position.y, anchor.position.z);

    // L'arco del gate segue la curva: base campionata sul percorso a `archLead`.
    let archBase: THREE.Matrix4 | undefined;
    if (landmark === 'gate' && spec.archLead !== undefined) {
      const archAnchor = sampleSiteAnchor(route, frame.distance + spec.archLead);
      archBase = new THREE.Matrix4()
        .makeBasis(
          archAnchor.forward.clone().multiplyScalar(side),
          up,
          archAnchor.right.clone().multiplyScalar(side),
        )
        .setPosition(archAnchor.position.x, archAnchor.position.y, archAnchor.position.z);
    }

    const padX = anchor.position.x + outward.x * PAD_CENTER_Z;
    const padZWorld = anchor.position.z + outward.z * PAD_CENTER_Z;
    const center = new THREE.Vector3(padX, anchor.position.y, padZWorld);
    const pad: TerrainPad = {
      id: `pad-${frame.id}`,
      x: padX,
      z: padZWorld,
      y: anchor.position.y - ROAD_BED_DROP,
      radius: PAD.flatRadius,
      feather: PAD.feather,
    };

    const signWorld = new THREE.Vector3(SIGN.ahead * side, SIGN.centerY, SIGN.z).applyMatrix4(base);
    const signBasis = new THREE.Matrix4()
      .makeBasis(right, up, forward.clone().multiplyScalar(-1))
      .setPosition(signWorld.x, signWorld.y, signWorld.z);

    const flagAnchor = new THREE.Vector3(spec.flag.x, spec.flag.y, spec.flag.z).applyMatrix4(
      archBase ?? base,
    );

    const clearings: SiteClearing[] = [
      { x: padX, z: padZWorld, radius: PAD.halfLength * PAD.radiusMax + 0.35 },
    ];
    if (archBase) {
      const arch = new THREE.Vector3().setFromMatrixPosition(archBase);
      clearings.push({ x: arch.x, z: arch.z, radius: 8.8 });
    }

    sites.push({
      id: frame.id,
      index: frame.index,
      kind: frame.kind,
      landmark,
      accent: frame.accent,
      seed: frame.seed,
      layout: frame.layout,
      side,
      lead: spec.lead,
      pad,
      center,
      base,
      ...(archBase ? { archBase } : {}),
      sign: { position: signWorld, basis: signBasis },
      flag: { anchor: flagAnchor, color: spec.flag.color },
      clearings,
    });
  }

  return { sites, pads: sites.map((site) => site.pad) };
}

// ---------------------------------------------------------------------------
// Geometria: helper di bake in bucket per materiale (matte / glass)
// ---------------------------------------------------------------------------

interface Placement {
  readonly rx?: number;
  readonly ry?: number;
  readonly rz?: number;
}

type Bucket = 'matte' | 'glass';

const COLOR_CACHE = new Map<number, THREE.Color>();

function colorOf(hex: number): THREE.Color {
  let color = COLOR_CACHE.get(hex);
  if (!color) {
    color = new THREE.Color(hex);
    COLOR_CACHE.set(hex, color);
  }
  return color;
}

const _composePos = new THREE.Vector3();
const _composeQuat = new THREE.Quaternion();
const _composeEuler = new THREE.Euler();
const _unitScale = new THREE.Vector3(1, 1, 1);

function composeMatrix(x: number, y: number, z: number, placement: Placement = {}): THREE.Matrix4 {
  _composePos.set(x, y, z);
  _composeEuler.set(placement.rx ?? 0, placement.ry ?? 0, placement.rz ?? 0);
  _composeQuat.setFromEuler(_composeEuler);
  return new THREE.Matrix4().compose(_composePos, _composeQuat, _unitScale);
}

function bakeGeometry(
  geometry: THREE.BufferGeometry,
  color: number | null,
  worldMatrix: THREE.Matrix4,
): THREE.BufferGeometry {
  let baked = geometry;
  if (baked.index) {
    const nonIndexed = baked.toNonIndexed();
    baked.dispose();
    baked = nonIndexed;
  }
  if (!baked.attributes.normal) {
    baked.computeVertexNormals();
  }
  baked.applyMatrix4(worldMatrix);
  const positionAttribute = baked.getAttribute('position');
  const count = positionAttribute ? positionAttribute.count : 0;
  if (!baked.attributes.uv) {
    baked.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
  }
  if (color !== null) {
    const tint = colorOf(color);
    const colors = new Float32Array(count * 3);
    for (let index = 0; index < count; index += 1) {
      colors[index * 3] = tint.r;
      colors[index * 3 + 1] = tint.g;
      colors[index * 3 + 2] = tint.b;
    }
    baked.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  }
  baked.morphAttributes = {};
  return baked;
}

/** Prisma triangolare con colmo lungo X (sezione triangolare in ZY), base a y=0. */
function prismGeometry(width: number, depth: number, rise: number): THREE.BufferGeometry {
  const hw = width / 2;
  const hd = depth / 2;
  const positions: number[] = [];
  const push = (x: number, y: number, z: number): void => {
    positions.push(x, y, z);
  };
  const tri = (
    ax: number,
    ay: number,
    az: number,
    bx: number,
    by: number,
    bz: number,
    cx: number,
    cy: number,
    cz: number,
  ): void => {
    push(ax, ay, az);
    push(bx, by, bz);
    push(cx, cy, cz);
  };

  // Testate (x = ±hw).
  tri(-hw, 0, -hd, -hw, 0, hd, -hw, rise, 0);
  tri(hw, 0, hd, hw, 0, -hd, hw, rise, 0);
  // Falda verso −Z.
  tri(hw, 0, -hd, -hw, 0, -hd, -hw, rise, 0);
  tri(hw, 0, -hd, -hw, rise, 0, hw, rise, 0);
  // Falda verso +Z.
  tri(-hw, 0, hd, hw, 0, hd, hw, rise, 0);
  tri(-hw, 0, hd, hw, rise, 0, -hw, rise, 0);

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.computeVertexNormals();
  return geometry;
}

class LandmarkWriter {
  readonly matte: THREE.BufferGeometry[] = [];
  readonly glass: THREE.BufferGeometry[] = [];
  readonly site: LandmarkSite;
  readonly terrain: TerrainSurface;
  /** Base locale del writer (default: quella del sito; l'arco del gate usa la propria). */
  readonly frame: THREE.Matrix4;
  private readonly originY: number;

  constructor(
    site: LandmarkSite,
    terrain: TerrainSurface,
    frame: THREE.Matrix4 = site.base,
    originY: number = site.center.y,
  ) {
    this.site = site;
    this.terrain = terrain;
    this.frame = frame;
    this.originY = originY;
  }

  get side(): 1 | -1 {
    return this.site.side;
  }

  /** Coordinata X locale per un punto `ahead` unità più avanti lungo il percorso. */
  ax(ahead: number): number {
    return ahead * this.site.side;
  }

  groundY(lx: number, lz: number): number {
    const world = new THREE.Vector3(lx, 0, lz).applyMatrix4(this.frame);
    return this.terrain.heightAt(world.x, world.z) - this.originY;
  }

  addGeometry(
    geometry: THREE.BufferGeometry,
    color: number | null,
    lx: number,
    ly: number,
    lz: number,
    placement: Placement = {},
    bucket: Bucket = 'matte',
  ): void {
    const world = new THREE.Matrix4().multiplyMatrices(
      this.frame,
      composeMatrix(lx, ly, lz, placement),
    );
    const baked = bakeGeometry(geometry, color, world);
    if (bucket === 'glass') {
      this.glass.push(baked);
    } else {
      this.matte.push(baked);
    }
  }

  addWorldGeometry(
    geometry: THREE.BufferGeometry,
    color: number | null,
    worldMatrix: THREE.Matrix4,
  ): void {
    this.matte.push(bakeGeometry(geometry, color, worldMatrix));
  }

  /** Box con base a `yBottom`. */
  box(
    color: number,
    x: number,
    yBottom: number,
    z: number,
    w: number,
    h: number,
    d: number,
    placement: Placement = {},
    bucket: Bucket = 'matte',
  ): void {
    this.addGeometry(
      new THREE.BoxGeometry(w, h, d),
      color,
      x,
      yBottom + h / 2,
      z,
      placement,
      bucket,
    );
  }

  /** Box centrato in `yCenter` (utile per elementi ruotati). */
  boxC(
    color: number,
    x: number,
    yCenter: number,
    z: number,
    w: number,
    h: number,
    d: number,
    placement: Placement = {},
    bucket: Bucket = 'matte',
  ): void {
    this.addGeometry(new THREE.BoxGeometry(w, h, d), color, x, yCenter, z, placement, bucket);
  }

  cyl(
    color: number,
    x: number,
    yBottom: number,
    z: number,
    rTop: number,
    rBottom: number,
    h: number,
    segments = 6,
    placement: Placement = {},
    bucket: Bucket = 'matte',
  ): void {
    this.addGeometry(
      new THREE.CylinderGeometry(rTop, rBottom, h, segments, 1),
      color,
      x,
      yBottom + h / 2,
      z,
      placement,
      bucket,
    );
  }

  cylC(
    color: number,
    x: number,
    yCenter: number,
    z: number,
    rTop: number,
    rBottom: number,
    h: number,
    segments = 8,
    placement: Placement = {},
    bucket: Bucket = 'matte',
  ): void {
    this.addGeometry(
      new THREE.CylinderGeometry(rTop, rBottom, h, segments, 1),
      color,
      x,
      yCenter,
      z,
      placement,
      bucket,
    );
  }

  ico(
    color: number,
    x: number,
    yCenter: number,
    z: number,
    radius: number,
    detail = 0,
    scale: readonly [number, number, number] = [1, 1, 1],
    placement: Placement = {},
    bucket: Bucket = 'matte',
  ): void {
    const geometry = new THREE.IcosahedronGeometry(radius, detail);
    geometry.scale(scale[0], scale[1], scale[2]);
    this.addGeometry(geometry, color, x, yCenter, z, placement, bucket);
  }

  prism(
    color: number,
    x: number,
    yBottom: number,
    z: number,
    width: number,
    depth: number,
    rise: number,
  ): void {
    this.addGeometry(prismGeometry(width, depth, rise), color, x, yBottom, z);
  }

  /** Tetto a due falde con colmo lungo X, più colmo di copertura. */
  roof(
    colorRoof: number,
    colorRidge: number,
    x: number,
    z: number,
    width: number,
    depth: number,
    wallTopY: number,
    rise: number,
    overhang = 0.28,
    thickness = 0.15,
  ): void {
    const eaveY = wallTopY - 0.05;
    const ridgeY = wallTopY + rise;
    const halfDepth = depth / 2 + overhang;
    const drop = ridgeY - eaveY;
    const angle = Math.atan2(drop, halfDepth);
    const slopeLength = Math.hypot(halfDepth, drop);
    const midY = (eaveY + ridgeY) / 2 + thickness * 0.25;
    this.boxC(colorRoof, x, midY, z - halfDepth / 2, width + overhang * 2, thickness, slopeLength, {
      rx: -angle,
    });
    this.boxC(colorRoof, x, midY, z + halfDepth / 2, width + overhang * 2, thickness, slopeLength, {
      rx: angle,
    });
    this.boxC(colorRidge, x, ridgeY + thickness * 0.72, z, width + overhang * 2 + 0.08, 0.13, 0.26);
  }

  /** Edificio a facciata piena con tetto a due falde (colmo parallelo alla strada). */
  gableBuilding(options: {
    x: number;
    z: number;
    width: number;
    depth: number;
    baseY: number;
    wallHeight: number;
    rise: number;
    wallColor: number;
    roofColor: number;
    ridgeColor: number;
    overhang?: number;
    thickness?: number;
  }): void {
    const { x, z, width, depth, baseY, wallHeight, rise, wallColor, roofColor, ridgeColor } =
      options;
    this.box(wallColor, x, baseY, z, width, wallHeight, depth);
    this.prism(wallColor, x, baseY + wallHeight, z, width - 0.02, depth - 0.02, rise);
    this.roof(
      roofColor,
      ridgeColor,
      x,
      z,
      width,
      depth,
      baseY + wallHeight,
      rise,
      options.overhang ?? 0.28,
      options.thickness ?? 0.15,
    );
  }

  /** Finestra sulla facciata rivolta verso la strada (piano locale −Z). */
  frontWindow(
    cx: number,
    cy: number,
    zFacade: number,
    w: number,
    h: number,
    frameColor: number,
    glassColor: number,
    mullions = true,
  ): void {
    const bar = 0.11;
    const frameZ = zFacade - 0.075;
    const glassZ = zFacade - 0.035;
    this.addGeometry(new THREE.BoxGeometry(w, h, 0.07), glassColor, cx, cy, glassZ, {}, 'glass');
    this.boxC(frameColor, cx - w / 2 - bar / 2, cy, frameZ, bar, h + bar * 2, 0.13);
    this.boxC(frameColor, cx + w / 2 + bar / 2, cy, frameZ, bar, h + bar * 2, 0.13);
    this.boxC(frameColor, cx, cy + h / 2 + bar / 2, frameZ, w + bar * 2, bar, 0.13);
    this.boxC(frameColor, cx, cy - h / 2 - bar / 2, frameZ, w + bar * 2, bar, 0.13);
    if (mullions) {
      this.boxC(frameColor, cx, cy, frameZ - 0.01, 0.06, h, 0.07);
      this.boxC(frameColor, cx, cy + h * 0.08, frameZ - 0.01, w, 0.06, 0.07);
    }
  }

  /** Oblò circolare su una testata del tetto (normale ±X). */
  roundWindow(
    x: number,
    y: number,
    z: number,
    sideX: 1 | -1,
    radius: number,
    frameColor: number,
    glassColor: number,
  ): void {
    this.cylC(frameColor, x + sideX * 0.02, y, z, radius + 0.11, radius + 0.11, 0.08, 10, {
      rz: Math.PI / 2,
    });
    this.cylC(
      glassColor,
      x + sideX * 0.055,
      y,
      z,
      radius,
      radius,
      0.08,
      10,
      { rz: Math.PI / 2 },
      'glass',
    );
  }

  /** Palo portalabaro: asta scura con pomello ocra; la bandiera è tessuta da `createLandmarks`. */
  flagPole(x: number, yBottom: number, z: number, topY: number): void {
    const height = Math.max(0.2, topY - yBottom);
    this.cyl(LANDMARK_COLORS.woodDark, x, yBottom, z, 0.032, 0.05, height, 5);
    this.ico(LANDMARK_COLORS.ochre, x, topY + 0.04, z, 0.075, 0);
  }
}

interface BuildContext {
  readonly writer: LandmarkWriter;
  readonly site: LandmarkSite;
  readonly spec: LandmarkRegistryEntry;
}

// ---------------------------------------------------------------------------
// Piazzola in pietra
// ---------------------------------------------------------------------------

function buildPadGeometry(site: LandmarkSite): THREE.BufferGeometry {
  const random = createSeedRandom(site.seed * 31 + 7);
  const centerZ = PAD_CENTER_Z;
  const segments = 14;
  const ring: Array<{ x: number; z: number; shade: number }> = [];
  for (let index = 0; index < segments; index += 1) {
    const angle = (index / segments) * Math.PI * 2 + (random() - 0.5) * 0.09;
    const f = PAD.radiusMin + (PAD.radiusMax - PAD.radiusMin) * random();
    ring.push({
      x: Math.cos(angle) * PAD.halfLength * f,
      z: centerZ + Math.sin(angle) * PAD.halfWidth * f,
      shade: 0.94 + random() * 0.1,
    });
  }

  const topBase = colorOf(0xd3c0a1);
  const topCenter = colorOf(0xdccbae);
  const topEdge = colorOf(0xc7b291);
  const sideBase = colorOf(0xb0997b);
  const positions: number[] = [];
  const colors: number[] = [];
  const topY = PAD_TOP;
  const bottomY = PAD_TOP - PAD.slabDepth;

  const pushVertex = (x: number, y: number, z: number, r: number, g: number, b: number): void => {
    positions.push(x, y, z);
    colors.push(r, g, b);
  };

  for (let index = 0; index < segments; index += 1) {
    const a = ring[index];
    const b = ring[(index + 1) % segments];
    if (!a || !b) {
      continue;
    }
    // Tetto: ventaglio dal centro, antiorario visto da +Y.
    pushVertex(0, topY, centerZ, topCenter.r, topCenter.g, topCenter.b);
    pushVertex(b.x, topY, b.z, topBase.r * b.shade, topBase.g * b.shade, topBase.b * b.shade);
    pushVertex(a.x, topY, a.z, topBase.r * a.shade, topBase.g * a.shade, topBase.b * a.shade);
    // Bordo superiore leggermente più scuro.
    pushVertex(0, topY + 0.002, centerZ, topEdge.r, topEdge.g, topEdge.b);
    pushVertex(a.x, topY, a.z, topEdge.r * a.shade, topEdge.g * a.shade, topEdge.b * a.shade);
    pushVertex(b.x, topY, b.z, topEdge.r * b.shade, topEdge.g * b.shade, topEdge.b * b.shade);

    // Fascia laterale inclinata verso il basso (leggermente in dentro alla base).
    const inset = 0.94;
    const aBottomX = a.x * inset;
    const aBottomZ = centerZ + (a.z - centerZ) * inset;
    const bBottomX = b.x * inset;
    const bBottomZ = centerZ + (b.z - centerZ) * inset;
    const sa = sideBase.r * a.shade;
    const sb = sideBase.r * b.shade;
    pushVertex(a.x, topY, a.z, sa, sideBase.g * a.shade, sideBase.b * a.shade);
    pushVertex(b.x, topY, b.z, sb, sideBase.g * b.shade, sideBase.b * b.shade);
    pushVertex(
      bBottomX,
      bottomY,
      bBottomZ,
      sideBase.r * 0.82,
      sideBase.g * 0.82,
      sideBase.b * 0.82,
    );
    pushVertex(a.x, topY, a.z, sa, sideBase.g * a.shade, sideBase.b * a.shade);
    pushVertex(
      bBottomX,
      bottomY,
      bBottomZ,
      sideBase.r * 0.82,
      sideBase.g * 0.82,
      sideBase.b * 0.82,
    );
    pushVertex(
      aBottomX,
      bottomY,
      aBottomZ,
      sideBase.r * 0.82,
      sideBase.g * 0.82,
      sideBase.b * 0.82,
    );
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  return geometry;
}

function buildSignPost(writer: LandmarkWriter, site: LandmarkSite): void {
  const side = site.side;
  const x = writer.ax(SIGN.ahead);
  const rotation = { ry: -side * (Math.PI / 2) };
  // Palo dietro il pannello, infisso nel terreno.
  writer.box(LANDMARK_COLORS.woodDark, x, -0.14, SIGN.z + 0.06, 0.11, 2.04, 0.11);
  // Cornice del cartello e cappello terracotta.
  writer.boxC(
    LANDMARK_COLORS.cream,
    x,
    SIGN.centerY,
    SIGN.z,
    SIGN.width + 0.12,
    SIGN.height + 0.12,
    0.07,
    rotation,
  );
  writer.boxC(
    LANDMARK_COLORS.terracotta,
    x,
    SIGN.centerY + SIGN.height / 2 + 0.105,
    SIGN.z,
    SIGN.width + 0.2,
    0.075,
    0.1,
    rotation,
  );
}

// ---------------------------------------------------------------------------
// I cinque landmark
// ---------------------------------------------------------------------------

function addCypress(writer: LandmarkWriter, lx: number, lz: number, height: number): void {
  const base = writer.groundY(lx, lz) - 0.14;
  const trunk = 0.42;
  const lowerHeight = height * 0.62;
  const upperHeight = height * 0.52;
  writer.cyl(LANDMARK_COLORS.woodDark, lx, base, lz, 0.08, 0.12, trunk + 0.2, 5);
  writer.cyl(
    LANDMARK_COLORS.leafDeep,
    lx,
    base + trunk * 0.7,
    lz,
    height * 0.115,
    height * 0.155,
    lowerHeight,
    6,
  );
  writer.cyl(
    LANDMARK_COLORS.leafMid,
    lx,
    base + trunk * 0.7 + lowerHeight * 0.52,
    lz,
    0.04,
    height * 0.105,
    upperHeight,
    6,
  );
}

/** 00 · Inizio: arco d'ingresso sulla strada, cipressi e pietra miliare. */
function buildGate({ writer, site, spec }: BuildContext): void {
  // L'arco vive nella propria base, campionata sulla curva a `archLead`: così i
  // piloni restano fuori dall'asfalto anche quando la strada piega.
  const archFrame = site.archBase ?? site.base;
  const archOriginY = new THREE.Vector3().setFromMatrixPosition(archFrame).y;
  const arch = new LandmarkWriter(site, writer.terrain, archFrame, archOriginY);
  const pillarZ = 4.45;

  for (const z of [-pillarZ, pillarZ]) {
    arch.box(LANDMARK_COLORS.stoneDark, 0, -0.3, z, 1.24, 0.5, 1.24);
    arch.box(LANDMARK_COLORS.plaster, 0, 0.2, z, 0.8, 3.35, 0.8);
    arch.box(LANDMARK_COLORS.terracotta, 0, 1.56, z, 0.92, 0.2, 0.92);
    arch.box(LANDMARK_COLORS.stoneLight, 0, 3.55, z, 1.04, 0.24, 1.04);
    arch.ico(LANDMARK_COLORS.ochre, 0, 3.86, z, 0.09, 0);
  }

  // Trave superiore con coronamento terracotta a due gradoni.
  arch.box(LANDMARK_COLORS.plasterWarm, 0, 3.79, 0, 0.68, 0.46, 9.6);
  arch.box(LANDMARK_COLORS.terracotta, 0, 4.25, 0, 0.86, 0.13, 10.0);
  arch.box(LANDMARK_COLORS.terracottaDark, 0, 4.38, 0, 0.52, 0.14, 10.26);

  // Medaglioni tondi sui due fronti della trave (lato arrivo e lato uscita).
  for (const direction of [-1, 1]) {
    for (const [radius, color, offset] of [
      [0.27, LANDMARK_COLORS.terracotta, 0.36],
      [0.16, LANDMARK_COLORS.cream, 0.4],
    ] as const) {
      arch.cylC(color, direction * offset, 4.02, 0, radius, radius, 0.07, 12, { rz: Math.PI / 2 });
    }
  }

  // Palo e bandiera sul pilone lato piazzola.
  arch.flagPole(0, 3.79, pillarZ, spec.flag.y - 0.02);

  // Cipressi ai lati dell'arco: due prima della piazzola, il resto fuori lastra.
  addCypress(arch, arch.ax(-1.6), 6.5, 4.8);
  addCypress(arch, arch.ax(0.2), 7.1, 5.6);
  addCypress(arch, arch.ax(2.4), 9.1, 4.3);
  addCypress(arch, arch.ax(-1.0), -6.5, 5.0);
  addCypress(arch, arch.ax(2.0), -6.3, 5.8);
  addCypress(arch, arch.ax(4.2), -7.4, 4.4);

  // Pietra miliare all'ingresso della piazzola (davanti al prato, sul bordo lastra).
  const mileX = writer.ax(-3.3);
  writer.box(LANDMARK_COLORS.stone, mileX, PAD_TOP - 0.05, 4.62, 0.6, 0.72, 0.42);
  writer.box(LANDMARK_COLORS.terracotta, mileX, PAD_TOP + 0.67, 4.62, 0.68, 0.11, 0.5);
  writer.box(LANDMARK_COLORS.cream, mileX, PAD_TOP + 0.24, 4.4, 0.3, 0.2, 0.03);

  writer.matte.push(...arch.matte);
  writer.glass.push(...arch.glass);
}

/** 01 · Profilo: studio/officina con tetto salvia, grandi vetrate e comignolo. */
function buildStudio({ writer, spec }: BuildContext): void {
  const x = 0.2;
  const z = 6.15;
  const width = 4.6;
  const depth = 3.2;
  const baseY = PAD_TOP - 0.02;
  const plinthH = 0.36;
  const wallH = 2.3;
  const rise = 1.12;
  const wallTop = baseY + plinthH + wallH;
  const ridgeTop = wallTop + rise;
  const zFront = z - depth / 2;

  writer.box(LANDMARK_COLORS.stone, x, baseY - 0.04, z, width + 0.18, plinthH + 0.04, depth + 0.18);
  writer.gableBuilding({
    x,
    z,
    width,
    depth,
    baseY: baseY + plinthH,
    wallHeight: wallH,
    rise,
    wallColor: LANDMARK_COLORS.plaster,
    roofColor: LANDMARK_COLORS.sage,
    ridgeColor: LANDMARK_COLORS.sageDark,
    overhang: 0.3,
    thickness: 0.15,
  });

  // Comignolo sul versante posteriore.
  writer.box(LANDMARK_COLORS.stoneLight, x - 1.45, wallTop + 0.35, z + 0.62, 0.46, 1.05, 0.46);
  writer.box(LANDMARK_COLORS.terracotta, x - 1.45, wallTop + 1.4, z + 0.62, 0.6, 0.12, 0.6);

  // Vetrata dello studio.
  writer.frontWindow(
    x - 1.15,
    baseY + 1.72,
    zFront,
    1.72,
    1.16,
    LANDMARK_COLORS.cream,
    LANDMARK_COLORS.glassWall,
  );

  // Porta terracotta con gradino e pensilina salvia.
  const doorX = x + 1.28;
  writer.box(LANDMARK_COLORS.terracotta, doorX, PAD_TOP, zFront - 0.03, 0.9, 1.95, 0.09);
  writer.boxC(LANDMARK_COLORS.cream, doorX - 0.5, PAD_TOP + 1.0, zFront - 0.03, 0.1, 2.05, 0.13);
  writer.boxC(LANDMARK_COLORS.cream, doorX + 0.5, PAD_TOP + 1.0, zFront - 0.03, 0.1, 2.05, 0.13);
  writer.boxC(LANDMARK_COLORS.cream, doorX, PAD_TOP + 2.0, zFront - 0.03, 1.1, 0.1, 0.13);
  writer.boxC(LANDMARK_COLORS.ochre, doorX + 0.28, PAD_TOP + 1.02, zFront - 0.1, 0.07, 0.07, 0.07);
  writer.box(LANDMARK_COLORS.stoneLight, doorX, baseY - 0.03, zFront - 0.32, 1.2, 0.09, 0.48);
  writer.boxC(LANDMARK_COLORS.sageDark, doorX, PAD_TOP + 2.22, zFront - 0.34, 1.4, 0.09, 0.72, {
    rx: -0.12,
  });
  writer.boxC(
    LANDMARK_COLORS.woodDark,
    doorX - 0.58,
    PAD_TOP + 2.08,
    zFront - 0.16,
    0.07,
    0.07,
    0.5,
    {
      rx: -0.5,
    },
  );
  writer.boxC(
    LANDMARK_COLORS.woodDark,
    doorX + 0.58,
    PAD_TOP + 2.08,
    zFront - 0.16,
    0.07,
    0.07,
    0.5,
    {
      rx: -0.5,
    },
  );

  // Oblò sulle testate del sottotetto.
  const gableY = wallTop + rise * 0.36;
  writer.roundWindow(
    x - width / 2 - 0.01,
    gableY,
    z,
    -1,
    0.26,
    LANDMARK_COLORS.cream,
    LANDMARK_COLORS.glassRoof,
  );
  writer.roundWindow(
    x + width / 2 + 0.01,
    gableY,
    z,
    1,
    0.26,
    LANDMARK_COLORS.cream,
    LANDMARK_COLORS.glassRoof,
  );

  // Vasi con arbusti ai lati della facciata.
  for (const [potX, foliage, leaf] of [
    [x - 1.65, 0.36, LANDMARK_COLORS.leafMid],
    [x + 1.55, 0.34, LANDMARK_COLORS.leafLight],
  ] as const) {
    const potZ = zFront - 0.3;
    writer.cyl(LANDMARK_COLORS.terracotta, potX, PAD_TOP - 0.02, potZ, 0.27, 0.21, 0.42, 8);
    writer.ico(leaf, potX, PAD_TOP + 0.62, potZ, foliage, 0, [1, 1.08, 1]);
  }

  // Palo e bandiera sul colmo.
  writer.flagPole(spec.flag.x, ridgeTop - 0.1, spec.flag.z, spec.flag.y - 0.02);
}

/** 02 · Esperienze: deposito con tetto ocra, baia aperta, casse e targhe temporali in facciata. */
function buildDepot({ writer, spec }: BuildContext): void {
  const x = 0.1;
  const z = 6.15;
  const width = 5.2;
  const depth = 3.3;
  const baseY = PAD_TOP - 0.02;
  const plinthH = 0.32;
  const wallH = 2.25;
  const rise = 1.0;
  const wallTop = baseY + plinthH + wallH;
  const ridgeTop = wallTop + rise;
  const zFront = z - depth / 2;

  writer.box(LANDMARK_COLORS.stone, x, baseY - 0.04, z, width + 0.18, plinthH + 0.04, depth + 0.18);
  writer.gableBuilding({
    x,
    z,
    width,
    depth,
    baseY: baseY + plinthH,
    wallHeight: wallH,
    rise,
    wallColor: LANDMARK_COLORS.plasterWarm,
    roofColor: LANDMARK_COLORS.ochre,
    ridgeColor: LANDMARK_COLORS.ochreDark,
    overhang: 0.3,
    thickness: 0.16,
  });

  // Baia aperta con fondo scuro, montanti e saracinesca avvolta.
  const bayX = x - 1.35;
  const bayW = 1.95;
  writer.boxC(LANDMARK_COLORS.ink, bayX, baseY + 0.33 + 0.98, zFront - 0.015, bayW, 1.96, 0.07);
  writer.box(
    LANDMARK_COLORS.woodDark,
    bayX - bayW / 2 - 0.08,
    baseY + 0.3,
    zFront - 0.06,
    0.16,
    2.05,
    0.18,
  );
  writer.box(
    LANDMARK_COLORS.woodDark,
    bayX + bayW / 2 + 0.08,
    baseY + 0.3,
    zFront - 0.06,
    0.16,
    2.05,
    0.18,
  );
  writer.box(LANDMARK_COLORS.woodDark, bayX, baseY + 2.26, zFront - 0.07, bayW + 0.4, 0.17, 0.2);
  writer.box(
    LANDMARK_COLORS.ochreLight,
    bayX,
    baseY + 2.43,
    zFront - 0.13,
    bayW + 0.15,
    0.24,
    0.24,
  );
  writer.boxC(
    LANDMARK_COLORS.ochreDark,
    bayX,
    baseY + 2.55,
    zFront - 0.14,
    bayW + 0.17,
    0.045,
    0.26,
  );

  // Casse impilate sulla soglia della baia.
  const crates: Array<[number, number, number, number, number, number, number]> = [
    [bayX - 0.55, PAD_TOP - 0.02, zFront - 0.1, 0.6, 0.58, 0.5, LANDMARK_COLORS.woodLight],
    [bayX + 0.14, PAD_TOP - 0.02, zFront - 0.16, 0.5, 0.46, 0.46, LANDMARK_COLORS.ochre],
    [bayX - 0.53, PAD_TOP + 0.56, zFront - 0.1, 0.46, 0.42, 0.44, LANDMARK_COLORS.cream],
    [bayX + 0.69, PAD_TOP - 0.02, zFront - 0.11, 0.46, 0.64, 0.46, LANDMARK_COLORS.cream],
  ];
  for (const [cx, cy, cz, cw, ch, cd, color] of crates) {
    writer.box(color, cx, cy, cz, cw, ch, cd, { ry: (cx - bayX) * 0.1 });
    writer.boxC(
      color === LANDMARK_COLORS.woodLight ? LANDMARK_COLORS.ochre : LANDMARK_COLORS.terracotta,
      cx,
      cy + ch * 0.72,
      cz - cd / 2 - 0.008,
      cw * 0.96,
      0.08,
      0.03,
      { ry: (cx - bayX) * 0.1 },
    );
  }

  // Targhe temporali: colonna di quattro targhe chiare con testata e borchia ocra.
  const plaqueX = x + 0.42;
  for (let index = 0; index < 4; index += 1) {
    const cy = baseY + 0.7 + index * 0.42;
    writer.boxC(LANDMARK_COLORS.cream, plaqueX, cy, zFront - 0.05, 0.62, 0.34, 0.08);
    writer.boxC(LANDMARK_COLORS.ochre, plaqueX, cy + 0.11, zFront - 0.055, 0.62, 0.09, 0.09);
    writer.cylC(
      index % 2 === 0 ? LANDMARK_COLORS.terracotta : LANDMARK_COLORS.ochreDark,
      plaqueX,
      cy - 0.04,
      zFront - 0.1,
      0.06,
      0.06,
      0.035,
      8,
      { rx: Math.PI / 2 },
    );
  }

  // Porta scorrevole in legno con binario ocra.
  const doorX = x + 1.55;
  writer.boxC(LANDMARK_COLORS.wood, doorX, PAD_TOP + 1.02, zFront - 0.05, 1.12, 1.98, 0.09);
  writer.boxC(LANDMARK_COLORS.ochreDark, doorX, PAD_TOP + 2.1, zFront - 0.08, 1.45, 0.11, 0.15);
  writer.boxC(LANDMARK_COLORS.ochre, doorX - 0.4, PAD_TOP + 1.0, zFront - 0.1, 0.06, 1.86, 0.04);
  writer.boxC(LANDMARK_COLORS.ochre, doorX + 0.4, PAD_TOP + 1.0, zFront - 0.1, 0.06, 1.86, 0.04);
  writer.boxC(LANDMARK_COLORS.ink, doorX - 0.4, PAD_TOP + 1.0, zFront - 0.14, 0.09, 0.16, 0.05);

  // Oblò sulle testate.
  const gableY = wallTop + rise * 0.34;
  writer.roundWindow(
    x - width / 2 - 0.01,
    gableY,
    z,
    -1,
    0.23,
    LANDMARK_COLORS.cream,
    LANDMARK_COLORS.glassRoof,
  );
  writer.roundWindow(
    x + width / 2 + 0.01,
    gableY,
    z,
    1,
    0.23,
    LANDMARK_COLORS.cream,
    LANDMARK_COLORS.glassRoof,
  );

  // Palo e bandiera sul colmo.
  writer.flagPole(spec.flag.x, ridgeTop - 0.1, spec.flag.z, spec.flag.y - 0.02);
}

/** 03 · Progetti: serra/padiglione con intelaiatura terracotta, vetri e fioriere. */
function buildPavilion({ writer, spec }: BuildContext): void {
  const x = 0.1;
  const z = 6.1;
  const width = 4.3;
  const depth = 3.1;
  const xL = x - width / 2;
  const xR = x + width / 2;
  const zF = z - depth / 2;
  const zB = z + depth / 2;
  const floorY = PAD_TOP + 0.28;
  const wallH = 2.05;
  const eaveY = floorY + wallH;
  const rise = 1.05;
  const ridgeY = eaveY + rise;
  const overhang = 0.2;
  const halfDepth = depth / 2 + overhang;
  const drop = ridgeY - (eaveY - 0.04);
  const angle = Math.atan2(drop, halfDepth);
  const slopeLength = Math.hypot(halfDepth, drop);
  const roofMidY = (eaveY - 0.04 + ridgeY) / 2 + 0.02;

  // Basamento in pietra.
  writer.box(LANDMARK_COLORS.stone, x, PAD_TOP - 0.08, z, width + 0.34, 0.36, depth + 0.34);
  writer.box(LANDMARK_COLORS.stoneLight, x, PAD_TOP + 0.24, zF - 0.18, 1.5, 0.08, 0.42);

  // Montanti terracotta.
  const post = 0.16;
  for (const px of [xL, xR]) {
    for (const pz of [zF, zB]) {
      writer.box(LANDMARK_COLORS.terracotta, px, floorY, pz, post, wallH, post);
    }
  }
  for (const px of [x - 0.52, x + 0.52]) {
    writer.box(LANDMARK_COLORS.terracotta, px, floorY, zF, 0.13, wallH, 0.13);
  }

  // Travi di bordo e architravi.
  writer.box(LANDMARK_COLORS.terracotta, x, eaveY - 0.06, zF, width + 0.16, 0.14, 0.14);
  writer.box(LANDMARK_COLORS.terracotta, x, eaveY - 0.06, zB, width + 0.16, 0.14, 0.14);
  writer.box(LANDMARK_COLORS.terracotta, xL, eaveY - 0.06, z, 0.14, 0.14, depth + 0.16);
  writer.box(LANDMARK_COLORS.terracotta, xR, eaveY - 0.06, z, 0.14, 0.14, depth + 0.16);
  writer.box(LANDMARK_COLORS.terracottaDark, x, floorY - 0.02, zF, width + 0.16, 0.12, 0.12);
  writer.box(LANDMARK_COLORS.terracottaDark, x, floorY - 0.02, zB, width + 0.16, 0.12, 0.12);

  // Vetrate (bucket glass, tinte diverse per pareti e falde).
  const paneH = wallH - 0.14;
  const paneCy = floorY + 0.04 + paneH / 2;
  const sidePaneW = (width - 0.24 - 1.04 - 0.14) / 2;
  writer.boxC(
    LANDMARK_COLORS.glassWall,
    x - 0.52 - 0.06 - sidePaneW / 2,
    paneCy,
    zF,
    sidePaneW,
    paneH,
    0.05,
    {},
    'glass',
  );
  writer.boxC(
    LANDMARK_COLORS.glassWall,
    x + 0.52 + 0.06 + sidePaneW / 2,
    paneCy,
    zF,
    sidePaneW,
    paneH,
    0.05,
    {},
    'glass',
  );
  writer.boxC(LANDMARK_COLORS.glassWall, x, floorY + 1.71, zF, 1.02, 0.46, 0.05, {}, 'glass');
  writer.boxC(LANDMARK_COLORS.glassWall, x, floorY + 0.72, zF + 0.02, 0.9, 1.36, 0.05, {}, 'glass');
  writer.boxC(LANDMARK_COLORS.glassWall, x, paneCy, zB, width - 0.24, paneH, 0.05, {}, 'glass');
  writer.boxC(LANDMARK_COLORS.glassWall, xL, paneCy, z, 0.05, paneH, depth - 0.24, {}, 'glass');
  writer.boxC(LANDMARK_COLORS.glassWall, xR, paneCy, z, 0.05, paneH, depth - 0.24, {}, 'glass');

  // Falde vetrate.
  writer.boxC(
    LANDMARK_COLORS.glassRoof,
    x,
    roofMidY,
    z - halfDepth / 2,
    width + 0.12,
    0.06,
    slopeLength,
    {
      rx: -angle,
    },
    'glass',
  );
  writer.boxC(
    LANDMARK_COLORS.glassRoof,
    x,
    roofMidY,
    z + halfDepth / 2,
    width + 0.12,
    0.06,
    slopeLength,
    {
      rx: angle,
    },
    'glass',
  );

  // Trave di colmo, puntoni inclinati e travi di gronda terracotta.
  writer.boxC(LANDMARK_COLORS.terracotta, x, ridgeY + 0.04, z, width + 0.5, 0.16, 0.17);
  const normalY = Math.cos(angle);
  const normalZ = Math.sin(angle);
  const rafterX = [xL, x, xR];
  for (const rx of rafterX) {
    writer.boxC(
      LANDMARK_COLORS.terracotta,
      rx,
      roofMidY + normalY * 0.11,
      z - halfDepth / 2 - normalZ * 0.11,
      0.11,
      0.09,
      slopeLength + 0.04,
      { rx: -angle },
    );
    writer.boxC(
      LANDMARK_COLORS.terracotta,
      rx,
      roofMidY + normalY * 0.11,
      z + halfDepth / 2 + normalZ * 0.11,
      0.11,
      0.09,
      slopeLength + 0.04,
      { rx: angle },
    );
  }
  writer.boxC(
    LANDMARK_COLORS.terracotta,
    x,
    eaveY + 0.02,
    z - halfDepth + 0.04,
    width + 0.2,
    0.15,
    0.16,
  );
  writer.boxC(
    LANDMARK_COLORS.terracotta,
    x,
    eaveY + 0.02,
    z + halfDepth - 0.04,
    width + 0.2,
    0.15,
    0.16,
  );

  // Maniglia e cornice della porta a vetri.
  writer.boxC(LANDMARK_COLORS.terracotta, x - 0.5, floorY + 1.0, zF - 0.01, 0.07, 1.9, 0.1);
  writer.boxC(LANDMARK_COLORS.terracotta, x + 0.5, floorY + 1.0, zF - 0.01, 0.07, 1.9, 0.1);
  writer.boxC(LANDMARK_COLORS.ochre, x + 0.34, floorY + 0.95, zF - 0.06, 0.07, 0.24, 0.07);

  // Fioriere terracotta con arbusti.
  for (const [planterX, leaf, blobScale] of [
    [x - 1.55, LANDMARK_COLORS.leafMid, 0.36],
    [x + 1.3, LANDMARK_COLORS.leafLight, 0.34],
  ] as const) {
    const planterZ = zF - 0.24;
    writer.box(LANDMARK_COLORS.terracotta, planterX, PAD_TOP - 0.02, planterZ, 0.86, 0.42, 0.48);
    writer.boxC(
      LANDMARK_COLORS.terracottaDark,
      planterX,
      PAD_TOP + 0.4,
      planterZ,
      0.94,
      0.08,
      0.56,
    );
    writer.ico(leaf, planterX - 0.18, PAD_TOP + 0.7, planterZ, blobScale, 0, [1, 1.05, 1]);
    writer.ico(leaf, planterX + 0.2, PAD_TOP + 0.62, planterZ + 0.04, blobScale * 0.78, 0);
  }

  // Palo e bandiera sul colmo.
  writer.flagPole(spec.flag.x, ridgeY - 0.08, spec.flag.z, spec.flag.y - 0.02);
}

/** 04 · Contatti: belvedere in legno con pergola, cannocchiale, cassetta postale e bandiera. */
function buildLookout({ writer, spec }: BuildContext): void {
  const x = 0.1;
  const z = 5.95;
  const width = 3.7;
  const depth = 2.8;
  const deckTop = PAD_TOP + 0.42;
  const deckThickness = 0.15;
  const zFront = z - depth / 2;
  const zBack = z + depth / 2;
  const xL = x - width / 2;
  const xR = x + width / 2;

  // Pedana a doghe.
  const plankColors = [LANDMARK_COLORS.woodLight, LANDMARK_COLORS.wood, LANDMARK_COLORS.woodLight];
  const plankDepth = (depth - 0.05) / 3;
  for (let index = 0; index < 3; index += 1) {
    const pz = zFront + plankDepth / 2 + index * (plankDepth + 0.025);
    writer.box(
      plankColors[index] ?? LANDMARK_COLORS.wood,
      x,
      deckTop - deckThickness,
      pz,
      width,
      deckThickness,
      plankDepth,
    );
  }
  // Appoggi in pietra sotto la pedana.
  for (const px of [xL + 0.18, x, xR - 0.18]) {
    for (const pz of [zFront + 0.2, zBack - 0.2]) {
      writer.box(
        LANDMARK_COLORS.stoneDark,
        px,
        PAD_TOP - 0.04,
        pz,
        0.24,
        deckTop - deckThickness - PAD_TOP + 0.04,
        0.24,
      );
    }
  }
  // Gradini in pietra verso la strada.
  writer.box(LANDMARK_COLORS.stone, x, PAD_TOP - 0.03, zFront - 0.42, 1.5, 0.17, 0.44);
  writer.box(LANDMARK_COLORS.stoneLight, x, PAD_TOP - 0.03, zFront - 0.2, 1.42, 0.31, 0.42);

  // Ringhiere: montanti scuri, corrimano crema e fascia intermedia.
  const railTop = deckTop + 0.88;
  const railMid = deckTop + 0.48;
  const postY = deckTop;
  const railSegments: Array<[number, number, number, number]> = [
    // [x1, z1, x2, z2]
    [xL, zFront + 0.12, xL, zBack - 0.08],
    [xR, zFront + 0.12, xR, zBack - 0.08],
    [xL, zBack - 0.08, xR, zBack - 0.08],
    [xL, zFront + 0.12, x - 0.72, zFront + 0.12],
    [x + 0.72, zFront + 0.12, xR, zFront + 0.12],
  ];
  const postPositions: Array<[number, number]> = [
    [xL, zFront + 0.12],
    [xL, z],
    [xL, zBack - 0.08],
    [xR, zFront + 0.12],
    [xR, z],
    [xR, zBack - 0.08],
    [x, zBack - 0.08],
    [x - 0.72, zFront + 0.12],
    [x + 0.72, zFront + 0.12],
  ];
  for (const [px, pz] of postPositions) {
    writer.box(LANDMARK_COLORS.woodDark, px, postY, pz, 0.09, 0.86, 0.09);
  }
  for (const [x1, z1, x2, z2] of railSegments) {
    const cx = (x1 + x2) / 2;
    const cz = (z1 + z2) / 2;
    const alongX = Math.abs(x2 - x1) >= Math.abs(z2 - z1);
    const length = Math.hypot(x2 - x1, z2 - z1);
    writer.boxC(
      LANDMARK_COLORS.cream,
      cx,
      railTop,
      cz,
      alongX ? length : 0.085,
      0.085,
      alongX ? 0.085 : length,
    );
    writer.boxC(
      LANDMARK_COLORS.woodDark,
      cx,
      railMid,
      cz,
      alongX ? length : 0.07,
      0.07,
      alongX ? 0.07 : length,
    );
  }

  // Pergola: quattro montanti, due travi e tre listelli chiari.
  for (const px of [xL + 0.2, xR - 0.2]) {
    for (const pz of [zFront + 0.18, zBack - 0.18]) {
      writer.box(LANDMARK_COLORS.woodDark, px, deckTop, pz, 0.11, 1.86, 0.11);
    }
  }
  writer.boxC(LANDMARK_COLORS.woodDark, xL + 0.2, deckTop + 1.9, z, 0.13, 0.13, depth + 0.16);
  writer.boxC(LANDMARK_COLORS.woodDark, xR - 0.2, deckTop + 1.9, z, 0.13, 0.13, depth + 0.16);
  for (const sz of [zFront + 0.12, z, zBack - 0.12]) {
    writer.boxC(LANDMARK_COLORS.cream, x, deckTop + 2.02, sz, width + 0.34, 0.09, 0.12);
  }

  // Panca rivolta verso il panorama.
  const benchX = x;
  const benchZ = z + 0.42;
  writer.boxC(LANDMARK_COLORS.woodLight, benchX, deckTop + 0.43, benchZ, 1.7, 0.09, 0.46);
  writer.boxC(LANDMARK_COLORS.cream, benchX, deckTop + 0.78, benchZ + 0.22, 1.7, 0.48, 0.08, {
    rx: -0.12,
  });
  for (const px of [benchX - 0.72, benchX + 0.72]) {
    writer.box(LANDMARK_COLORS.woodDark, px, deckTop, benchZ, 0.09, 0.42, 0.42);
    writer.box(LANDMARK_COLORS.woodDark, px, deckTop, benchZ + 0.23, 0.08, 0.82, 0.08);
  }

  // Cannocchiale ocra rivolto verso il paesaggio.
  const scopeX = xL + 0.82;
  const scopeZ = zFront + 0.42;
  writer.cyl(LANDMARK_COLORS.ink, scopeX, deckTop, scopeZ, 0.04, 0.07, 0.8, 6);
  writer.ico(LANDMARK_COLORS.ochre, scopeX, deckTop + 0.84, scopeZ, 0.085, 0);
  writer.cylC(LANDMARK_COLORS.ochre, scopeX, deckTop + 0.92, scopeZ + 0.12, 0.075, 0.095, 0.7, 8, {
    rx: 1.12,
  });
  writer.cylC(
    LANDMARK_COLORS.ink,
    scopeX,
    deckTop + 0.92 + 0.33,
    scopeZ + 0.12 - 0.31,
    0.085,
    0.085,
    0.1,
    8,
    {
      rx: 1.12,
    },
  );

  // Cassetta postale su palo: corpo blu-verde, tetto terracotta, placca crema.
  const boxX = 2.55;
  const boxZ = 4.75;
  writer.box(LANDMARK_COLORS.woodDark, boxX, PAD_TOP - 0.04, boxZ, 0.13, 1.15, 0.13);
  writer.box(LANDMARK_COLORS.skyInk, boxX, PAD_TOP + 1.08, boxZ, 0.52, 0.46, 0.38);
  writer.box(LANDMARK_COLORS.terracotta, boxX, PAD_TOP + 1.54, boxZ, 0.6, 0.1, 0.46);
  writer.box(LANDMARK_COLORS.cream, boxX, PAD_TOP + 1.22, boxZ - 0.215, 0.3, 0.2, 0.03);
  writer.box(LANDMARK_COLORS.terracotta, boxX + 0.3, PAD_TOP + 1.36, boxZ + 0.02, 0.05, 0.2, 0.12);

  // Palo della bandiera dietro la pedana.
  const poleX = spec.flag.x;
  const poleZ = spec.flag.z;
  const poleBottom = PAD_TOP - 0.06;
  const poleTop = spec.flag.y - 0.02;
  writer.cyl(
    LANDMARK_COLORS.woodDark,
    poleX,
    poleBottom,
    poleZ,
    0.04,
    0.065,
    poleTop - poleBottom,
    5,
  );
  writer.ico(LANDMARK_COLORS.ochre, poleX, spec.flag.y + 0.04, poleZ, 0.08, 0);
}

// ---------------------------------------------------------------------------
// Cartelli: atlante canvas locale (solo segnaletica secondaria)
// ---------------------------------------------------------------------------

interface SignAtlas {
  readonly texture: THREE.CanvasTexture | null;
}

function drawSignCell(
  context: CanvasRenderingContext2D,
  index: number,
  kind: LandmarkKind,
  cellWidth: number,
  cellHeight: number,
  row: number,
): void {
  const y = row * cellHeight;
  context.fillStyle = '#f8f1e3';
  context.fillRect(0, y, cellWidth, cellHeight);

  context.fillStyle = `#${SIGN_ACCENTS[kind].toString(16).padStart(6, '0')}`;
  context.fillRect(0, y, 12, cellHeight);

  context.strokeStyle = 'rgba(32, 48, 42, 0.24)';
  context.lineWidth = 2;
  context.strokeRect(1, y + 1, cellWidth - 2, cellHeight - 2);

  context.fillStyle = '#20302a';
  context.textBaseline = 'middle';
  context.font = '600 36px Georgia, "Times New Roman", serif';
  context.fillText(String(index).padStart(2, '0'), 26, y + cellHeight / 2 + 1);

  context.fillStyle = '#59665f';
  context.font = '700 15px "Trebuchet MS", "Segoe UI", sans-serif';
  context.fillText(LANDMARK_SIGN_LABELS[kind], 92, y + cellHeight / 2 + 1);

  context.fillStyle = `#${SIGN_ACCENTS[kind].toString(16).padStart(6, '0')}`;
  context.fillRect(92, y + cellHeight - 18, 26, 3);
}

function createSignAtlas(scope: ResourceScope): SignAtlas {
  if (typeof document === 'undefined') {
    return { texture: null };
  }
  try {
    const rows = KIND_ORDER.length;
    const canvas = document.createElement('canvas');
    canvas.width = SIGN.cellWidthPx;
    canvas.height = SIGN.cellHeightPx * rows;
    const context = canvas.getContext('2d');
    if (!context) {
      return { texture: null };
    }
    KIND_ORDER.forEach((kind, row) => {
      drawSignCell(context, row, kind, SIGN.cellWidthPx, SIGN.cellHeightPx, row);
    });
    const texture = scope.add(new THREE.CanvasTexture(canvas));
    texture.name = 'sign-atlas';
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;
    texture.needsUpdate = true;
    return { texture };
  } catch {
    return { texture: null };
  }
}

// ---------------------------------------------------------------------------
// Bandiere animate dal vento
// ---------------------------------------------------------------------------

const WIND_ALONG = new THREE.Vector3(0.84, 0, 0.54).normalize();
const WIND_PERP = new THREE.Vector3(-WIND_ALONG.z, 0, WIND_ALONG.x);

interface FlagRuntime {
  /** Indice del primo vertice della bandiera nell'attributo posizione fuso. */
  readonly vertexOffset: number;
  readonly waveFactors: Float32Array;
  readonly basePositions: Float32Array;
  readonly phases: Float32Array;
  readonly vertexCount: number;
}

function createFlagGeometry(sites: readonly LandmarkSite[]): {
  geometry: THREE.BufferGeometry;
  position: THREE.BufferAttribute;
  runtimes: FlagRuntime[];
  flagCount: number;
} {
  const cols = 6;
  const rows = 2;
  const length = 0.98;
  const height = 0.48;
  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const runtimes: FlagRuntime[] = [];
  let baseVertex = 0;

  sites.forEach((site, flagIndex) => {
    const anchor = site.flag.anchor;
    const tint = colorOf(site.flag.color);
    const phase = flagIndex * 1.73;
    const vertices = (cols + 1) * (rows + 1);
    const waveFactors = new Float32Array(vertices);
    const basePositions = new Float32Array(vertices * 3);
    const phases = new Float32Array(vertices);
    let local = 0;

    for (let row = 0; row <= rows; row += 1) {
      const v = row / rows;
      const shade = 1 - v * 0.16;
      for (let col = 0; col <= cols; col += 1) {
        const w = col / cols;
        const px = anchor.x + WIND_ALONG.x * w * length;
        const py = anchor.y - v * height;
        const pz = anchor.z + WIND_ALONG.z * w * length;
        positions.push(px, py, pz);
        colors.push(tint.r * shade, tint.g * shade, tint.b * shade);
        basePositions[local * 3] = px;
        basePositions[local * 3 + 1] = py;
        basePositions[local * 3 + 2] = pz;
        waveFactors[local] = w;
        phases[local] = phase + v * 0.4;
        local += 1;
      }
    }

    for (let row = 0; row < rows; row += 1) {
      for (let col = 0; col < cols; col += 1) {
        const a = baseVertex + row * (cols + 1) + col;
        const b = a + 1;
        const c = a + cols + 1;
        const d = c + 1;
        indices.push(a, c, b, b, c, d);
      }
    }

    runtimes.push({
      vertexOffset: baseVertex,
      waveFactors,
      basePositions,
      phases,
      vertexCount: vertices,
    });
    baseVertex += vertices;
  });

  const geometry = new THREE.BufferGeometry();
  const position = new THREE.Float32BufferAttribute(positions, 3);
  position.setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('position', position);
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return { geometry, position, runtimes, flagCount: runtimes.length };
}

function applyFlagWind(
  positionAttribute: THREE.BufferAttribute,
  runtimes: readonly FlagRuntime[],
  time: number,
): void {
  const array = positionAttribute.array as Float32Array;
  for (const runtime of runtimes) {
    const { vertexOffset, waveFactors, basePositions, phases, vertexCount } = runtime;
    for (let index = 0; index < vertexCount; index += 1) {
      const w = waveFactors[index] ?? 0;
      const phase = phases[index] ?? 0;
      const swing = Math.sin(time * 3.1 + phase + w * 4.6);
      const flutter = Math.sin(time * 4.4 + phase * 1.7 + w * 6.4);
      const lift = Math.sin(time * 3.6 + phase + w * 5.2);
      const alongOffset = 0.15 * w * swing;
      const perpOffset = 0.11 * w * flutter;
      const upOffset = -0.045 * w * lift;
      const source = index * 3;
      const offset = (vertexOffset + index) * 3;
      array[offset] =
        (basePositions[source] ?? 0) + WIND_ALONG.x * alongOffset + WIND_PERP.x * perpOffset;
      array[offset + 1] = (basePositions[source + 1] ?? 0) + upOffset;
      array[offset + 2] =
        (basePositions[source + 2] ?? 0) + WIND_ALONG.z * alongOffset + WIND_PERP.z * perpOffset;
    }
  }
  positionAttribute.needsUpdate = true;
}

// ---------------------------------------------------------------------------
// Creazione del gruppo landmark
// ---------------------------------------------------------------------------

export interface LandmarksSystem {
  readonly group: THREE.Group;
  readonly siteCount: number;
  readonly padCount: number;
  readonly signCount: number;
  readonly flagCount: number;
  /** Aggiorna la deformazione delle bandiere (solo mentre l'ambient è sveglio). */
  setWind(time: number): void;
  resetWind(): void;
}

export interface CreateLandmarksOptions {
  readonly route: JourneyRoute;
  readonly plan: LandmarkPlan;
  readonly terrain: TerrainSurface;
  readonly scope: ResourceScope;
}

export function createLandmarks(options: CreateLandmarksOptions): LandmarksSystem {
  const { plan, terrain, scope } = options;
  const matteParts: THREE.BufferGeometry[] = [];
  const glassParts: THREE.BufferGeometry[] = [];
  const signParts: THREE.BufferGeometry[] = [];

  for (const site of plan.sites) {
    const writer = new LandmarkWriter(site, terrain);
    // Lastra della piazzola (geometria già colorata per vertice).
    writer.matte.push(bakeGeometry(buildPadGeometry(site), null, site.base));
    // Cartello: palo, cornice e cappello nel bucket matte.
    buildSignPost(writer, site);
    // Landmark della tappa.
    const spec = LANDMARK_REGISTRY[site.landmark] ?? LANDMARK_REGISTRY.gate;
    spec.build({ writer, site, spec });

    matteParts.push(...writer.matte);
    glassParts.push(...writer.glass);

    // Pannello del cartello rivolto verso il camper in arrivo.
    const row = Math.max(0, KIND_ORDER.indexOf(site.landmark));
    const rows = KIND_ORDER.length;
    const plane = new THREE.PlaneGeometry(SIGN.width, SIGN.height);
    const uv = plane.attributes.uv;
    if (uv) {
      const vMin = 1 - (row + 1) / rows;
      const vMax = 1 - row / rows;
      for (let index = 0; index < uv.count; index += 1) {
        uv.setY(index, vMin + uv.getY(index) * (vMax - vMin));
      }
      uv.needsUpdate = true;
    }
    const nonIndexedPlane = plane.index ? plane.toNonIndexed() : plane;
    if (nonIndexedPlane !== plane) {
      plane.dispose();
    }
    const planeMatrix = site.sign.basis.clone();
    planeMatrix.multiply(composeMatrix(0, 0, 0.05));
    nonIndexedPlane.applyMatrix4(planeMatrix);
    signParts.push(nonIndexedPlane);
  }

  const group = new THREE.Group();
  group.name = 'landmarks';

  const matteMaterial = scope.add(
    new THREE.MeshStandardMaterial({
      name: 'landmarks-matte',
      color: 0xffffff,
      vertexColors: true,
      roughness: 0.88,
      metalness: 0,
      flatShading: true,
    }),
  );
  const glassMaterial = scope.add(
    new THREE.MeshStandardMaterial({
      name: 'landmarks-glass',
      color: 0xffffff,
      vertexColors: true,
      roughness: 0.24,
      metalness: 0.06,
    }),
  );

  const matteMerged = mergeGeometries(matteParts, false);
  for (const part of matteParts) {
    part.dispose();
  }
  if (!matteMerged) {
    throw new Error('Impossibile fondere le geometrie dei landmark.');
  }
  const matteGeometry = scope.add(matteMerged);
  const matteMesh = new THREE.Mesh(matteGeometry, matteMaterial);
  matteMesh.name = 'landmarks-static';
  matteMesh.castShadow = true;
  matteMesh.receiveShadow = true;
  group.add(matteMesh);

  if (glassParts.length > 0) {
    const glassMerged = mergeGeometries(glassParts, false);
    for (const part of glassParts) {
      part.dispose();
    }
    if (glassMerged) {
      const glassGeometry = scope.add(glassMerged);
      const glassMesh = new THREE.Mesh(glassGeometry, glassMaterial);
      glassMesh.name = 'landmarks-glass';
      glassMesh.castShadow = false;
      glassMesh.receiveShadow = false;
      group.add(glassMesh);
    }
  }

  // Cartelli con atlante canvas locale (fallback tinta unita senza DOM).
  const atlas = createSignAtlas(scope);
  const signMaterial = scope.add(
    new THREE.MeshStandardMaterial({
      name: 'landmark-signs',
      map: atlas.texture,
      color: atlas.texture ? 0xffffff : LANDMARK_COLORS.cream,
      roughness: 0.86,
      metalness: 0,
    }),
  );
  let signsMesh: THREE.Mesh | null = null;
  if (signParts.length > 0) {
    const merged = mergeGeometries(signParts, false);
    for (const part of signParts) {
      part.dispose();
    }
    if (merged) {
      const signGeometry = scope.add(merged);
      signsMesh = new THREE.Mesh(signGeometry, signMaterial);
      signsMesh.name = 'landmark-signs';
      signsMesh.castShadow = false;
      signsMesh.receiveShadow = false;
      group.add(signsMesh);
    }
  }

  // Bandiere animate.
  const flags = createFlagGeometry(plan.sites);
  const flagMaterial = scope.add(
    new THREE.MeshStandardMaterial({
      name: 'landmark-flags',
      color: 0xffffff,
      vertexColors: true,
      roughness: 0.92,
      metalness: 0,
      side: THREE.DoubleSide,
      flatShading: true,
    }),
  );
  const flagGeometry = scope.add(flags.geometry);
  const flagMesh = new THREE.Mesh(flagGeometry, flagMaterial);
  flagMesh.name = 'landmark-flags';
  flagMesh.castShadow = false;
  flagMesh.receiveShadow = false;
  flagMesh.frustumCulled = false;
  group.add(flagMesh);

  const flagPosition = flags.position;
  let windTime = Number.NaN;
  const setWind = (time: number): void => {
    const safeTime = Number.isFinite(time) ? time : 0;
    if (safeTime === windTime) {
      return;
    }
    windTime = safeTime;
    applyFlagWind(flagPosition, flags.runtimes, safeTime);
  };
  setWind(0);

  return {
    group,
    siteCount: plan.sites.length,
    padCount: plan.pads.length,
    signCount: signsMesh ? plan.sites.length : 0,
    flagCount: flags.flagCount,
    setWind,
    resetWind(): void {
      setWind(0);
    },
  };
}
