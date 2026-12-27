import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { stops } from '@/content/journey';
import type { JourneyStop } from '@/content/types';
import { createWorld } from '@/scene/createWorld';
import { createMaterials } from '@/scene/materials';
import { QUALITY_PROFILES, type QualityProfile, type QualityTier } from '@/scene/quality';
import { ResourceScope } from '@/scene/resources';
import { buildRoute, type JourneyRoute } from '@/scene/route';
import { AMBIENT, createAmbient } from '@/scene/world/ambient';
import {
  createLandmarks,
  LANDMARK_COLORS,
  LANDMARK_REGISTRY,
  LANDMARK_SIGN_LABELS,
  PAD,
  PAD_CENTER_Z,
  planLandmarks,
  SIGN,
  siteLocalToWorld,
} from '@/scene/world/landmarks';
import {
  ROAD,
  ROAD_BED_DROP,
  ROAD_CORRIDOR_HALF_WIDTH,
  ROAD_HALF_WIDTH,
  createRoad,
} from '@/scene/world/road';
import { SCATTER, SCATTER_BUDGETS, createScatter } from '@/scene/world/scatter';
import { createTerrain, nearestRoadPoint, sampleTerrainHeight } from '@/scene/world/terrain';

const route = buildRoute(stops);
const STEP = 1 / 60;

function createTemporaryStop(): JourneyStop {
  return {
    id: 'temporary-stop',
    kind: 'experience',
    navLabel: 'Temporanea',
    eyebrow: 'Test · Tappa temporanea',
    title: 'Tappa aggiunta solo nei test',
    intro: 'Serve a verificare che piazzole, cartelli e landmark crescano dai dati.',
    layout: 'left',
    scene: { landmark: 'pavilion', accent: 'sage', seed: 71 },
    route: { length: 16, turn: 0.35, rise: 0.3 },
  };
}

function routeWithTemporaryStop(): JourneyRoute {
  const extended: JourneyStop[] = [...stops.slice(0, 4), createTemporaryStop(), stops[4]!];
  return buildRoute(extended);
}

function buildWorld(routeToUse: JourneyRoute, tier: QualityTier = 'high') {
  const scope = new ResourceScope();
  const materials = createMaterials(scope);
  const world = createWorld({
    route: routeToUse,
    materials,
    quality: QUALITY_PROFILES[tier],
    scope,
  });
  return { scope, materials, world };
}

function findMesh(group: THREE.Object3D, name: string): THREE.Mesh {
  const mesh = group.getObjectByName(name);
  if (!(mesh instanceof THREE.Mesh)) {
    throw new Error(`Mesh mancante: ${name}`);
  }
  return mesh;
}

function instancePositions(mesh: THREE.InstancedMesh): THREE.Vector3[] {
  const matrix = new THREE.Matrix4();
  const positions: THREE.Vector3[] = [];
  for (let index = 0; index < mesh.count; index += 1) {
    mesh.getMatrixAt(index, matrix);
    positions.push(new THREE.Vector3().setFromMatrixPosition(matrix));
  }
  return positions;
}

function instanceMatrixArray(mesh: THREE.InstancedMesh): number[] {
  const matrix = new THREE.Matrix4();
  const values: number[] = [];
  for (let index = 0; index < mesh.count; index += 1) {
    mesh.getMatrixAt(index, matrix);
    values.push(...matrix.elements);
  }
  return values;
}

function meshTriangles(mesh: THREE.Mesh): number {
  const geometry = mesh.geometry;
  const base =
    (geometry.index ? geometry.index.count : geometry.getAttribute('position').count) / 3;
  return mesh instanceof THREE.InstancedMesh ? base * mesh.count : base;
}

