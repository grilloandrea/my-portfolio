export type QualityTier = 'high' | 'medium' | 'low';

/** Budget del pool di polvere per tier: capacità fissa, 0 = polvere assente. */
export const DUST_BUDGETS: Readonly<Record<QualityTier, number>> = {
  high: 26,
  medium: 18,
  low: 0,
};

export interface QualityProfile {
  readonly tier: QualityTier;
  readonly maxPixelRatio: number;
  readonly antialias: boolean;
  readonly shadows: boolean;
  readonly shadowMapSize: number;
  readonly terrainCellSize: number;
  readonly terrainMaxSegments: number;
  readonly dustCapacity: number;
}

/**
 * Profili qualità: il tier alto resta quello artistico di riferimento (DPR 1.75,
 * ombre 2048, scatter e nuvole piene). Medio e basso alleggeriscono DPR, ombre,
 * celle del terreno, scatter, nuvole e polvere; l'adattamento runtime può solo
 * scendere dal tier iniziale (vedi `adaptiveQuality.ts`).
 */
export const QUALITY_PROFILES: Readonly<Record<QualityTier, QualityProfile>> = {
  high: {
    tier: 'high',
    maxPixelRatio: 1.75,
    antialias: true,
    shadows: true,
    shadowMapSize: 2048,
    terrainCellSize: 2.6,
    terrainMaxSegments: 128,
    dustCapacity: DUST_BUDGETS.high,
  },
  medium: {
    tier: 'medium',
    maxPixelRatio: 1.5,
    antialias: true,
    shadows: true,
    shadowMapSize: 1024,
    terrainCellSize: 3.2,
    terrainMaxSegments: 104,
    dustCapacity: DUST_BUDGETS.medium,
  },
  low: {
    tier: 'low',
    maxPixelRatio: 1.25,
    antialias: false,
    shadows: false,
    shadowMapSize: 0,
    terrainCellSize: 4,
    terrainMaxSegments: 80,
    dustCapacity: DUST_BUDGETS.low,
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

export interface ResolveQualityOptions {
  /** Caricamento 3D esplicito (Save-Data): il consenso dell'utente supera il risparmio dati. */
  readonly ignoreSaveData?: boolean;
}

export function resolveInitialQuality(options: ResolveQualityOptions = {}): QualityProfile {
  const signals = readQualitySignals();
  return selectQuality(options.ignoreSaveData ? { ...signals, saveData: false } : signals);
}
