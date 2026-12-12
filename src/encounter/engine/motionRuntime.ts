import type { MutableActor } from "./actorFactory";
import type { ActorMotionContext, MotionStrategy } from "./motionTypes";
import { keepInsideFrame, occlusionStrength } from "./motionMath";
import { clamp } from "./simulationMath";
import { behaviorAt, isLowMotion, poseProgressFor, sceneBeatAt } from "./simulationTiming";
import { sceneAnimationState } from "./simulationAnimation";

/** The authored behaviour at this instant; invitation and rest beats override it with the beat's resting state so strategies settle instead of freezing. */
export const authoredBehaviorFor = (actor: MutableActor, context: ActorMotionContext): ReturnType<typeof behaviorAt> => {
  const authored = behaviorAt(context.score, context.elapsedMs + actor.phase, context.variants.motion === "continuous", actor.phase), { beat, progress } = sceneBeatAt(context.score, context.elapsedMs);
  const resting = beat.phase === "invitation" || beat.phase === "rest" ? context.score.behaviors.find((behavior) => behavior.state === beat.behaviorState) : undefined;
  return resting ? { ...authored, behavior: resting, progress } : authored;
};
export const advanceAuthoredActor = (strategies: Readonly<Record<ActorMotionContext["sceneId"], MotionStrategy>>, actor: MutableActor, deltaMs: number, context: ActorMotionContext): void => {
  const deltaSeconds = deltaMs / 1000, reducedScale = isLowMotion(context.preferences) ? context.score.lowMotionOverride.travelScale : 1, time = context.elapsedMs + actor.phase, authored = authoredBehaviorFor(actor, context);
  actor.animationState = authored.behavior.state; actor.behaviorState = authored.behavior.state; actor.stateProgress = authored.progress;
  strategies[context.sceneId](actor, time, deltaSeconds, reducedScale, authored.behavior, authored.progress, context);
  actor.facing = actor.vx < 0 ? -1 : 1; keepInsideFrame(actor, deltaSeconds, context.score); actor.x = clamp(actor.x, context.score.containment.minX, context.score.containment.maxX); actor.y = clamp(actor.y, context.score.containment.minY, context.score.containment.maxY);
};
export const applyOcclusion = (actor: MutableActor, context: ActorMotionContext): void => {
  // The renderer draws the cover; the actor only records that it is mostly inside a zone.
  if (occlusionStrength(actor, context.score) > .52) actor.state = "occluded";
  if (actor.responseUntilMs > context.elapsedMs) { applyCrouch(actor, context.elapsedMs); actor.motionEnergy = 1; }
};
/** A 650 ms eased crouch after contact: lower and slightly wider, never larger. */
export const applyCrouch = (actor: MutableActor, elapsedMs: number): void => {
  const remaining = actor.responseUntilMs - elapsedMs;
  if (remaining <= 0) return;
  const ease = Math.sin(clamp(1 - remaining / 650, 0, 1) * Math.PI);
  actor.stretchY *= 1 - .08 * ease; actor.stretchX *= 1 + .04 * ease;
};
export const syncRendererFields = (actor: MutableActor, context: ActorMotionContext, holdRestingPose = false): void => {
  actor.alpha = actor.opacity; actor.scaleX = actor.stretchX; actor.scaleY = actor.stretchY; actor.depth = 2 + actor.y;
  const authored = authoredBehaviorFor(actor, context);
  actor.stateProgress = context.sceneId === "red-string" ? actor.propulsion : authored.progress;
  // Rests, the finale and contact pauses hold the scene's resting pose instead of the movement cycle;
  // short gait pauses set by a scene's own motion keep their movement frame.
  const pausedState = holdRestingPose ? sceneAnimationState(context.sceneId, "paused") : undefined;
  const behavior = context.score.behaviors.find((item) => item.state === pausedState) ?? authored.behavior;
  const poseProgress = poseProgressFor(context.sceneId, behavior.state, authored.progress, actor.posePhase);
  actor.poseFrame = behavior.poseFrames.at(Math.min(behavior.poseFrames.length - 1, Math.floor(poseProgress * behavior.poseFrames.length))) ?? 0;
  actor.animationState = actor.state === "hidden" ? "reappearing" : actor.state === "occluded" ? sceneAnimationState(context.sceneId, "occluded") : actor.state === "paused" ? sceneAnimationState(context.sceneId, actor.state) : authored.behavior.state;
};
