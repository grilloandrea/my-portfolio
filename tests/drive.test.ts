import { describe, expect, it } from 'vitest';
import { stops } from '@/content/journey';
import { DRIVE_TUNING, ScrollDriveSource } from '@/drive/ScrollDriveSource';
import { buildRoute, type JourneyRoute } from '@/scene/route';
import { createAnchorLayout, mapScrollToU, type AnchorLayout } from '@/scroll/anchors';

const route = buildRoute(stops);
const STEP = 1 / 60;

function advance(drive: ScrollDriveSource, seconds: number, step = STEP): void {
  const steps = Math.max(1, Math.round(seconds / step));
  for (let index = 0; index < steps; index += 1) {
    drive.update(step);
  }
}

function expectFiniteFrame(drive: ScrollDriveSource, currentRoute: JourneyRoute = route): void {
  const frame = drive.update(0);
  expect(Number.isFinite(frame.position.x)).toBe(true);
  expect(Number.isFinite(frame.position.y)).toBe(true);
  expect(Number.isFinite(frame.position.z)).toBe(true);
  expect(Number.isFinite(frame.forward.x)).toBe(true);
  expect(Number.isFinite(frame.forward.y)).toBe(true);
  expect(Number.isFinite(frame.forward.z)).toBe(true);
  expect(Math.hypot(frame.forward.x, frame.forward.y, frame.forward.z)).toBeCloseTo(1, 5);
  expect(Number.isFinite(frame.speed)).toBe(true);
  expect(Number.isFinite(frame.acceleration)).toBe(true);
  expect(Number.isFinite(frame.steering)).toBe(true);
  expect(Number.isFinite(frame.progress)).toBe(true);
  expect(frame.progress).toBeGreaterThanOrEqual(0);
  expect(frame.progress).toBeLessThanOrEqual(1);
  expect(frame.steering).toBeGreaterThanOrEqual(-1);
  expect(frame.steering).toBeLessThanOrEqual(1);
  const sample = currentRoute.sampleAt(frame.progress);
  expect(frame.position.distanceTo(sample.position)).toBeLessThan(1e-6);
}