describe('planLandmarks e registry', () => {
  it('deriva una piazzola, un cartello e una bandiera per ogni tappa', () => {
    const plan = planLandmarks(route);
    expect(plan.sites).toHaveLength(stops.length);
    expect(plan.pads).toHaveLength(stops.length);
    expect(plan.sites.map((site) => site.id)).toEqual(stops.map((stop) => stop.id));
    expect(plan.sites.map((site) => site.landmark)).toEqual(
      stops.map((stop) => stop.scene.landmark),
    );

    for (const site of plan.sites) {
      const spec = LANDMARK_REGISTRY[site.landmark];
      expect(spec.label).toBe(LANDMARK_SIGN_LABELS[site.landmark]);
      expect(site.lead).toBe(spec.lead);
      expect(site.side).toBe(spec.side === 'right' ? 1 : -1);
      expect(site.pad.id).toBe(`pad-${site.id}`);
      expect(site.pad.radius).toBeCloseTo(PAD.flatRadius, 6);
      expect(site.pad.feather).toBeCloseTo(PAD.feather, 6);
      // La piazzola è fuori dal corridoio stradale, alla distanza derivata dal registro.
      const road = nearestRoadPoint(route.samples, site.pad.x, site.pad.z);
      expect(road.distance).toBeGreaterThanOrEqual(PAD_CENTER_Z - 0.05);
      // Il centro piazzola corrisponde al punto locale (0, PAD_CENTER_Z) del sito.
      const localCenter = siteLocalToWorld(site, 0, 0, PAD_CENTER_Z);
      expect(localCenter.x).toBeCloseTo(site.pad.x, 5);
      expect(localCenter.z).toBeCloseTo(site.pad.z, 5);
      // Cartello verso il camper in arrivo e bandiera sopra la piazzola.
      expect(site.sign.position.y - site.center.y).toBeCloseTo(SIGN.centerY, 5);
      const signNormal = new THREE.Vector3(0, 0, 1).transformDirection(site.sign.basis);
      // Base del sito: X locale = avanti × lato, quindi l'avanti di marcia è X × side.
      const travelForward = new THREE.Vector3(site.side, 0, 0).transformDirection(site.base);
      expect(signNormal.dot(travelForward.clone().multiplyScalar(-1))).toBeCloseTo(1, 5);
      const flagFrameY = site.archBase
        ? new THREE.Vector3().setFromMatrixPosition(site.archBase).y
        : site.center.y;
      expect(site.flag.anchor.y - flagFrameY).toBeCloseTo(spec.flag.y, 5);
      expect(site.flag.color).toBe(spec.flag.color);
      expect(site.clearings.length).toBeGreaterThanOrEqual(1);
      expect(site.clearings[0]?.radius).toBeGreaterThan(PAD.halfLength);
    }

    // Solo il gate ha la zona libera aggiuntiva dell'arco sulla strada.
    const gate = plan.sites.find((site) => site.landmark === 'gate');
    expect(gate?.clearings).toHaveLength(2);
    expect(gate?.clearings[1]?.radius).toBeGreaterThan(8);

    // Piazzole abbastanza distanti tra loro da non sovrapporsi.
    for (let first = 0; first < plan.pads.length; first += 1) {
      for (let second = first + 1; second < plan.pads.length; second += 1) {
        const a = plan.pads[first]!;
        const b = plan.pads[second]!;
        expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(PAD.halfLength * 1.4);
      }
    }

    // Determinismo puro.
    const again = planLandmarks(route);
    expect(again.sites.map((site) => site.pad)).toEqual(plan.sites.map((site) => site.pad));
    expect(again.sites.map((site) => site.sign.position.toArray())).toEqual(
      plan.sites.map((site) => site.sign.position.toArray()),
    );
  });

  it('espone i cinque landmark nel registry con builder dedicati', () => {
    expect(Object.keys(LANDMARK_REGISTRY).sort()).toEqual([
      'depot',
      'gate',
      'lookout',
      'pavilion',
      'studio',
    ]);
    for (const spec of Object.values(LANDMARK_REGISTRY)) {
      expect(typeof spec.build).toBe('function');
      expect(spec.lead).toBeGreaterThan(0);
      expect(spec.label.length).toBeGreaterThan(2);
      expect(Number.isFinite(spec.flag.x)).toBe(true);
    }
    expect(LANDMARK_REGISTRY.gate.archLead).toBeDefined();
    expect(LANDMARK_COLORS.terracotta).toBe(0xc65f3d);
  });
});

