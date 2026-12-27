import * as THREE from 'three';
import type { JourneyRoute, RouteSampleTarget } from '../scene/route.ts';
import type { DriveFrame, DriveSource } from './DriveSource.ts';

/** Taratura dello smorzamento e delle soglie di aggancio del drive. */
export const DRIVE_TUNING = {
  /** Pulsazione (1/s) dello smorzamento critico del progresso: niente overshoot. */
  smoothing: 3.6,
  /** Delta massimo (s) accettato in un update: evita salti dopo tab in background. */
  maxDelta: 0.1,
  /** Sotto queste soglie il drive si aggancia esattamente al target. */
  settleProgress: 0.001,
  settleVelocity: 0.004,
  /** Velocità di imbardata (rad/s) normalizzata in sterzo [-1, 1]. */
  steeringYawRate: 1.6,
  /** Smorzamento (1/s) di accelerazione e sterzo. */
  accelerationDamping: 12,
  steeringDamping: 7,
  settleAcceleration: 0.02,
  settleSteering: 0.002,
} as const;

export interface ScrollDriveSourceOptions {
  readonly route: JourneyRoute;
  /** Progresso bersaglio (0..1) dallo scroll reale, non smorzato. */
  readonly getTargetU: () => number;
  /** Pulsazione dello smorzamento critico (default `DRIVE_TUNING.smoothing`). */
  readonly smoothing?: number;
  /** Se true, il drive si aggancia subito al target senza inerzia (reduced motion). */
  readonly reducedMotion?: () => boolean;
}

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}

function readHeading(forward: THREE.Vector3): number {
  return Math.atan2(forward.x, -forward.z);
}

function wrapAngle(angle: number): number {
  return Number.isFinite(angle) ? Math.atan2(Math.sin(angle), Math.cos(angle)) : 0;
}

/** Smorzamento esponenziale indipendente dal frame rate. */
function damp(current: number, target: number, lambda: number, dt: number): number {
  return current + (target - current) * (1 - Math.exp(-lambda * dt));
}

/**
 * Drive guidato dallo scroll: insegue `getTargetU()` con uno smorzamento critico
 * indipendente dal frame rate. È l'unico punto in cui lo scroll viene reso elastico:
 * la UI resta sullo scroll reale. Alla creazione si aggancia subito al target
 * (refresh a metà pagina senza salti); in reduced motion si aggancia a ogni update.
 */
export class ScrollDriveSource implements DriveSource {
  private readonly route: JourneyRoute;
  private readonly getTargetU: () => number;
  private readonly reducedMotion: () => boolean;
  private readonly omega: number;
  private readonly frame: DriveFrame;
  /** Bersaglio riusabile del campionamento: nessuna allocazione per frame. */
  private readonly sample: RouteSampleTarget = {
    position: new THREE.Vector3(),
    tangent: new THREE.Vector3(),
    right: new THREE.Vector3(),
    distance: 0,
    progress: 0,
  };

  private progress: number;
  private velocity = 0;
  private heading = 0;
  private acceleration = 0;
  private steering = 0;
  private settled = true;
  private disposed = false;

  constructor(options: ScrollDriveSourceOptions) {
    this.route = options.route;
    this.getTargetU = options.getTargetU;
    const smoothing = options.smoothing ?? DRIVE_TUNING.smoothing;
    this.omega = Number.isFinite(smoothing) && smoothing > 0 ? smoothing : DRIVE_TUNING.smoothing;
    this.reducedMotion = options.reducedMotion ?? (() => false);
    this.progress = this.readTarget();
    this.frame = {
      position: new THREE.Vector3(),
      forward: new THREE.Vector3(0, 0, -1),
      speed: 0,
      acceleration: 0,
      steering: 0,
      progress: this.progress,
      targetProgress: this.progress,
    };
    this.writePose();
  }

  /** True quando progresso, velocità, accelerazione e sterzo sono a riposo sul target. */
  get isSettled(): boolean {
    return this.settled;
  }

