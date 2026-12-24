import * as THREE from 'three';
import type { DriveFrame } from '../../drive/DriveSource.ts';
import { ROAD } from '../world/road.ts';
import { CAR_LIGHTING, type CarRig } from './createCar.ts';

/**
 * Taratura visiva del camper: limiti, smorzamenti e soglie di frenata.
 * Il baricentro un po' più alto del van concede qualche grado in più di
 * rollio e beccheggio, con smorzamenti leggermente più morbidi.
 */
export const CAR_DYNAMICS = {
  /** Angolo massimo delle ruote anteriori (rad, ~26.4°) con sterzo normalizzato a ±1. */
  maxSteerAngle: 0.46,
  /** Velocità (unità/s) a cui il carico laterale satura il rollio. */
  rollSpeedRef: 8,
  /** Rollio massimo (rad, ~6.0°): limite invalicabile anche in curve strette. */
  maxRoll: 0.105,
  rollDamping: 7.5,
  /** Accelerazione (unità/s²) a cui il beccheggio satura. */
  pitchAccelRef: 9,
  /** Beccheggio massimo (rad, ~2.9°): affonda in frenata, si alleggerisce in accelerazione. */
  maxPitch: 0.05,
  pitchDamping: 7,
  /** Frenata: accelerazione contraria al moto oltre la soglia, con velocità minima. */
  brakeMinDecel: 2.4,
  brakeMinSpeed: 0.18,
  brakeDamping: 12,
  settleRoll: 0.0005,
  settlePitch: 0.0003,
  settleBrake: 0.001,
  maxDelta: 0.1,
} as const;