describe('terreno, piazzole e strada', () => {
  it('appiattisce il piano di posa vicino alla strada e dentro le piazzole', () => {
    const plan = planLandmarks(route);
    const scope = new ResourceScope();
    const terrain = createTerrain(
      route,
      createMaterials(scope),
      QUALITY_PROFILES.high,
      scope,
      plan.pads,
    );

    // Tratti stradali: quota del piano di posa sotto la curva.
    for (const stop of route.stops) {
      const bed = stop.position.y - ROAD_BED_DROP;
      expect(terrain.heightAt(stop.position.x, stop.position.z)).toBeCloseTo(bed, 1);
    }

    // Piazzole: quota piatta esatta al centro e raccordo dolce fuori.
    for (const pad of plan.pads) {
      expect(terrain.heightAt(pad.x, pad.z)).toBeCloseTo(pad.y, 2);
      const outside = Math.hypot(1, 0) * (pad.radius + pad.feather + 1);
      const sampled = sampleTerrainHeight(route, pad.x + outside, pad.z, plan.pads);
      expect(Number.isFinite(sampled)).toBe(true);
      // Senza piazzole il rilievo non sarebbe livellato.
      const withPads = sampleTerrainHeight(route, pad.x, pad.z, plan.pads);
      const withoutPads = sampleTerrainHeight(route, pad.x, pad.z, []);
      expect(withPads).toBeCloseTo(pad.y, 6);
      expect(Math.abs(withPads - withoutPads)).toBeGreaterThan(0.05);
    }

    // Il rilievo collinare esiste: la griglia copre un dislivello di vari metri.
    terrain.mesh.geometry.computeBoundingBox();
    const box = terrain.mesh.geometry.boundingBox;
    expect(box).not.toBeNull();
    if (box) {
      expect(box.max.y - box.min.y).toBeGreaterThan(2);
    }
    // Fuori dal raccordo delle piazzole il terreno torna al rilievo analitico.
    const farSample = sampleTerrainHeight(route, route.bounds.minX - 24, route.bounds.minZ - 24, [
      ...plan.pads,
    ]);
    expect(Number.isFinite(farSample)).toBe(true);
    expect(terrain.heightAt(route.bounds.minX - 24, route.bounds.minZ - 24)).toBeCloseTo(
      farSample,
      1,
    );

    // heightAt è continuo e finito anche ai bordi della griglia.
    for (const [x, z] of [
      [terrain.extent.minX, terrain.extent.minZ],
      [terrain.extent.maxX, terrain.extent.maxZ],
      [Number.NaN, 0],
    ] as const) {
      expect(Number.isFinite(terrain.heightAt(x, z))).toBe(true);
      expect(Number.isFinite(terrain.roadDistanceAt(x, z))).toBe(true);
    }
    const mid = route.sampleAt(0.5).position;
    const a = terrain.heightAt(mid.x, mid.z);
    const b = terrain.heightAt(mid.x + 0.25, mid.z);
    expect(Math.abs(a - b)).toBeLessThan(0.6);

    scope.dispose();
  });

  it('piega il bordo esterno delle spalle sotto il piano di posa e colora i nastri', () => {
    expect(ROAD.shoulderOuterLift).toBeLessThan(-ROAD_BED_DROP);
    expect(ROAD.shoulderMidLift).toBeGreaterThan(ROAD.shoulderOuterLift);
    expect(ROAD.shoulderMidLift).toBeLessThan(ROAD.shoulderInnerLift);

    const scope = new ResourceScope();
    const materials = createMaterials(scope);
    const road = createRoad(route, materials, scope);
    const surface = findMesh(road, 'road-surface');
    const shoulders = findMesh(road, 'road-shoulders');
    const marking = findMesh(road, 'road-marking');
    expect(surface.geometry.getAttribute('color')).toBeDefined();
    expect(shoulders.geometry.getAttribute('color')).toBeDefined();
    expect(materials.road.vertexColors).toBe(true);
    expect(materials.shoulder.vertexColors).toBe(true);
    expect(meshTriangles(surface)).toBeGreaterThan(500);
    expect(meshTriangles(shoulders)).toBeGreaterThan(1000);
    expect(meshTriangles(marking)).toBeGreaterThan(20);

    // Il vertice più esterno di ogni coppia di spalle sta sotto il piano di posa del terreno.
    const position = shoulders.geometry.getAttribute('position');
    expect(position).toBeDefined();
    if (position) {
      for (let index = 0; index < position.count; index += 1) {
        const x = position.getX(index);
        const z = position.getZ(index);
        const y = position.getY(index);
        expect(Number.isFinite(x + y + z)).toBe(true);
        const roadPoint = nearestRoadPoint(route.samples, x, z);
        expect(Math.abs(x) + Math.abs(z)).toBeGreaterThan(0);
        expect(y).toBeLessThanOrEqual(roadPoint.y + ROAD.shoulderInnerLift + 0.02);
      }
    }
    // Le superfici non superano la larghezza della carreggiata.
    const surfacePosition = surface.geometry.getAttribute('position');
    if (surfacePosition) {
      for (let index = 0; index < surfacePosition.count; index += 1) {
        const x = surfacePosition.getX(index);
        const z = surfacePosition.getZ(index);
        const roadPoint = nearestRoadPoint(route.samples, x, z);
        expect(roadPoint.distance).toBeLessThanOrEqual(ROAD_HALF_WIDTH + 0.5);
      }
    }
    scope.dispose();
  });
});

