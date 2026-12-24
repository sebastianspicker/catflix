import type { AnimationState } from "../../domain";
import type { MutableActor } from "./actorFactory";
import type { ActorMotionContext, MotionStrategy } from "./motionTypes";
import { easeToward, keepInsideFrame, turnToward } from "./motionMath";
import { clamp, normalize } from "./simulationMath";
import { behaviorAt, isLowMotion, sceneBeatAt } from "./simulationTiming";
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
  finishStep(actor, deltaSeconds, context);
};
/** A bird turns around in a quarter of a second, however slowly its path bends. */
const TURN_AROUND_SECONDS = .25;
const turnAround = (actor: MutableActor, deltaSeconds: number): void => {
  const heading = actor.vx < 0 ? -1 : 1, change = deltaSeconds * 2 / TURN_AROUND_SECONDS;
  actor.side += clamp(heading - actor.side, -change, change);
  actor.facing = actor.side < 0 ? -1 : 1;
  actor.stretchX *= Math.max(.12, Math.sin(Math.abs(actor.side) * Math.PI / 2));
  // The picture is mirrored for a bird facing left, so its tilt is mirrored too.
  actor.angle *= actor.facing;
};
export const finishStep = (actor: MutableActor, deltaSeconds: number, context: ActorMotionContext): void => {
  const { containment } = context.score;
  // A gesture that is cut short, by a contact or the finale, ends softly instead of snapping back.
  actor.gesture = easeToward(actor.gesture, actor.gestureTarget, 16, deltaSeconds);
  if (actor.gestureTarget === 0 && Math.abs(actor.gesture) < .002) actor.gesture = 0;
  if (context.sceneId === "paper-moth") actor.wing = Math.max(actor.wing, Math.abs(actor.gesture) * .34);
  if (context.sceneId === "balcony-birds") turnAround(actor, deltaSeconds); else actor.facing = actor.vx < 0 ? -1 : 1;
  actor.x = clamp(actor.x, containment.minX, containment.maxX); actor.y = clamp(actor.y, containment.minY, containment.maxY);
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
  actor.scaleX = actor.stretchX; actor.scaleY = actor.stretchY; actor.depth = 2 + actor.y;
  const performed = performedBehaviorFor(actor, context), behavior = context.score.behaviors.find((item) => item.state === shown) ?? performed.behavior;
  actor.stateProgress = context.sceneId === "red-string" ? actor.propulsion : performed.progress;
  actor.animationState = shown ?? (actor.state === "moving" ? behavior.state : sceneAnimationState(context.sceneId, actor.state));
};
