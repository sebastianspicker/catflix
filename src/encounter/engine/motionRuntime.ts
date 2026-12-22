import type { AnimationState } from "../../domain";
import type { MutableActor } from "./actorFactory";
import type { ActorMotionContext, MotionStrategy } from "./motionTypes";
import { keepInsideFrame, turnToward } from "./motionMath";
import { clamp, normalize } from "./simulationMath";
import { behaviorAt, isLowMotion, poseProgressFor, sceneBeatAt } from "./simulationTiming";
import { sceneAnimationState } from "./simulationAnimation";

/** The authored behaviour at this instant; invitation and rest beats override it with the beat's resting state so strategies settle instead of freezing. */
const authoredBehaviorFor = (actor: MutableActor, context: ActorMotionContext): ReturnType<typeof behaviorAt> => {
  const authored = behaviorAt(context.score, context.elapsedMs + actor.phase, context.variants.motion === "continuous", actor.phase), { beat, progress } = sceneBeatAt(context.score, context.elapsedMs);
  const resting = beat.phase === "invitation" || beat.phase === "rest" ? context.score.behaviors.find((behavior) => behavior.state === beat.behaviorState) : undefined;
  return resting ? { ...authored, behavior: resting, progress } : authored;
};
/** The behaviour being performed: leaving cover needs the scene's moving behaviour, whatever is authored. */
const performedBehaviorFor = (actor: MutableActor, context: ActorMotionContext): ReturnType<typeof behaviorAt> => {
  const authored = authoredBehaviorFor(actor, context);
  const moving = actor.leavingCover ? context.score.behaviors.find((behavior) => behavior.state === sceneAnimationState(context.sceneId, "moving")) : undefined;
  return moving ? { ...authored, behavior: moving, progress: .5 } : authored;
};
const TURN_RATE = 3.2;
export const advanceAuthoredActor = (strategy: MotionStrategy, actor: MutableActor, deltaMs: number, context: ActorMotionContext): void => {
  const deltaSeconds = deltaMs / 1000, reducedScale = isLowMotion(context.preferences) ? context.score.lowMotionOverride.travelScale : 1, time = context.elapsedMs + actor.phase, performed = performedBehaviorFor(actor, context);
  if (actor.leavingCover) { actor.turnTarget = normalize(context.score.openSpot.x - actor.x, context.score.openSpot.y - actor.y); actor.turnUntilMs = context.elapsedMs + 1; }
  else actor.behaviorState = performed.behavior.state;
  if (context.elapsedMs >= actor.turnUntilMs) actor.turnTarget = undefined;
  if (actor.turnTarget) turnToward(actor, actor.turnTarget.x, actor.turnTarget.y, deltaSeconds, TURN_RATE, context.score);
  strategy(actor, time, deltaSeconds, reducedScale, performed.behavior, performed.progress, context);
  keepInsideFrame(actor, deltaSeconds, context.score);
  finishStep(actor, context);
};
export const finishStep = (actor: MutableActor, context: ActorMotionContext): void => {
  const { containment } = context.score;
  actor.facing = actor.vx < 0 ? -1 : 1; actor.x = clamp(actor.x, containment.minX, containment.maxX); actor.y = clamp(actor.y, containment.minY, containment.maxY);
};
/** A 650 ms eased crouch after contact: lower and slightly wider, never larger. */
export const applyCrouch = (actor: MutableActor, elapsedMs: number): void => {
  const remaining = actor.responseUntilMs - elapsedMs;
  if (remaining <= 0) return;
  const ease = Math.sin(clamp(1 - remaining / 650, 0, 1) * Math.PI);
  actor.stretchY *= 1 - .08 * ease; actor.stretchX *= 1 + .04 * ease;
};
/** Copies the step's result into the fields renderers read. `shown` replaces the authored behaviour while an actor settles or rests. */
export const syncRendererFields = (actor: MutableActor, context: ActorMotionContext, shown?: AnimationState): void => {
  actor.alpha = actor.opacity; actor.scaleX = actor.stretchX; actor.scaleY = actor.stretchY; actor.depth = 2 + actor.y;
  const performed = performedBehaviorFor(actor, context), behavior = context.score.behaviors.find((item) => item.state === shown) ?? performed.behavior;
  actor.stateProgress = context.sceneId === "red-string" ? actor.propulsion : performed.progress;
  const poseProgress = poseProgressFor(context.sceneId, behavior.state, performed.progress, actor.posePhase);
  actor.poseFrame = behavior.poseFrames.at(Math.min(behavior.poseFrames.length - 1, Math.floor(poseProgress * behavior.poseFrames.length))) ?? 0;
  actor.animationState = shown ?? (actor.state === "moving" ? behavior.state : sceneAnimationState(context.sceneId, actor.state));
};