describe('scatter seeded', () => {
  it('rispetta i budget, rifiuta strada e piazzole e resta deterministico', () => {
    const plan = planLandmarks(route);
    const scopeA = new ResourceScope();
    const materialsA = createMaterials(scopeA);
    const terrainA = createTerrain(route, materialsA, QUALITY_PROFILES.high, scopeA, plan.pads);
    const scatterA = createScatter({
      route,
      terrain: terrainA,
      sites: plan.sites,
      quality: QUALITY_PROFILES.high,
      scope: scopeA,
    });

    const budget = SCATTER_BUDGETS.high;
    expect(scatterA.counts.trees).toBe(budget.trees);
    expect(scatterA.counts.rocks).toBe(budget.rocks);
    expect(scatterA.counts.grass).toBe(budget.grass);

    const canopy = findMesh(scatterA.group, 'scatter-canopy') as THREE.InstancedMesh;
    const trunk = findMesh(scatterA.group, 'scatter-trunk') as THREE.InstancedMesh;
    const rocks = findMesh(scatterA.group, 'scatter-rocks') as THREE.InstancedMesh;
    const grass = findMesh(scatterA.group, 'scatter-grass') as THREE.InstancedMesh;
    expect(canopy.count).toBe(budget.trees);
    expect(trunk.count).toBe(budget.trees);
    expect(rocks.count).toBe(budget.rocks);
    expect(grass.count).toBe(budget.grass);
    expect(canopy.castShadow).toBe(true);
    expect(trunk.castShadow).toBe(true);
    expect(rocks.castShadow).toBe(true);
    expect(grass.castShadow).toBe(false);
    expect(grass.material).toBeInstanceOf(THREE.MeshStandardMaterial);
    expect(canopy.frustumCulled).toBe(false);

    const categories: Array<{
      mesh: THREE.InstancedMesh;
      clearance: number;
      siteMargin: number;
    }> = [
      {
        mesh: canopy,
        clearance: SCATTER.roadClearance.trees,
        siteMargin: SCATTER.siteClearance.trees,
      },
      {
        mesh: trunk,
        clearance: SCATTER.roadClearance.trees,
        siteMargin: SCATTER.siteClearance.trees,
      },
      {
        mesh: rocks,
        clearance: SCATTER.roadClearance.rocks,
        siteMargin: SCATTER.siteClearance.rocks,
      },
      {
        mesh: grass,
        clearance: SCATTER.roadClearance.grass,
        siteMargin: SCATTER.siteClearance.grass,
      },
    ];
    for (const { mesh, clearance, siteMargin } of categories) {
      const positions = instancePositions(mesh);
      expect(positions).toHaveLength(mesh.count);
      for (const position of positions) {
        expect(Number.isFinite(position.x + position.y + position.z)).toBe(true);
        const roadDistance = nearestRoadPoint(route.samples, position.x, position.z).distance;
        expect(roadDistance).toBeGreaterThanOrEqual(ROAD_CORRIDOR_HALF_WIDTH + clearance - 0.02);
        for (const site of plan.sites) {
          for (const clearing of site.clearings) {
            const distance = Math.hypot(position.x - clearing.x, position.z - clearing.z);
            expect(distance).toBeGreaterThanOrEqual(clearing.radius + siteMargin - 0.02);
          }
        }
        // Le istanze appoggiano sulla mesh del terreno (quota entro il rilievo locale).
        expect(Math.abs(position.y - terrainA.heightAt(position.x, position.z))).toBeLessThan(2.5);
      }
    }

    // Stesso seed → stesse matrici; seed diverso → posizioni diverse.
    const scopeB = new ResourceScope();
    const materialsB = createMaterials(scopeB);
    const terrainB = createTerrain(route, materialsB, QUALITY_PROFILES.high, scopeB, plan.pads);
    const scatterB = createScatter({
      route,
      terrain: terrainB,
      sites: plan.sites,
      quality: QUALITY_PROFILES.high,
      scope: scopeB,
    });
    const canopyB = findMesh(scatterB.group, 'scatter-canopy') as THREE.InstancedMesh;
    expect(instanceMatrixArray(canopyB)).toEqual(instanceMatrixArray(canopy));
    expect(
      instanceMatrixArray(findMesh(scatterB.group, 'scatter-rocks') as THREE.InstancedMesh),
    ).toEqual(instanceMatrixArray(rocks));

    const scopeC = new ResourceScope();
    const materialsC = createMaterials(scopeC);
    const terrainC = createTerrain(route, materialsC, QUALITY_PROFILES.high, scopeC, plan.pads);
    const scatterC = createScatter({
      route,
      terrain: terrainC,
      sites: plan.sites,
      quality: QUALITY_PROFILES.high,
      scope: scopeC,
      seed: route.seed + 9,
    });
    const canopyC = findMesh(scatterC.group, 'scatter-canopy') as THREE.InstancedMesh;
    expect(instanceMatrixArray(canopyC)).not.toEqual(instanceMatrixArray(canopy));

    // Il vento muove solo le chiome e resetWind ripristina la posa base.
    const base = instanceMatrixArray(canopy);
    const trunkBase = instanceMatrixArray(trunk);
    scatterA.setWind(1.25);
    const moved = instanceMatrixArray(canopy);
    expect(moved).not.toEqual(base);
    expect(instanceMatrixArray(trunk)).toEqual(trunkBase);
    for (const value of moved) {
      expect(Number.isFinite(value)).toBe(true);
    }
    scatterA.resetWind();
    expect(instanceMatrixArray(canopy)).toEqual(base);
    scatterA.setWind(Number.NaN);
    expect(instanceMatrixArray(canopy)).toEqual(base);

    scopeA.dispose();
    scopeB.dispose();
    scopeC.dispose();
  });

  it('riduce densità e triangoli nei tier inferiori', () => {
    const plan = planLandmarks(route);
    const totals: Record<
      QualityTier,
      { trees: number; rocks: number; grass: number; tris: number }
    > = {
      high: { trees: 0, rocks: 0, grass: 0, tris: 0 },
      medium: { trees: 0, rocks: 0, grass: 0, tris: 0 },
      low: { trees: 0, rocks: 0, grass: 0, tris: 0 },
    };
    for (const tier of ['high', 'medium', 'low'] as const) {
      const quality: QualityProfile = QUALITY_PROFILES[tier];
      const scope = new ResourceScope();
      const terrain = createTerrain(route, createMaterials(scope), quality, scope, plan.pads);
      const scatter = createScatter({ route, terrain, sites: plan.sites, quality, scope });
      const budget = SCATTER_BUDGETS[tier];
      expect(scatter.counts.trees).toBeLessThanOrEqual(budget.trees);
      expect(scatter.counts.rocks).toBeLessThanOrEqual(budget.rocks);
      expect(scatter.counts.grass).toBeLessThanOrEqual(budget.grass);
      let tris = 0;
      scatter.group.traverse((object) => {
        if (object instanceof THREE.Mesh) {
          tris += meshTriangles(object);
        }
      });
      totals[tier] = { ...scatter.counts, tris };
      scope.dispose();
    }
    expect(totals.high.trees).toBeGreaterThan(totals.medium.trees);
    expect(totals.medium.trees).toBeGreaterThan(totals.low.trees);
    expect(totals.high.rocks).toBeGreaterThan(totals.low.rocks);
    expect(totals.high.grass).toBeGreaterThan(totals.medium.grass);
    expect(totals.medium.grass).toBeGreaterThan(totals.low.grass);
    expect(totals.high.tris).toBeGreaterThan(totals.medium.tris);
    expect(totals.medium.tris).toBeGreaterThan(totals.low.tris);
  });
});