  update(deltaSeconds: number): DriveFrame {
    if (this.disposed) {
      return this.frame;
    }

    const target = this.readTarget();
    const dt = Number.isFinite(deltaSeconds)
      ? Math.min(Math.max(deltaSeconds, 0), DRIVE_TUNING.maxDelta)
      : 0;

    if (this.reducedMotion()) {
      this.progress = target;
      this.velocity = 0;
      this.acceleration = 0;
      this.steering = 0;
      this.settled = true;
      this.frame.targetProgress = target;
      this.writePose();
      return this.frame;
    }

    const previousHeading = this.heading;

    if (dt > 0) {
      const offset = this.progress - target;
      if (
        Math.abs(offset) <= DRIVE_TUNING.settleProgress &&
        Math.abs(this.velocity) <= DRIVE_TUNING.settleVelocity
      ) {
        this.progress = target;
        this.velocity = 0;
      } else {
        // Soluzione esatta dello smorzatore critico: stabile per qualunque dt.
        const decay = Math.exp(-this.omega * dt);
        const push = (this.velocity + this.omega * offset) * dt;
        const next = target + (offset + push) * decay;
        const nextVelocity = (this.velocity - this.omega * push) * decay;

        if (!Number.isFinite(next) || !Number.isFinite(nextVelocity)) {
          this.progress = target;
          this.velocity = 0;
        } else if (next <= 0) {
          this.progress = 0;
          this.velocity = 0;
        } else if (next >= 1) {
          this.progress = 1;
          this.velocity = 0;
        } else {
          this.progress = next;
          this.velocity = nextVelocity;
        }
      }
    }

    const sample = this.sampleAtProgress();
    const heading = readHeading(sample.tangent);

    // Accelerazione analitica dello smorzatore critico: -2ωv - ω²(dx), smorzata sul frame.
    const rawAcceleration =
      (-2 * this.omega * this.velocity - this.omega * this.omega * (this.progress - target)) *
      this.route.length;
    if (dt > 0) {
      this.acceleration = damp(
        this.acceleration,
        rawAcceleration,
        DRIVE_TUNING.accelerationDamping,
        dt,
      );
      if (Math.abs(this.acceleration) < DRIVE_TUNING.settleAcceleration) {
        this.acceleration = 0;
      }

      const yawRate = wrapAngle(heading - previousHeading) / dt;
      const wantedSteering = Math.min(1, Math.max(-1, yawRate / DRIVE_TUNING.steeringYawRate));
      this.steering = damp(this.steering, wantedSteering, DRIVE_TUNING.steeringDamping, dt);
      if (Math.abs(this.steering) < DRIVE_TUNING.settleSteering) {
        this.steering = 0;
      }
    }

    this.heading = heading;
    this.frame.position.copy(sample.position);
    this.frame.forward.copy(sample.tangent);
    this.frame.speed = this.velocity * this.route.length;
    this.frame.acceleration = this.acceleration;
    this.frame.steering = this.steering;
    this.frame.progress = this.progress;
    this.frame.targetProgress = target;
    this.settled =
      this.progress === target &&
      this.velocity === 0 &&
      this.acceleration === 0 &&
      this.steering === 0;
    return this.frame;
  }

  dispose(): void {
    this.disposed = true;
  }

  private readTarget(): number {
    const raw = this.getTargetU();
    return Number.isFinite(raw) ? clamp01(raw) : 0;
  }

  private sampleAtProgress(): RouteSampleTarget {
    this.route.writeSampleAt(this.progress, this.sample);
    return this.sample;
  }

  private writePose(): void {
    const sample = this.sampleAtProgress();
    this.heading = readHeading(sample.tangent);
    this.frame.position.copy(sample.position);
    this.frame.forward.copy(sample.tangent);
    this.frame.speed = this.velocity * this.route.length;
    this.frame.acceleration = this.acceleration;
    this.frame.steering = this.steering;
    this.frame.progress = this.progress;
  }
}
