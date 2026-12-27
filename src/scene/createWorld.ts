import * as THREE from 'three';
import type { SceneMaterials } from './materials.ts';
import type { QualityProfile, QualityTier } from './quality.ts';
import type { ResourceScope } from './resources.ts';
import type { JourneyRoute } from './route.ts';
import { createAmbient, type AmbientSystem } from './world/ambient.ts';
import { createLandmarks, planLandmarks, type LandmarkPlan } from './world/landmarks.ts';
import { createRoad } from './world/road.ts';
import { createScatter, type ScatterBudget } from './world/scatter.ts';
import { createTerrain, type TerrainSurface } from './world/terrain.ts';

export interface CreateWorldOptions {
  readonly route: JourneyRoute;
  readonly materials: SceneMaterials;
  readonly quality: QualityProfile;
  readonly scope: ResourceScope;
  /** Se true, l'atmosfera resta ferma (reduced motion). */
  readonly reducedMotion?: () => boolean;
}

/**
 * Mondo del diorama: terreno con piazzole livellate, strada, scatter seeded,
 * landmark della tappa, cartelli e atmosfera. Nessun loop proprio: `update`
 * viene chiamato dal frame listener unico di `ScrollJourney`.
 */
export interface WorldSystem {
  readonly group: THREE.Group;
  readonly terrain: TerrainSurface;
  readonly plan: LandmarkPlan;
  readonly ambient: AmbientSystem;
  readonly siteCount: number;
  readonly padCount: number;
  readonly signCount: number;
  readonly flagCount: number;
  readonly cloudCount: number;
  readonly scatterCounts: ScatterBudget;
  /** Aggiorna nuvole, chiome e bandiere; true se l'atmosfera chiede altri frame. */
  update(deltaSeconds: number, snap?: boolean, motionActive?: boolean): boolean;
  /** Applica il tier corrente a scatter e nuvole (terreno e landmark restano quelli iniziali). */
  setTier(tier: QualityTier): void;
  readonly isSettled: boolean;
}

export function createWorld(options: CreateWorldOptions): WorldSystem {
  const { route, materials, quality, scope, reducedMotion } = options;

  const plan = planLandmarks(route);
  const terrain = createTerrain(route, materials, quality, scope, plan.pads);
  const road = createRoad(route, materials, scope);
  const scatter = createScatter({
    route,
    terrain,
    sites: plan.sites,
    quality,
    scope,
  });
  const landmarks = createLandmarks({
    route,
    plan,
    terrain,
    scope,
  });
  const ambient = createAmbient({
    route,
    quality,
    scope,
    windTargets: [scatter, landmarks],
    reducedMotion,
  });

  const group = new THREE.Group();
  group.name = 'world';
  group.add(terrain.mesh, road, scatter.group, landmarks.group, ambient.group);

  return {
    group,
    terrain,
    plan,
    ambient,
    siteCount: plan.sites.length,
    padCount: plan.pads.length,
    signCount: landmarks.signCount,
    flagCount: landmarks.flagCount,
    get cloudCount(): number {
      return ambient.cloudCount;
    },
    scatterCounts: scatter.counts,
    update(deltaSeconds: number, snap = false, motionActive = false): boolean {
      return ambient.update(deltaSeconds, snap, motionActive);
    },
    setTier(tier: QualityTier): void {
      scatter.setTier(tier);
      ambient.setTier(tier);
    },
    get isSettled(): boolean {
      return ambient.isSettled;
    },
  };
}