describe('landmark, piazzole, cartelli e bandiere', () => {
  it('costruisce i landmark fusi, i cartelli e le bandiere per ogni tappa', () => {
    const plan = planLandmarks(route);
    const scope = new ResourceScope();
    const materials = createMaterials(scope);
    const terrain = createTerrain(route, materials, QUALITY_PROFILES.high, scope, plan.pads);
    const landmarks = createLandmarks({ route, plan, terrain, scope });

    expect(landmarks.group.name).toBe('landmarks');
    expect(landmarks.siteCount).toBe(stops.length);
    expect(landmarks.padCount).toBe(stops.length);
    expect(landmarks.signCount).toBe(stops.length);
    expect(landmarks.flagCount).toBe(stops.length);

    const matte = findMesh(landmarks.group, 'landmarks-static');
    const glass = findMesh(landmarks.group, 'landmarks-glass');
    const signs = findMesh(landmarks.group, 'landmark-signs');
    const flags = findMesh(landmarks.group, 'landmark-flags');
    expect(matte.castShadow).toBe(true);
    expect(matte.receiveShadow).toBe(true);
    expect(glass.castShadow).toBe(false);
    expect(flags.material).toBeInstanceOf(THREE.MeshStandardMaterial);
    expect((flags.material as THREE.MeshStandardMaterial).side).toBe(THREE.DoubleSide);
    expect(meshTriangles(matte)).toBeGreaterThan(2500);
    expect(meshTriangles(glass)).toBeGreaterThan(100);
    expect(signs.geometry.getAttribute('position').count).toBe(stops.length * 6);
    expect(flags.geometry.getAttribute('position').count).toBe(stops.length * 21);

    // Tutte le geometrie sono finite e dentro l'area del terreno.
    const extent = terrain.extent;
    for (const mesh of [matte, glass, signs, flags]) {
      const attribute = mesh.geometry.getAttribute('position');
      expect(attribute).toBeDefined();
      if (!attribute) {
        continue;
      }
      expect(attribute.count).toBeGreaterThan(0);
      for (let index = 0; index < attribute.count; index += 1) {
        const x = attribute.getX(index);
        const y = attribute.getY(index);
        const z = attribute.getZ(index);
        expect(Number.isFinite(x + y + z)).toBe(true);
        expect(x).toBeGreaterThanOrEqual(extent.minX);
        expect(x).toBeLessThanOrEqual(extent.maxX);
        expect(z).toBeGreaterThanOrEqual(extent.minZ);
        expect(z).toBeLessThanOrEqual(extent.maxZ);
      }
    }

    // Nessun elemento a livello del suolo invade la carreggiata asfaltata
    // (l'arco del gate e i suoi medaglioni passano sopra la strada, ad alta quota).
    const mattePosition = matte.geometry.getAttribute('position');
    if (mattePosition) {
      for (let index = 0; index < mattePosition.count; index += 1) {
        const y = mattePosition.getY(index);
        if (y > 3.2) {
          continue;
        }
        const x = mattePosition.getX(index);
        const z = mattePosition.getZ(index);
        const road = nearestRoadPoint(route.samples, x, z);
        expect(road.distance).toBeGreaterThan(ROAD_HALF_WIDTH + 0.4);
      }
    }

    // Bandiere: il vento deforma ogni bandiera (non solo la prima) e il reset ripristina.
    const flagAttribute = flags.geometry.getAttribute('position');
    expect(flagAttribute).toBeDefined();
    if (flagAttribute) {
      const rest = Float32Array.from(flagAttribute.array as Float32Array);
      landmarks.setWind(1.1);
      const moved = flagAttribute.array as Float32Array;
      let movedVertices = 0;
      for (let index = 0; index < rest.length; index += 3) {
        if (Math.abs((moved[index] ?? 0) - (rest[index] ?? 0)) > 1e-4) {
          movedVertices += 1;
        }
      }
      // Almeno una parte di ogni bandiera (21 vertici ciascuna) si muove.
      expect(movedVertices).toBeGreaterThanOrEqual(stops.length * 10);
      for (const value of moved) {
        expect(Number.isFinite(value)).toBe(true);
      }
      landmarks.resetWind();
      expect(Array.from(flagAttribute.array as Float32Array)).toEqual(Array.from(rest));
    }

    scope.dispose();
  });

  it('aggiunge automaticamente piazzole, cartelli e landmark con una tappa temporanea nei test', () => {
    const extraRoute = routeWithTemporaryStop();
    expect(extraRoute.stops).toHaveLength(stops.length + 1);

    const base = buildWorld(route);
    const extended = buildWorld(extraRoute);
    try {
      expect(extended.world.siteCount).toBe(base.world.siteCount + 1);
      expect(extended.world.padCount).toBe(base.world.padCount + 1);
      expect(extended.world.signCount).toBe(base.world.signCount + 1);
      expect(extended.world.flagCount).toBe(base.world.flagCount + 1);
      expect(extended.world.plan.sites).toHaveLength(stops.length + 1);

      const temporary = extended.world.plan.sites.find((site) => site.id === 'temporary-stop');
      expect(temporary).toBeDefined();
      if (!temporary) {
        return;
      }
      expect(temporary.landmark).toBe('pavilion');
      // Nuova piazzola livellata esattamente alla quota del piano di posa.
      expect(extended.world.terrain.heightAt(temporary.pad.x, temporary.pad.z)).toBeCloseTo(
        temporary.pad.y,
        2,
      );
      // Il terreno della tappa base resta piatto e la piazzola extra è davvero nuova.
      expect(base.world.plan.pads.some((pad) => pad.id === 'pad-temporary-stop')).toBe(false);

      // Più vertici nei landmark fusi e un pannello in più nell'atlante dei cartelli.
      const baseMatte = findMesh(base.world.group, 'landmarks-static');
      const extendedMatte = findMesh(extended.world.group, 'landmarks-static');
      expect(meshTriangles(extendedMatte)).toBeGreaterThan(meshTriangles(baseMatte));
      const extendedSigns = findMesh(extended.world.group, 'landmark-signs');
      expect(extendedSigns.geometry.getAttribute('position').count).toBe((stops.length + 1) * 6);

      // Lo scatter evita anche la nuova zona libera.
      const canopy = findMesh(extended.world.group, 'scatter-canopy') as THREE.InstancedMesh;
      for (const position of instancePositions(canopy)) {
        for (const clearing of temporary.clearings) {
          const distance = Math.hypot(position.x - clearing.x, position.z - clearing.z);
          expect(distance).toBeGreaterThanOrEqual(
            clearing.radius + SCATTER.siteClearance.trees - 0.02,
          );
        }
      }
    } finally {
      base.scope.dispose();
      extended.scope.dispose();
    }
  });
});

