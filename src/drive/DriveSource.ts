import type { Vector3 } from 'three';

/**
 * Stato cinematico del veicolo lungo il percorso, in unità mondo.
 * I vettori sono riutilizzati a ogni frame: non conservarli tra un update e l'altro.
 */
export interface DriveFrame {
  /** Punto sul percorso alla progress `progress`. */
  position: Vector3;
  /** Tangente unitaria del percorso, orientata nel senso di marcia. */
  forward: Vector3;
  /** Velocità scalare lungo la tangente (unità/s): negativa in retromarcia. */
  speed: number;
  /** Variazione di velocità (unità/s²). */
  acceleration: number;
  /** Sterzo normalizzato in [-1, 1]: positivo a destra, negativo a sinistra. */
  steering: number;
  /** Progresso ad arco di curva (0..1). */
  progress: number;
  /**
   * Progresso (0..1) richiesto dallo scroll, non smorzato. Opzionale per i
   * DriveFrame sintetici: la camera lo usa per comporre lo shot insieme al
   * layout corrente della UI, mentre posa e movimento restano su `progress`.
   */
  targetProgress?: number;
}

/** Sorgente di movimento del veicolo: V1 usa solo `ScrollDriveSource`. */
export interface DriveSource {
  update(deltaSeconds: number): DriveFrame;
  dispose(): void;
}
