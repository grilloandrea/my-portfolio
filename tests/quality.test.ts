import { describe, expect, it } from 'vitest';
import {
  DUST_BUDGETS,
  QUALITY_PROFILES,
  selectQuality,
  type QualitySignals,
} from '@/scene/quality';
import { AMBIENT } from '@/scene/world/ambient';
import { SCATTER_BUDGETS } from '@/scene/world/scatter';

const DESKTOP: QualitySignals = {
  viewportWidth: 1440,
  coarsePointer: false,
  hardwareConcurrency: 8,
  deviceMemory: 8,
  saveData: false,
};

describe('profili qualità', () => {
  it('distingue DPR, ombre, terreno, scatter, nuvole e polvere nei tre tier', () => {
    const { high, medium, low } = QUALITY_PROFILES;

    // Il tier alto resta il riferimento artistico: nessuna riduzione rispetto al #10.
    expect(high.tier).toBe('high');
    expect(high.maxPixelRatio).toBe(1.75);
    expect(high.antialias).toBe(true);
    expect(high.shadows).toBe(true);
    expect(high.shadowMapSize).toBe(2048);
    expect(high.terrainCellSize).toBe(2.6);
    expect(high.terrainMaxSegments).toBe(128);

    expect(medium.maxPixelRatio).toBe(1.5);
    expect(medium.shadows).toBe(true);
    expect(medium.shadowMapSize).toBe(1024);
    expect(low.maxPixelRatio).toBe(1.25);
    expect(low.antialias).toBe(false);
    expect(low.shadows).toBe(false);
    expect(low.shadowMapSize).toBe(0);

    expect(high.maxPixelRatio).toBeGreaterThan(medium.maxPixelRatio);
    expect(medium.maxPixelRatio).toBeGreaterThan(low.maxPixelRatio);
    expect(high.shadowMapSize).toBeGreaterThan(medium.shadowMapSize);
    expect(high.terrainCellSize).toBeLessThan(medium.terrainCellSize);
    expect(medium.terrainCellSize).toBeLessThan(low.terrainCellSize);
    expect(high.dustCapacity).toBe(26);
    expect(medium.dustCapacity).toBe(18);
    expect(low.dustCapacity).toBe(0);
    expect(DUST_BUDGETS).toEqual({ high: 26, medium: 18, low: 0 });
    expect(QUALITY_PROFILES.high.dustCapacity).toBe(DUST_BUDGETS.high);
    expect(QUALITY_PROFILES.medium.dustCapacity).toBe(DUST_BUDGETS.medium);
    expect(QUALITY_PROFILES.low.dustCapacity).toBe(DUST_BUDGETS.low);

    for (const key of ['trees', 'rocks', 'grass'] as const) {
      expect(SCATTER_BUDGETS.high[key]).toBeGreaterThan(SCATTER_BUDGETS.medium[key]);
      expect(SCATTER_BUDGETS.medium[key]).toBeGreaterThan(SCATTER_BUDGETS.low[key]);
    }
    expect(AMBIENT.cloudBudgets.high).toBeGreaterThan(AMBIENT.cloudBudgets.medium);
    expect(AMBIENT.cloudBudgets.medium).toBeGreaterThan(AMBIENT.cloudBudgets.low);
  });

  it('sceglie il tier iniziale da dispositivo, viewport e Save-Data', () => {
    expect(selectQuality(DESKTOP).tier).toBe('high');

    // Save-Data chiede il risparmio dati anche su desktop: si parte dal tier basso.
    expect(selectQuality({ ...DESKTOP, saveData: true }).tier).toBe('low');
    expect(selectQuality({ ...DESKTOP, hardwareConcurrency: 2 }).tier).toBe('low');
    expect(selectQuality({ ...DESKTOP, deviceMemory: 2 }).tier).toBe('low');
    expect(selectQuality({ ...DESKTOP, saveData: true, viewportWidth: 390 }).tier).toBe('low');

    expect(selectQuality({ ...DESKTOP, coarsePointer: true }).tier).toBe('medium');
    expect(selectQuality({ ...DESKTOP, viewportWidth: 390 }).tier).toBe('medium');
    expect(selectQuality({ ...DESKTOP, deviceMemory: 4 }).tier).toBe('medium');
    expect(selectQuality({ ...DESKTOP, hardwareConcurrency: 4 }).tier).toBe('medium');
    expect(selectQuality({ ...DESKTOP, hardwareConcurrency: 3, deviceMemory: 8 }).tier).toBe(
      'medium',
    );

    expect(selectQuality({ ...DESKTOP, hardwareConcurrency: null, deviceMemory: null }).tier).toBe(
      'high',
    );
    expect(
      selectQuality({
        ...DESKTOP,
        hardwareConcurrency: null,
        deviceMemory: null,
        viewportWidth: 900,
      }).tier,
    ).toBe('medium');
  });
});