describe('atmosfera e mondo', () => {
  it('muove nuvole, chiome e bandiere solo mentre la scena è attiva e si spegne da sola', () => {
    const { scope, world } = buildWorld(route, 'high');
    expect(world.cloudCount).toBeGreaterThan(0);
    expect(world.cloudCount).toBeLessThanOrEqual(AMBIENT.cloudBudgets.high);
    const clouds = findMesh(world.group, 'ambient-clouds') as THREE.InstancedMesh;
    expect(clouds.count).toBe(world.cloudCount);
    expect(clouds.castShadow).toBe(false);
    const canopy = findMesh(world.group, 'scatter-canopy') as THREE.InstancedMesh;
    const flags = findMesh(world.group, 'landmark-flags');

    const cloudBase = instanceMatrixArray(clouds);
    const canopyBase = instanceMatrixArray(canopy);
    const flagBase = Float32Array.from(
      flags.geometry.getAttribute('position').array as Float32Array,
    );
    expect(world.isSettled).toBe(true);
    expect(world.update(0, false, false)).toBe(false);

    // Le nuvole non stanno sopra la strada.
    for (const position of instancePositions(clouds)) {
      expect(
        nearestRoadPoint(route.samples, position.x, position.z).distance,
      ).toBeGreaterThanOrEqual(AMBIENT.cloudRoadClearance - 0.05);
    }

    // Movimento attivo: nuvole, chiome e bandiere cambiano e il loop prosegue.
    for (let index = 0; index < 30; index += 1) {
      expect(world.update(STEP, false, true)).toBe(true);
    }
    expect(world.ambient.time).toBeCloseTo(30 * STEP, 5);
    expect(instanceMatrixArray(clouds)).not.toEqual(cloudBase);
    expect(instanceMatrixArray(canopy)).not.toEqual(canopyBase);
    expect(Array.from(flags.geometry.getAttribute('position').array as Float32Array)).not.toEqual(
      Array.from(flagBase),
    );
    for (const value of instanceMatrixArray(clouds)) {
      expect(Number.isFinite(value)).toBe(true);
    }

    // A movimento concluso la brezza resiste per holdSeconds e poi si spegne.
    const remaining = Math.ceil(AMBIENT.holdSeconds / STEP) + 4;
    let active = true;
    for (let index = 0; index < remaining && active; index += 1) {
      active = world.update(STEP, false, false);
    }
    expect(active).toBe(false);
    expect(world.isSettled).toBe(true);
    expect(world.update(STEP, false, false)).toBe(false);
    const frozen = instanceMatrixArray(clouds);
    world.update(STEP, false, false);
    expect(instanceMatrixArray(clouds)).toEqual(frozen);

    // Snap (init, resize, reduced motion): tutto torna alla posa iniziale.
    expect(world.update(STEP, true, true)).toBe(false);
    expect(world.ambient.time).toBe(0);
    expect(world.isSettled).toBe(true);
    expect(instanceMatrixArray(clouds)).toEqual(cloudBase);
    expect(instanceMatrixArray(canopy)).toEqual(canopyBase);
    expect(Array.from(flags.geometry.getAttribute('position').array as Float32Array)).toEqual(
      Array.from(flagBase),
    );

    scope.dispose();
  });

  it('in reduced motion non muove nulla e non chiede frame, anche con toggle live', () => {
    const scope = new ResourceScope();
    const materials = createMaterials(scope);
    let reduced = true;
    const world = createWorld({
      route,
      materials,
      quality: QUALITY_PROFILES.medium,
      scope,
      reducedMotion: () => reduced,
    });
    const clouds = findMesh(world.group, 'ambient-clouds') as THREE.InstancedMesh;
    const base = instanceMatrixArray(clouds);
    for (let index = 0; index < 20; index += 1) {
      expect(world.update(STEP, false, true)).toBe(false);
    }
    expect(world.ambient.time).toBe(0);
    expect(world.isSettled).toBe(true);
    expect(instanceMatrixArray(clouds)).toEqual(base);

    // Preferenza tolta a runtime: nuvole e vento ripartono senza ricreare il mondo.
    reduced = false;
    for (let index = 0; index < 10; index += 1) {
      expect(world.update(STEP, false, true)).toBe(true);
    }
    expect(world.ambient.time).toBeGreaterThan(0);
    expect(instanceMatrixArray(clouds)).not.toEqual(base);

    // Preferenza riattivata a runtime: tutto si ferma e torna alla posa base.
    reduced = true;
    expect(world.update(STEP, false, true)).toBe(false);
    expect(world.ambient.time).toBe(0);
    expect(world.isSettled).toBe(true);
    expect(instanceMatrixArray(clouds)).toEqual(base);
    scope.dispose();
  });

  it('è deterministico a parità di seed e resta nei budget di scena', () => {
    const first = buildWorld(route, 'high');
    const second = buildWorld(route, 'high');
    const cloudsA = findMesh(first.world.group, 'ambient-clouds') as THREE.InstancedMesh;
    const cloudsB = findMesh(second.world.group, 'ambient-clouds') as THREE.InstancedMesh;
    expect(instanceMatrixArray(cloudsA)).toEqual(instanceMatrixArray(cloudsB));
    const flagsA = findMesh(first.world.group, 'landmark-flags');
    const flagsB = findMesh(second.world.group, 'landmark-flags');
    expect(Array.from(flagsA.geometry.getAttribute('position').array as Float32Array)).toEqual(
      Array.from(flagsB.geometry.getAttribute('position').array as Float32Array),
    );
    first.scope.dispose();
    second.scope.dispose();

    // Budget alto: pochi draw call e triangoli contenuti (senza contare il camper).
    const high = buildWorld(route, 'high');
    let meshes = 0;
    let triangles = 0;
    high.world.group.traverse((object) => {
      if (object instanceof THREE.Mesh) {
        meshes += 1;
        triangles += meshTriangles(object);
      }
    });
    expect(meshes).toBeLessThanOrEqual(14);
    expect(triangles).toBeGreaterThan(20_000);
    expect(triangles).toBeLessThan(50_000);
    expect(high.world.scatterCounts.trees).toBe(SCATTER_BUDGETS.high.trees);
    expect(high.world.cloudCount).toBeLessThanOrEqual(AMBIENT.cloudBudgets.high);
    high.scope.dispose();

    // Tier basso: meno nuvole, meno scatter, nessuna ombra persa dal mondo.
    const low = buildWorld(route, 'low');
    expect(low.world.cloudCount).toBeLessThanOrEqual(AMBIENT.cloudBudgets.low);
    expect(low.world.scatterCounts.trees).toBeLessThanOrEqual(SCATTER_BUDGETS.low.trees);
    low.scope.dispose();
  });

  it('applica il tier a runtime a scatter e nuvole senza ricreare il mondo', () => {
    const { scope, world } = buildWorld(route, 'high');
    const worldTriangles = (): number => {
      let triangles = 0;
      world.group.traverse((object) => {
        if (object instanceof THREE.Mesh) {
          triangles += meshTriangles(object);
        }
      });
      return triangles;
    };
    const canopy = findMesh(world.group, 'scatter-canopy') as THREE.InstancedMesh;
    const grass = findMesh(world.group, 'scatter-grass') as THREE.InstancedMesh;
    const clouds = findMesh(world.group, 'ambient-clouds') as THREE.InstancedMesh;
    expect(canopy.count).toBe(SCATTER_BUDGETS.high.trees);
    expect(clouds.count).toBe(world.cloudCount);
    const highTriangles = worldTriangles();

    world.setTier('medium');
    expect(canopy.count).toBe(SCATTER_BUDGETS.medium.trees);
    expect(grass.count).toBe(SCATTER_BUDGETS.medium.grass);
    expect(clouds.count).toBeLessThanOrEqual(AMBIENT.cloudBudgets.medium);
    expect(world.cloudCount).toBe(clouds.count);
    const mediumTriangles = worldTriangles();
    expect(mediumTriangles).toBeLessThan(highTriangles);

    world.setTier('low');
    expect(canopy.count).toBe(SCATTER_BUDGETS.low.trees);
    expect(grass.count).toBe(SCATTER_BUDGETS.low.grass);
    expect(clouds.count).toBeLessThanOrEqual(AMBIENT.cloudBudgets.low);
    expect(world.cloudCount).toBe(clouds.count);
    const lowTriangles = worldTriangles();
    expect(lowTriangles).toBeLessThan(mediumTriangles);

    // Risalita al tier alto: stesse istanze e stessi triangoli di partenza.
    world.setTier('high');
    expect(canopy.count).toBe(SCATTER_BUDGETS.high.trees);
    expect(grass.count).toBe(SCATTER_BUDGETS.high.grass);
    expect(clouds.count).toBe(world.cloudCount);
    expect(worldTriangles()).toBe(highTriangles);
    scope.dispose();
  });

  it('createAmbient da solo gestisce orologio, target di vento e seed alternativo', () => {
    const scope = new ResourceScope();
    const received: number[] = [];
    const target = {
      setWind(time: number): void {
        received.push(time);
      },
    };
    const ambient = createAmbient({
      route,
      quality: QUALITY_PROFILES.low,
      scope,
      windTargets: [target],
      seed: 7,
    });
    expect(ambient.cloudCount).toBeLessThanOrEqual(AMBIENT.cloudBudgets.low);
    expect(ambient.isSettled).toBe(true);
    expect(ambient.update(0, false, false)).toBe(false);
    expect(ambient.update(STEP, false, true)).toBe(true);
    expect(received.at(-1)).toBeCloseTo(STEP, 6);
    expect(ambient.update(STEP, true, true)).toBe(false);
    expect(received.at(-1)).toBe(0);
    expect(ambient.time).toBe(0);
    scope.dispose();
  });
});