export interface CarAnimator {
  /** Aggiorna posa, ruote, sospensioni e luci; `snap` azzera lo smorzamento. */
  update(frame: DriveFrame, deltaSeconds: number, snap?: boolean): void;
  /** True quando rollio, beccheggio e luci hanno raggiunto il target. */
  readonly isSettled: boolean;
  /** True quando il frame corrente chiede luce di stop accesa. */
  readonly isBraking: boolean;
  /** Rotazione firmata delle ruote (rad): negativa in avanti, positiva in retromarcia. */
  readonly wheelAngle: number;
  /** Distanza firmata integrata da `speed × dt` (unità mondo). */
  readonly distance: number;
  readonly roll: number;
  readonly pitch: number;
  /** Intensità normalizzata dello stop (0 = posizione, 1 = frenata). */
  readonly brakeLevel: number;
  dispose(): void;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function damp(current: number, target: number, lambda: number, dt: number): number {
  return current + (target - current) * (1 - Math.exp(-lambda * dt));
}

/** Rollio target (rad): carico laterale `speed × steering`, saturo e limitato. */
export function computeRollTarget(speed: number, steering: number): number {
  const safeSpeed = Number.isFinite(speed) ? speed : 0;
  const safeSteering = Number.isFinite(steering) ? clamp(steering, -1, 1) : 0;
  const load = clamp((safeSpeed / CAR_DYNAMICS.rollSpeedRef) * safeSteering, -1, 1);
  return load === 0 ? 0 : load * CAR_DYNAMICS.maxRoll;
}

/** Beccheggio target (rad): positivo in accelerazione (muso su), negativo in frenata. */
export function computePitchTarget(acceleration: number): number {
  const safeAcceleration = Number.isFinite(acceleration) ? acceleration : 0;
  const load = clamp(safeAcceleration / CAR_DYNAMICS.pitchAccelRef, -1, 1);
  return load === 0 ? 0 : load * CAR_DYNAMICS.maxPitch;
}

/** Luce di stop: 1 se l'accelerazione si oppone al moto oltre la soglia, altrimenti 0. */
export function computeBrakeTarget(speed: number, acceleration: number): number {
  const safeSpeed = Number.isFinite(speed) ? speed : 0;
  const safeAcceleration = Number.isFinite(acceleration) ? acceleration : 0;
  if (Math.abs(safeSpeed) < CAR_DYNAMICS.brakeMinSpeed) {
    return 0;
  }
  const deceleration = -Math.sign(safeSpeed) * safeAcceleration;
  return deceleration > CAR_DYNAMICS.brakeMinDecel ? 1 : 0;
}

/**
 * Animatore del camper: legge `DriveFrame` e aggiorna posa sul percorso,
 * ruote (rotazione = distanza / raggio, sterzo dalle ruote anteriori), rollio,
 * beccheggio e luce di stop. Nessuna fisica: tutti gli stati sono smorzati in
 * modo indipendente dal frame rate; con `snap` si agganciano al target.
 * Non alloca nulla per frame.
 */
export function createCarAnimator(car: CarRig): CarAnimator {
  const rightAxis = new THREE.Vector3();
  const upAxis = new THREE.Vector3();
  const backAxis = new THREE.Vector3();
  const forwardAxis = new THREE.Vector3();
  const basis = new THREE.Matrix4();
  const orientation = new THREE.Quaternion();

  let initialized = false;
  let disposed = false;
  let distance = 0;
  let wheelAngle = 0;
  let roll = 0;
  let pitch = 0;
  let brakeLevel = 0;
  let braking = false;
  let settled = true;

  const applyRootPose = (frame: DriveFrame): void => {
    const { position, forward } = frame;
    if (Number.isFinite(position.x) && Number.isFinite(position.y) && Number.isFinite(position.z)) {
      car.root.position.set(position.x, position.y + ROAD.surfaceLift, position.z);
    }

    if (Number.isFinite(forward.x) && Number.isFinite(forward.y) && Number.isFinite(forward.z)) {
      forwardAxis.copy(forward);
    } else {
      forwardAxis.set(0, 0, -1);
    }
    if (forwardAxis.lengthSq() < 1e-10) {
      forwardAxis.set(0, 0, -1);
    } else {
      forwardAxis.normalize();
    }

    // Asse destro orizzontale: stessa convenzione di `RouteSample.right`.
    rightAxis.set(-forwardAxis.z, 0, forwardAxis.x);
    if (rightAxis.lengthSq() < 1e-8) {
      rightAxis.set(1, 0, 0);
    } else {
      rightAxis.normalize();
    }

    // Terna destrorsa locale: X = destra, Y = normale alla pendenza, Z = −forward.
    backAxis.copy(forwardAxis).multiplyScalar(-1);
    upAxis.crossVectors(backAxis, rightAxis);
    if (upAxis.lengthSq() < 1e-10) {
      upAxis.set(0, 1, 0);
    } else {
      upAxis.normalize();
    }
    basis.makeBasis(rightAxis, upAxis, backAxis);
    orientation.setFromRotationMatrix(basis);
    car.root.quaternion.copy(orientation);
  };

  const api: CarAnimator = {
    update(frame: DriveFrame, deltaSeconds: number, snap = false): void {
      if (disposed) {
        return;
      }

      const dt = Number.isFinite(deltaSeconds) ? clamp(deltaSeconds, 0, CAR_DYNAMICS.maxDelta) : 0;
      const speed = Number.isFinite(frame.speed) ? frame.speed : 0;
      const acceleration = Number.isFinite(frame.acceleration) ? frame.acceleration : 0;
      const steering = Number.isFinite(frame.steering) ? clamp(frame.steering, -1, 1) : 0;
      const snapNow = snap || !initialized;
      initialized = true;

      applyRootPose(frame);

      if (!snap && dt > 0) {
        distance += speed * dt;
        if (!Number.isFinite(distance)) {
          distance = 0;
        }
      }
      wheelAngle = distance === 0 ? 0 : -distance / car.wheelRadius;

      const steerAngle = steering === 0 ? 0 : -steering * CAR_DYNAMICS.maxSteerAngle;
      for (const wheel of car.wheels) {
        if (wheel.front) {
          wheel.pivot.rotation.y = steerAngle;
        }
        wheel.spinner.rotation.x = wheelAngle;
      }

      const rollTarget = computeRollTarget(speed, steering);
      const pitchTarget = computePitchTarget(acceleration);
      const brakeTarget = computeBrakeTarget(speed, acceleration);

      if (snapNow) {
        roll = rollTarget;
        pitch = pitchTarget;
        brakeLevel = brakeTarget;
      } else if (dt > 0) {
        roll =
          Math.abs(rollTarget - roll) <= CAR_DYNAMICS.settleRoll
            ? rollTarget
            : damp(roll, rollTarget, CAR_DYNAMICS.rollDamping, dt);
        pitch =
          Math.abs(pitchTarget - pitch) <= CAR_DYNAMICS.settlePitch
            ? pitchTarget
            : damp(pitch, pitchTarget, CAR_DYNAMICS.pitchDamping, dt);
        brakeLevel =
          Math.abs(brakeTarget - brakeLevel) <= CAR_DYNAMICS.settleBrake
            ? brakeTarget
            : damp(brakeLevel, brakeTarget, CAR_DYNAMICS.brakeDamping, dt);
      }

      roll = roll === 0 ? 0 : clamp(roll, -CAR_DYNAMICS.maxRoll, CAR_DYNAMICS.maxRoll);
      pitch = pitch === 0 ? 0 : clamp(pitch, -CAR_DYNAMICS.maxPitch, CAR_DYNAMICS.maxPitch);
      brakeLevel = brakeLevel === 0 ? 0 : clamp(brakeLevel, 0, 1);

      car.body.rotation.z = roll;
      car.body.rotation.x = pitch;
      car.tailMaterial.emissiveIntensity =
        CAR_LIGHTING.tailBase + (CAR_LIGHTING.tailBrake - CAR_LIGHTING.tailBase) * brakeLevel;

      braking = brakeTarget > 0.5;
      settled =
        snapNow || (roll === rollTarget && pitch === pitchTarget && brakeLevel === brakeTarget);
    },

    get isSettled(): boolean {
      return settled;
    },

    get isBraking(): boolean {
      return braking;
    },

    get wheelAngle(): number {
      return wheelAngle;
    },

    get distance(): number {
      return distance;
    },

    get roll(): number {
      return roll;
    },

    get pitch(): number {
      return pitch;
    },

    get brakeLevel(): number {
      return brakeLevel;
    },

    dispose(): void {
      disposed = true;
    },
  };

  return api;
}
