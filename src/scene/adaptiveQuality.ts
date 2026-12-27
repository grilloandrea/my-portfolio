import type { QualityTier } from './quality.ts';

const TIER_ORDER: readonly QualityTier[] = ['low', 'medium', 'high'];

function tierIndex(tier: QualityTier): number {
  const index = TIER_ORDER.indexOf(tier);
  return index < 0 ? 0 : index;
}

/**
 * Parametri dell'adattamento qualità basato sul frame time.
 *
 * - `downThresholdMs` (22 ms ≈ 45 fps) e `upThresholdMs` (14.5 ms ≈ 69 fps) sono
 *   separati da una fascia morta: a 60 fps (16,7 ms) il tier non cambia mai.
 * - Una finestra vale solo con almeno `windowFrames` frame e `windowMs` di frame
 *   attivi; servono `downgradeWindows` finestre lente consecutive per scendere e
 *   `upgradeWindows` finestre veloci consecutive per risalire.
 * - Dopo ogni cambio c'è un cooldown di frame attivi; un tier già recuperato una
 *   volta e poi abbandonato di nuovo viene bloccato, così il tier non può
 *   oscillare avanti e indietro nella stessa sessione.
 */
export const ADAPTIVE_QUALITY = {
  downThresholdMs: 22,
  upThresholdMs: 14.5,
  windowMs: 900,
  windowFrames: 30,
  downgradeWindows: 2,
  upgradeWindows: 4,
  cooldownMs: 2500,
  maxSampleMs: 250,
} as const;

export interface AdaptiveQualityOptions {
  /** Tier massimo raggiungibile (di norma quello iniziale). */
  readonly ceiling: QualityTier;
  /** Tier di partenza (default: `ceiling`). */
  readonly start?: QualityTier;
  /** Tier minimo (default: `'low'`). */
  readonly min?: QualityTier;
  readonly downThresholdMs?: number;
  readonly upThresholdMs?: number;
  readonly windowMs?: number;
  readonly windowFrames?: number;
  readonly downgradeWindows?: number;
  readonly upgradeWindows?: number;
  readonly cooldownMs?: number;
  readonly maxSampleMs?: number;
}

export interface AdaptiveQualityController {
  /** Tier attivo. */
  readonly tier: QualityTier;
  /** Tier massimo (iniziale). */
  readonly ceiling: QualityTier;
  /** Numero di cambi tier avvenuti (per HUD/test). */
  readonly changes: number;
  /** Media (ms) dell'ultima finestra valutata, `null` se nessuna. */
  readonly lastAverageMs: number | null;
  /**
   * Registra il frame time (ms) di un frame attivo. Restituisce il nuovo tier
   * quando il controller decide un cambio, altrimenti `null`.
   */
  record(frameMs: number): QualityTier | null;
  /** Azzera finestra, streak e cooldown (es. tab nascosta/ripresa); conserva tier e memoria. */
  reset(): void;
}

/**
 * Controller puro (nessun DOM/Three) della qualità adattiva. Riceve i frame time
 * dei soli frame attivi e propone un tier più basso (o un recupero) con isteresi.
 */
export function createAdaptiveQuality(options: AdaptiveQualityOptions): AdaptiveQualityController {
  const params = {
    downThresholdMs: options.downThresholdMs ?? ADAPTIVE_QUALITY.downThresholdMs,
    upThresholdMs: options.upThresholdMs ?? ADAPTIVE_QUALITY.upThresholdMs,
    windowMs: options.windowMs ?? ADAPTIVE_QUALITY.windowMs,
    windowFrames: options.windowFrames ?? ADAPTIVE_QUALITY.windowFrames,
    downgradeWindows: options.downgradeWindows ?? ADAPTIVE_QUALITY.downgradeWindows,
    upgradeWindows: options.upgradeWindows ?? ADAPTIVE_QUALITY.upgradeWindows,
    cooldownMs: options.cooldownMs ?? ADAPTIVE_QUALITY.cooldownMs,
    maxSampleMs: options.maxSampleMs ?? ADAPTIVE_QUALITY.maxSampleMs,
  };

  const ceilingIndex = tierIndex(options.ceiling);
  const startTier = options.start ?? options.ceiling;
  let currentIndex = Math.min(ceilingIndex, tierIndex(startTier));
  const minIndex = Math.min(currentIndex, tierIndex(options.min ?? 'low'));

  const recoveryUsed = new Set<number>();
  const blocked = new Set<number>();

  let frames = 0;
  let totalMs = 0;
  let slowStreak = 0;
  let fastStreak = 0;
  let cooldownRemainingMs = 0;
  let changes = 0;
  let lastAverageMs: number | null = null;

  const resetWindow = (): void => {
    frames = 0;
    totalMs = 0;
  };

  const resetStreaks = (): void => {
    slowStreak = 0;
    fastStreak = 0;
  };

  return {
    get tier(): QualityTier {
      return TIER_ORDER[currentIndex] ?? 'low';
    },

    get ceiling(): QualityTier {
      return TIER_ORDER[ceilingIndex] ?? 'low';
    },

    get changes(): number {
      return changes;
    },

    get lastAverageMs(): number | null {
      return lastAverageMs;
    },

    record(frameMs: number): QualityTier | null {
      if (!Number.isFinite(frameMs) || frameMs <= 0) {
        return null;
      }
      const sample = Math.min(frameMs, params.maxSampleMs);

      if (cooldownRemainingMs > 0) {
        cooldownRemainingMs = Math.max(0, cooldownRemainingMs - sample);
        if (cooldownRemainingMs > 0) {
          return null;
        }
        resetWindow();
      }

      frames += 1;
      totalMs += sample;
      if (frames < params.windowFrames || totalMs < params.windowMs) {
        return null;
      }

      const average = totalMs / frames;
      lastAverageMs = average;
      resetWindow();

      if (average > params.downThresholdMs) {
        slowStreak += 1;
        fastStreak = 0;
      } else if (average < params.upThresholdMs) {
        fastStreak += 1;
        slowStreak = 0;
      } else {
        // Fascia morta: nessuna evidenza, si azzerano entrambe le serie.
        resetStreaks();
      }

      if (slowStreak >= params.downgradeWindows && currentIndex > minIndex) {
        if (recoveryUsed.has(currentIndex)) {
          blocked.add(currentIndex);
        }
        currentIndex -= 1;
        resetStreaks();
        cooldownRemainingMs = params.cooldownMs;
        changes += 1;
        return TIER_ORDER[currentIndex] ?? null;
      }

      if (fastStreak >= params.upgradeWindows && currentIndex < ceilingIndex) {
        const nextIndex = currentIndex + 1;
        if (blocked.has(nextIndex)) {
          fastStreak = 0;
          return null;
        }
        currentIndex = nextIndex;
        recoveryUsed.add(nextIndex);
        resetStreaks();
        cooldownRemainingMs = params.cooldownMs;
        changes += 1;
        return TIER_ORDER[currentIndex] ?? null;
      }

      return null;
    },

    reset(): void {
      resetWindow();
      resetStreaks();
      cooldownRemainingMs = 0;
    },
  };
}
