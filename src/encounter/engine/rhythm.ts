import { clamp, seeded01 } from "./simulationMath";

/** The hunting rhythm of prey: a dash, a freeze, a dash. */
export interface RhythmStep { kind: "dash" | "freeze"; progress: number; durationMs: number; index: number }
/** `windDownFromMs` is on the same time line as `timeMs`. */
export interface RhythmOptions { seed: number; continuous: boolean; windDownFromMs?: number }
const CONTINUOUS_FREEZE_MS = 900, WIND_DOWN_DASH_MS = 1_600;

/** The length of one step. Birds use it on its own: their freeze counts from where a flight lands. */
export function stepDurationMs(kind: RhythmStep["kind"], index: number, seed: number, continuous: boolean): number {
  const r = seeded01(index * 12.989 + seed * 78.233), durationMs = kind === "dash" ? 1_000 + 2_000 * Math.sqrt(r) : 2_000 + 4_000 * r ** 4;
  return kind === "freeze" && continuous ? Math.min(durationMs, CONTINUOUS_FREEZE_MS) : durationMs;
}

/** The step of the rhythm at a time, walked from 0, so that it does not depend on how frames are split. Dashes last 1 to 3 s, freezes 2 to 6 s and mostly short ones. */
export function rhythmAt(timeMs: number, { seed, continuous, windDownFromMs = Infinity }: RhythmOptions): RhythmStep {
  const time = Number.isFinite(timeMs) ? Math.max(0, timeMs) : 0;
  for (let index = 0, start = 0; ; index += 1) {
    const kind = index % 2 === 0 ? "dash" : "freeze";
    let durationMs = stepDurationMs(kind, index, seed, continuous);
    // A dash that would run into the wind-down ends where that starts, unless it is short anyway.
    if (kind === "dash" && start + durationMs > windDownFromMs) durationMs = Math.min(durationMs, Math.max(WIND_DOWN_DASH_MS, windDownFromMs - start));
    if (time < start + durationMs) return { kind, progress: clamp((time - start) / durationMs, 0, 1), durationMs, index };
    start += durationMs;
  }
}
