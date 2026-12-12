// Copyright (C) 2026 Vítor Geraldes
// SPDX-License-Identifier: GPL-3.0-or-later
/*  Interpolation of numeric records (C672 section 7): the kit moves from one
 *  engine-derived state to the next and never invents one.  Pure; a reduced-
 *  motion request makes every transition a cut.
 */

export type NumRecord = Record<string, number>;

/** Smooth ease in and out on [0, 1]. */
export function ease(t: number): number {
  const u = Math.min(1, Math.max(0, t));
  return u * u * (3 - 2 * u);
}

/** from + (to - from) * k, key by key.  A key absent from `from` starts at its `to`. */
export function lerpRecord(from: NumRecord, to: NumRecord, k: number): NumRecord {
  const out: NumRecord = {};
  for (const key of Object.keys(to)) {
    const b = to[key]!;
    const a = Object.prototype.hasOwnProperty.call(from, key) ? from[key]! : b;
    out[key] = a + (b - a) * k;
  }
  return out;
}

export interface Tween {
  /** advance by dt seconds and return the current record */
  step(dt: number): NumRecord;
  current(): NumRecord;
  done(): boolean;
  /** start a new transition from the present value */
  retarget(to: NumRecord): void;
}

export function createTween(start: NumRecord, opts: { duration?: number; reducedMotion?: boolean } = {}): Tween {
  const duration = opts.duration ?? 0.8;
  const reduced = () => opts.reducedMotion === true;
  let from = start, to = start, cur = start, elapsed = duration;
  return {
    step(dt) {
      if (elapsed < duration) {
        elapsed = Math.min(duration, elapsed + Math.max(0, dt));
        cur = lerpRecord(from, to, ease(elapsed / duration));
      }
      return cur;
    },
    current: () => cur,
    done: () => elapsed >= duration,
    retarget(next) {
      if (reduced() || duration <= 0) {
        from = to = cur = next;
        elapsed = duration;
        return;
      }
      from = cur;
      to = next;
      elapsed = 0;
    },
  };
}
