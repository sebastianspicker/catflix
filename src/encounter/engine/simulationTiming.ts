import type { EncounterBeat, SceneScore, SimulationPreferences } from "../../domain";
import { clamp } from "./simulationMath";

export const isLowMotion = (preferences: SimulationPreferences): boolean => preferences.sceneMotionMode === "low";

type SceneBehavior = SceneScore["behaviors"][number];
export const behaviorSegments = (score: SceneScore, cycle: number, continuous: boolean, seedPhase = 0): { behavior: SceneBehavior; duration: number }[] => score.behaviors.map((behavior, index) => {
  const [minimum, maximum] = behavior.durationMs;
  const authoredDuration = minimum + (maximum - minimum) * (Math.abs(Math.sin((index + 1) * 91.7 + cycle * 53.1 + score.durationMs * .0001 + seedPhase * .0013)) % 1);
  return { behavior, duration: continuous && ["perching", "gliding", "landed", "sheltering", "resting"].includes(behavior.state) ? Math.min(authoredDuration, 900) : authoredDuration };
});

/** Walks cycles from 0, each seeded by its index, so the schedule is deterministic but no two cycles repeat. */
export function behaviorAt(score: SceneScore, timeMs: number, continuous: boolean, seedPhase = 0): { behavior: SceneBehavior; progress: number; cycle: number; index: number; durationMs: number } {
  let cursor = Number.isFinite(timeMs) ? Math.max(0, timeMs) : 0; // a NaN cursor would never land in a segment
  for (let cycle = 0; ; cycle += 1) {
    const segments = behaviorSegments(score, cycle, continuous, seedPhase), first = segments[0];
    if (!first) throw new Error(`Scene ${score.id} has no behaviour.`);
    // Without a positive length this loop would never reach the requested time.
    if (!(segments.reduce((total, segment) => total + segment.duration, 0) > 0)) return { behavior: first.behavior, progress: 0, cycle, index: 0, durationMs: 0 };
    for (const [index, segment] of segments.entries()) { if (cursor <= segment.duration) return { behavior: segment.behavior, progress: clamp(cursor / segment.duration, 0, 1), cycle, index, durationMs: segment.duration }; cursor -= segment.duration; }
  }
}

export const sceneBeatAt = (score: SceneScore, timeMs: number): { beat: EncounterBeat; progress: number } => {
  const weights = score.encounter.map((beat) => (beat.durationMs[0] + beat.durationMs[1]) / 2), total = weights.reduce((sum, value) => sum + value, 0);
  let cursor = Math.min(timeMs, score.durationMs - Number.EPSILON) / score.durationMs * total;
  for (let index = 0; index < score.encounter.length; index += 1) {
    const weight = weights.at(index), beat = score.encounter.at(index);
    if (weight === undefined || beat === undefined) break;
    if (cursor < weight) return { beat, progress: clamp(cursor / weight, 0, 1) };
    cursor -= weight;
  }
  return { beat: score.encounter.at(-1) ?? score.encounter[0]!, progress: 1 };
};
export const scenePhaseAt = (score: SceneScore, timeMs: number): EncounterBeat => sceneBeatAt(score, timeMs).beat;
/** When the first beat of a phase begins, in milliseconds of the scene. */
export const beatStartMs = (score: SceneScore, phase: EncounterBeat["phase"]): number => {
  const weights = score.encounter.map((beat) => (beat.durationMs[0] + beat.durationMs[1]) / 2), total = weights.reduce((sum, value) => sum + value, 0), index = score.encounter.findIndex((beat) => beat.phase === phase);
  return index < 0 ? Infinity : weights.slice(0, index).reduce((sum, value) => sum + value, 0) / total * score.durationMs;
};
