import type { MutableActor } from "./actorFactory";
import { scenePhaseAt } from "./simulationTiming";
import type { Point, SceneActorSnapshot, SceneEvent, SceneScore, SceneSnapshot, SoundEvent } from "../../domain";

interface SceneSnapshotInput {
  score: SceneScore;
  elapsedMs: number;
  forcedRestUntilMs: number;
  actors: MutableActor[];
  soundEvents: SoundEvent[];
  frameEvents: SceneEvent[];
  pendingEvents: SceneEvent[];
  reminder: SceneSnapshot["reminder"];
  interpolationAlpha: number;
  latestContact: Point & { atMs: number; strength: number } | undefined;
}
/** How long the trace of a contact stays visible. */
const CONTACT_MARK_MS = 1_200;

export const sceneSnapshot = (input: SceneSnapshotInput): SceneSnapshot => {
  const { score, elapsedMs, forcedRestUntilMs, actors, soundEvents, frameEvents, pendingEvents, reminder, interpolationAlpha, latestContact } = input;
  const sceneId = score.id;
  const encounter = elapsedMs < forcedRestUntilMs ? { ...scenePhaseAt(score, elapsedMs), phase: "rest" as const, id: `${sceneId}:contact-rest` } : scenePhaseAt(score, elapsedMs);
  const events = reminder && ![...frameEvents, ...pendingEvents].some((event) => event.type === "contact-reminder") ? [...frameEvents, ...pendingEvents, reminder] : [...frameEvents, ...pendingEvents];
  return { sceneId, elapsedMs, durationMs: score.durationMs, complete: elapsedMs >= score.durationMs, phase: encounter.phase, beatId: encounter.id, remainingMs: Math.max(0, score.durationMs - elapsedMs), interpolationAlpha, contactMark: latestContact && elapsedMs - latestContact.atMs < CONTACT_MARK_MS ? { x: latestContact.x, y: latestContact.y, strength: latestContact.strength, progress: Math.max(0, elapsedMs - latestContact.atMs) / CONTACT_MARK_MS } : undefined, actors: actors.map(snapshotActor), soundEvents: [...soundEvents], events, reminder };
};
const snapshotActor = (actor: MutableActor): SceneActorSnapshot => ({ id: actor.id, x: actor.x, y: actor.y, angle: actor.angle, state: actor.state, visible: actor.visible, scale: actor.scale, facing: actor.facing, animationState: actor.animationState, trail: actor.trail, gait: actor.gait, effort: actor.effort, gesture: actor.gesture, lift: actor.lift, caught: actor.caught, twitch: actor.twitch, roll: actor.roll, surface: actor.surface, stateProgress: actor.stateProgress, depth: actor.depth, alpha: actor.alpha, scaleX: actor.scaleX, scaleY: actor.scaleY, wing: actor.wing, previous: { x: actor.previous.x, y: actor.previous.y, angle: actor.previous.angle, scale: actor.previous.scale } });
