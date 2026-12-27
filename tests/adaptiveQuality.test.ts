import { describe, expect, it } from 'vitest';
import {
  ADAPTIVE_QUALITY,
  createAdaptiveQuality,
  type AdaptiveQualityController,
} from '@/scene/adaptiveQuality';
import type { QualityTier } from '@/scene/quality';

/** Frame necessari a completare una finestra a un dato frame time (ms). */
function windowFrames(frameMs: number): number {
  return Math.max(ADAPTIVE_QUALITY.windowFrames, Math.ceil(ADAPTIVE_QUALITY.windowMs / frameMs));
}

interface TimedChange {
  readonly frame: number;
  readonly tier: QualityTier;
}

/** Registra `count` frame e restituisce i cambi con l'indice del frame che li ha causati. */
function feed(
  controller: AdaptiveQualityController,
  frameMs: number,
  count: number,
): TimedChange[] {
  const changes: TimedChange[] = [];
  for (let frame = 0; frame < count; frame += 1) {
    const next = controller.record(frameMs);
    if (next) {
      changes.push({ frame, tier: next });
    }
  }
  return changes;
}

describe('createAdaptiveQuality', () => {
  it('parte dal ceiling e resta stabile nella fascia morta (60 fps e valori intermedi)', () => {
    const controller = createAdaptiveQuality({ ceiling: 'high' });
    expect(controller.tier).toBe('high');
    expect(controller.ceiling).toBe('high');

    for (const frameMs of [16.7, 15, 18, 21.5, 14.6, 22]) {
      expect(feed(controller, frameMs, 600)).toEqual([]);
      expect(controller.tier).toBe('high');
    }
    // Input non validi non sporcano finestre o media.
    expect(controller.record(Number.NaN)).toBeNull();
    expect(controller.record(0)).toBeNull();
    expect(controller.record(-8)).toBeNull();
    expect(controller.tier).toBe('high');
    expect(controller.changes).toBe(0);
    expect(controller.lastAverageMs).not.toBeNull();
  });

  it('scende di un tier solo dopo due finestre lente consecutive', () => {
    const controller = createAdaptiveQuality({ ceiling: 'high' });
    const slow = 24;
    const perWindow = windowFrames(slow);
    expect(perWindow).toBe(38);

    // Una sola finestra lenta non basta.
    expect(feed(controller, slow, perWindow)).toEqual([]);
    expect(controller.tier).toBe('high');

    // Una finestra nella fascia morta azzera la serie lenta.
    expect(feed(controller, 16.7, windowFrames(16.7))).toEqual([]);
    expect(feed(controller, slow, perWindow)).toEqual([]);
    expect(controller.tier).toBe('high');

    // La finestra lenta precedente conta come prima della serie: la successiva chiude il cambio.
    const changes = feed(controller, slow, perWindow);
    expect(changes).toEqual([{ frame: perWindow - 1, tier: 'medium' }]);
    expect(controller.tier).toBe('medium');
    expect(controller.changes).toBe(1);
    expect(controller.lastAverageMs).toBeCloseTo(slow, 6);
  });

  it('rispetta il cooldown e si ferma al tier minimo senza scendere oltre', () => {
    const controller = createAdaptiveQuality({ ceiling: 'high' });
    const slow = 24;
    const perWindow = windowFrames(slow);
    const cooldownFrames = Math.ceil(ADAPTIVE_QUALITY.cooldownMs / slow);

    expect(feed(controller, slow, perWindow * 2)).toHaveLength(1);
    expect(controller.tier).toBe('medium');

    // Durante il cooldown i frame lenti vengono ignorati.
    expect(feed(controller, slow, cooldownFrames - 1)).toEqual([]);
    expect(controller.tier).toBe('medium');

    // Fine cooldown + due finestre lente: medio → basso.
    const afterCooldown = feed(controller, slow, 1 + perWindow * 2);
    expect(afterCooldown).toEqual([{ frame: perWindow * 2 - 1, tier: 'low' }]);
    expect(controller.tier).toBe('low');

    // Il tier basso è il pavimento: nessun altro cambio.
    expect(feed(controller, 80, perWindow * 4)).toEqual([]);
    expect(controller.tier).toBe('low');
    expect(controller.changes).toBe(2);
  });

  it('recupera solo con frame molto veloci, con isteresi, e non oscilla dopo il secondo downgrade', () => {
    const controller = createAdaptiveQuality({ ceiling: 'high', start: 'low' });
    const fast = 10;
    const perWindow = windowFrames(fast);
    expect(perWindow).toBe(90);

    // A 16.7 ms (60 fps) non risale: il recupero richiede < 14.5 ms.
    expect(feed(controller, 16.7, 1200)).toEqual([]);
    expect(controller.tier).toBe('low');
    controller.reset();

    // Frame molto veloci: low → medium dopo 4 finestre, poi medium → high dopo cooldown + 4 finestre.
    const up = feed(controller, fast, perWindow * ADAPTIVE_QUALITY.upgradeWindows);
    expect(up).toEqual([
      { frame: perWindow * ADAPTIVE_QUALITY.upgradeWindows - 1, tier: 'medium' },
    ]);
    const cooldownFrames = Math.ceil(ADAPTIVE_QUALITY.cooldownMs / fast);
    const toHigh = feed(
      controller,
      fast,
      cooldownFrames + perWindow * ADAPTIVE_QUALITY.upgradeWindows,
    );
    expect(toHigh.map((change) => change.tier)).toEqual(['high']);
    expect(controller.tier).toBe('high');
    expect(controller.changes).toBe(2);

    // Frame lenti: high → medium (recupero di high già usato → tier bloccato).
    // Il cooldown residuo dell'upgrade viene smaltito prima delle due finestre lente.
    const slow = 24;
    const perSlowWindow = windowFrames(slow);
    const down = feed(
      controller,
      slow,
      Math.ceil(ADAPTIVE_QUALITY.cooldownMs / slow) +
        perSlowWindow * ADAPTIVE_QUALITY.downgradeWindows,
    );
    expect(down.map((change) => change.tier)).toEqual(['medium']);
    expect(controller.tier).toBe('medium');
    expect(controller.changes).toBe(3);

    // Anche con frame velocissimi non torna più su high: nessuna oscillazione.
    expect(feed(controller, fast, 2500)).toEqual([]);
    expect(controller.tier).toBe('medium');
    expect(controller.changes).toBe(3);
  });

  it('reset azzera finestra, serie e cooldown ma conserva tier e memoria', () => {
    const controller = createAdaptiveQuality({ ceiling: 'high' });
    const slow = 24;
    const perWindow = windowFrames(slow);

    expect(feed(controller, slow, perWindow)).toEqual([]);
    controller.reset();
    // La serie lenta accumulata prima del reset non conta più.
    expect(feed(controller, slow, perWindow)).toEqual([]);
    expect(feed(controller, slow, perWindow).map((change) => change.tier)).toEqual(['medium']);
    expect(controller.tier).toBe('medium');

    // Reset durante il cooldown: due finestre lente bastano subito per medio → basso.
    controller.reset();
    const afterReset = feed(controller, slow, perWindow * 2);
    expect(afterReset.map((change) => change.tier)).toEqual(['low']);
    expect(controller.tier).toBe('low');
    controller.reset();
    expect(controller.tier).toBe('low');
  });
});