describe('ScrollDriveSource', () => {
  it('si aggancia subito al target iniziale (refresh a metà pagina senza salti)', () => {
    const drive = new ScrollDriveSource({ route, getTargetU: () => 0.5 });
    const frame = drive.update(0);
    const sample = route.sampleAt(0.5);

    expect(frame.progress).toBe(0.5);
    expect(frame.position.distanceTo(sample.position)).toBeLessThan(1e-9);
    expect(frame.forward.distanceTo(sample.tangent)).toBeLessThan(1e-9);
    expect(frame.speed).toBe(0);
    expect(frame.acceleration).toBe(0);
    expect(frame.steering).toBe(0);
    expect(drive.isSettled).toBe(true);
    expectFiniteFrame(drive);
  });

  it('insegue il target con smorzamento critico, senza overshoot e senza NaN', () => {
    let target = 0;
    const drive = new ScrollDriveSource({ route, getTargetU: () => target });
    expect(drive.update(0).progress).toBe(0);

    target = 0.75;
    let previous = 0;
    let peakSpeed = 0;
    for (let index = 0; index < 60; index += 1) {
      const frame = drive.update(STEP);
      expect(Number.isFinite(frame.progress)).toBe(true);
      expect(frame.progress).toBeGreaterThanOrEqual(previous);
      expect(frame.progress).toBeLessThanOrEqual(0.75);
      expect(frame.speed).toBeGreaterThanOrEqual(0);
      expect(Math.abs(frame.acceleration)).toBeLessThan(1000);
      peakSpeed = Math.max(peakSpeed, frame.speed);
      previous = frame.progress;
    }
    expect(previous).toBeGreaterThan(0.5);
    expect(previous).toBeLessThan(0.75);
    expect(peakSpeed).toBeGreaterThan(0);
    expect(drive.isSettled).toBe(false);

    advance(drive, 4);
    const settled = drive.update(0);
    expect(settled.progress).toBe(0.75);
    expect(settled.speed).toBe(0);
    expect(settled.acceleration).toBe(0);
    expect(settled.steering).toBe(0);
    expect(drive.isSettled).toBe(true);
    expect(settled.position.distanceTo(route.sampleAt(0.75).position)).toBeLessThan(1e-9);
    expectFiniteFrame(drive);
  });

  it('è indipendente dal frame rate', () => {
    let target = 0;
    const coarse = new ScrollDriveSource({ route, getTargetU: () => target });
    const fine = new ScrollDriveSource({ route, getTargetU: () => target });
    target = 0.8;

    advance(coarse, 0.9, 1 / 30);
    advance(fine, 0.9, 1 / 120);

    const coarseFrame = coarse.update(0);
    const fineFrame = fine.update(0);
    expect(coarseFrame.progress).toBeCloseTo(fineFrame.progress, 2);
    expect(Math.abs(coarseFrame.progress - fineFrame.progress)).toBeLessThan(0.005);
    expect(coarseFrame.speed).toBeCloseTo(fineFrame.speed, 0);
    expect(Math.abs(coarseFrame.position.distanceTo(fineFrame.position))).toBeLessThan(0.5);

    advance(coarse, 3, 1 / 30);
    advance(fine, 3, 1 / 120);
    expect(finalProgress(coarse)).toBeCloseTo(finalProgress(fine), 3);
  });

  it('clampa target e delta non validi senza produrre NaN', () => {
    let target = Number.NaN;
    const drive = new ScrollDriveSource({ route, getTargetU: () => target });
    expect(drive.update(STEP).progress).toBe(0);

    target = 7;
    for (const delta of [Number.NaN, -1, 0, 1e9, Number.POSITIVE_INFINITY, STEP]) {
      const frame = drive.update(delta);
      expect(Number.isFinite(frame.progress)).toBe(true);
      expect(frame.progress).toBeGreaterThanOrEqual(0);
      expect(frame.progress).toBeLessThanOrEqual(1);
      expectFiniteFrame(drive);
    }
    advance(drive, 3);
    expect(drive.update(0).progress).toBe(1);
    expect(drive.isSettled).toBe(true);

    target = -4;
    advance(drive, 4);
    expect(drive.update(0).progress).toBe(0);
    expect(drive.isSettled).toBe(true);
    expectFiniteFrame(drive);

    target = 0.4;
    advance(drive, 4);
    expect(drive.update(0).progress).toBeCloseTo(0.4, 9);
    expect(drive.isSettled).toBe(true);
  });

  it('cambia segno a velocità e sterzo in retromarcia e li azzera a riposo', () => {
    let target = 0.6;
    const drive = new ScrollDriveSource({ route, getTargetU: () => target });
    expect(drive.update(0).progress).toBe(0.6);

    target = 0.2;
    let sawReverseSpeed = false;
    let maxBraking = 0;
    for (let index = 0; index < 45; index += 1) {
      const frame = drive.update(STEP);
      if (frame.speed < 0) {
        sawReverseSpeed = true;
      }
      maxBraking = Math.max(maxBraking, Math.abs(frame.acceleration));
      expect(Math.abs(frame.steering)).toBeLessThanOrEqual(1);
      expect(Number.isFinite(frame.acceleration)).toBe(true);
    }
    expect(sawReverseSpeed).toBe(true);
    expect(maxBraking).toBeGreaterThan(0);

    advance(drive, 4);
    const rest = drive.update(0);
    expect(rest.progress).toBe(0.2);
    expect(rest.speed).toBe(0);
    expect(rest.acceleration).toBe(0);
    expect(rest.steering).toBe(0);
    expect(drive.isSettled).toBe(true);

    target = 1;
    let sawForwardSpeed = false;
    for (let index = 0; index < 45; index += 1) {
      const frame = drive.update(STEP);
      if (frame.speed > 0) {
        sawForwardSpeed = true;
      }
    }
    expect(sawForwardSpeed).toBe(true);
    expect(drive.update(0).speed).toBeGreaterThan(0);
  });

  it('in reduced motion si aggancia al target senza inerzia', () => {
    let target = 0.1;
    const drive = new ScrollDriveSource({
      route,
      getTargetU: () => target,
      reducedMotion: () => true,
    });
    expect(drive.update(STEP).progress).toBe(0.1);

    target = 0.9;
    const frame = drive.update(STEP);
    expect(frame.progress).toBe(0.9);
    expect(frame.speed).toBe(0);
    expect(frame.acceleration).toBe(0);
    expect(frame.steering).toBe(0);
    expect(frame.position.distanceTo(route.sampleAt(0.9).position)).toBeLessThan(1e-9);
    expect(drive.isSettled).toBe(true);
    expectFiniteFrame(drive);
  });

  it('dispose è idempotente e congela il frame', () => {
    let target = 0.3;
    const drive = new ScrollDriveSource({ route, getTargetU: () => target });
    advance(drive, 0.2);
    const snapshot = drive.update(0).progress;
    drive.dispose();
    drive.dispose();
    target = 1;
    advance(drive, 0.5);
    const frame = drive.update(STEP);
    expect(frame.progress).toBe(snapshot);
    expect(Number.isFinite(frame.position.x)).toBe(true);
  });

  it('sincronizza lo scroll mappato dalle ancore con il movimento smorzato', () => {
    const progress = route.stops.map((stop) => stop.progress);
    const layout: AnchorLayout = createAnchorLayout(
      [
        { id: 'hero', top: 0, scrollMarginTop: 0, progress: progress[0] ?? 0 },
        { id: 'about', top: 380, scrollMarginTop: 0, progress: progress[1] ?? 0 },
        { id: 'experience', top: 1450, scrollMarginTop: 0, progress: progress[2] ?? 0 },
        { id: 'projects', top: 2100, scrollMarginTop: 0, progress: progress[3] ?? 0 },
        { id: 'contact', top: 3300, scrollMarginTop: 0, progress: progress[4] ?? 0 },
      ],
      3600,
    );
    let scrollY = 0;
    const drive = new ScrollDriveSource({
      route,
      getTargetU: () => mapScrollToU(layout, scrollY),
    });
    expect(drive.update(0).progress).toBe(0);

    scrollY = 2000;
    const wanted = mapScrollToU(layout, 2000);
    advance(drive, 4);
    let frame = drive.update(0);
    expect(frame.progress).toBeCloseTo(wanted, 4);
    expect(drive.isSettled).toBe(true);
    expectFiniteFrame(drive);

    // Scroll veloce all'indietro: il drive torna al nuovo target senza NaN.
    scrollY = 600;
    const back = mapScrollToU(layout, 600);
    advance(drive, 0.25);
    frame = drive.update(0);
    expect(frame.progress).toBeGreaterThan(back);
    expect(frame.progress).toBeLessThan(wanted);
    expect(frame.speed).toBeLessThan(0);
    advance(drive, 4);
    frame = drive.update(0);
    expect(frame.progress).toBeCloseTo(back, 4);
    expect(drive.isSettled).toBe(true);
    expectFiniteFrame(drive);
  });
});

function finalProgress(drive: ScrollDriveSource): number {
  return drive.update(0).progress;
}

describe('DRIVE_TUNING', () => {
  it('espone una taratura finita e positiva', () => {
    expect(DRIVE_TUNING.smoothing).toBeGreaterThan(0);
    expect(DRIVE_TUNING.maxDelta).toBeGreaterThan(0);
    expect(DRIVE_TUNING.settleProgress).toBeGreaterThan(0);
    expect(DRIVE_TUNING.steeringYawRate).toBeGreaterThan(0);
  });
});
