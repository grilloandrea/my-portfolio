export type QualityTier = 'high' | 'medium' | 'low';

export interface QualityProfile {
  readonly tier: QualityTier;
  readonly maxPixelRatio: number;
  readonly antialias: boolean;
  readonly shadows: boolean;
  readonly shadowMapSize: number;
  readonly terrainCellSize: number;
  readonly terrainMaxSegments: number;
}

/** Profili iniziali; la riduzione adattiva con isteresi arriva nel #11. */
export const QUALITY_PROFILES: Readonly<Record<QualityTier, QualityProfile>> = {
  high: {
    tier: 'high',
    maxPixelRatio: 1.75,
    antialias: true,
    shadows: true,
    shadowMapSize: 2048,
    terrainCellSize: 2.6,
    terrainMaxSegments: 128,
  },
  medium: {
    tier: 'medium',
    maxPixelRatio: 1.5,
    antialias: true,
    shadows: true,
    shadowMapSize: 1024,
    terrainCellSize: 3.2,
    terrainMaxSegments: 104,
  },
  low: {
    tier: 'low',
    maxPixelRatio: 1.25,
    antialias: false,
    shadows: false,
    shadowMapSize: 0,
    terrainCellSize: 4,
    terrainMaxSegments: 80,
  },
};

export interface QualitySignals {
  readonly viewportWidth: number;
  readonly coarsePointer: boolean;
  readonly hardwareConcurrency: number | null;
  readonly deviceMemory: number | null;
  readonly saveData: boolean;
}

interface NavigatorWithHints extends Navigator {
  readonly deviceMemory?: number;
  readonly connection?: { readonly saveData?: boolean };
}

export function readQualitySignals(
  win: Window = window,
  nav: Navigator = navigator,
): QualitySignals {
  const hints = nav as NavigatorWithHints;
  const cores = nav.hardwareConcurrency;
  const memory = hints.deviceMemory;

  return {
    viewportWidth: win.innerWidth,
    coarsePointer:
      typeof win.matchMedia === 'function' && win.matchMedia('(pointer: coarse)').matches,
    hardwareConcurrency: Number.isFinite(cores) && cores > 0 ? cores : null,
    deviceMemory:
      typeof memory === 'number' && Number.isFinite(memory) && memory > 0 ? memory : null,
    saveData: hints.connection?.saveData === true,
  };
}

/** Sceglie il tier iniziale in base a dispositivo, viewport e preferenze di risparmio dati. */
export function selectQuality(signals: QualitySignals): QualityProfile {
  if (
    signals.saveData ||
    (signals.deviceMemory !== null && signals.deviceMemory <= 2) ||
    (signals.hardwareConcurrency !== null && signals.hardwareConcurrency <= 2)
  ) {
    return QUALITY_PROFILES.low;
  }

  const compact = signals.coarsePointer || signals.viewportWidth < 1088;
  if (
    compact ||
    (signals.deviceMemory !== null && signals.deviceMemory <= 4) ||
    (signals.hardwareConcurrency !== null && signals.hardwareConcurrency <= 4)
  ) {
    return QUALITY_PROFILES.medium;
  }

  return QUALITY_PROFILES.high;
}

export function resolveInitialQuality(): QualityProfile {
  return selectQuality(readQualitySignals());
}
