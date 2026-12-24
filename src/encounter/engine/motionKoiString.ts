import type { MotionStrategy, SettleStrategy } from "./motionTypes";
import type { MutableActor } from "./actorFactory";
import { accelerateAndMove, easeInOut, easeToward, rotateVelocity, screenHeading, sideView, steer, withDart } from "./motionMath";
import { clamp, lerp, normalize, pulse, smoothstep } from "./simulationMath";
import { isLowMotion, scenePhaseAt } from "./simulationTiming";

/** How quickly the drawn sag follows the pull, per second; keeps the rope from snapping between shapes. */
const ROPE_FOLLOW = 5;
const patternValue = (values: readonly number[], pattern: number): number => values.at(pattern) ?? values[0]!;
/** A koi swims in strokes: it pushes off, then coasts. */
const STROKE_SECONDS = 3.4, REST_NOTICE_MS = 7_000;
export const advanceKoi: MotionStrategy = (actor, time, deltaSeconds, reducedScale, behavior, _progress, context) => {
  const seconds = time / 1000, pattern = Math.abs(Math.floor(time / 8_500)) % 3, stroke = (seconds / STROKE_SECONDS + actor.phase * .00011) % 1, push = smoothstep(0, .18, stroke) * (1 - smoothstep(.34, .8, stroke));
  const gliding = behavior.state === "gliding", reappearing = behavior.state === "reappearing", turnRate = patternValue([.2, .12, .32], pattern);
  rotateVelocity(actor, (Math.sin(seconds * patternValue([.16, .16, .28], pattern) + actor.turnBias * 2.4) * turnRate + Math.sin(seconds * .07) * .06) * deltaSeconds * reducedScale);
  // Before a rest the fish makes for open water, so that it lies in full view.
  const { openSpot } = context.score, away = Math.hypot(openSpot.x - actor.x, openSpot.y - actor.y), restAhead = ["rest", "finale"].includes(scenePhaseAt(context.score, context.elapsedMs + REST_NOTICE_MS).phase);
  if (restAhead && away > .1) steer(actor, openSpot.x - actor.x, openSpot.y - actor.y, deltaSeconds, 2.2, context.score);
  // Long, level passes: a steep heading eases back toward the horizontal.
  else if (Math.abs(sideView(actor).pitch) > .6 || sideView(actor).narrow < 1) steer(actor, actor.vx < 0 ? -1 : 1, Math.sign(actor.vy) * .6, deltaSeconds, 1.6, context.score);
  const depth = Math.sin(seconds * .18 + actor.phase * .001), resting = gliding && scenePhaseAt(context.score, context.elapsedMs).phase === "rest", speedFactor = actor.leavingCover ? 1 : resting ? .12 : gliding ? .5 : reappearing ? .85 : .8 + push * .42;
  const speed = accelerateAndMove(actor, context.score.baseSpeed * speedFactor * reducedScale, deltaSeconds, context.score);
  actor.scale = actor.baseScale * (1 + depth * (isLowMotion(context.preferences) ? .01 : .035));
  swim(actor, speed, deltaSeconds, context.score.maxSpeed, isLowMotion(context.preferences));
  actor.state = "moving";
};
/** Tail beat and body bend follow the speed. A fish that holds its place still fans the water a little. */
const swim = (actor: MutableActor, speed: number, deltaSeconds: number, maxSpeed: number, lowMotion: boolean): void => {
  const share = clamp(speed / maxSpeed, 0, 1), view = sideView(actor);
  actor.gait = (actor.gait + (.3 + share * 1.5) * deltaSeconds) % 1;
  actor.effort = easeToward(actor.effort, (.14 + share * .86) * (lowMotion ? .4 : 1), 3, deltaSeconds);
  actor.angle = view.pitch; actor.stretchX = view.narrow;
};
export const settleKoi: SettleStrategy = (actor, deltaSeconds, context) => {
  const speed = accelerateAndMove(actor, 0, deltaSeconds, context.score);
  swim(actor, speed, deltaSeconds, context.score.maxSpeed, isLowMotion(context.preferences));
  return speed === 0;
};
export const advanceString: MotionStrategy = (actor, time, deltaSeconds, reducedScale, behavior, progress, context) => {
  const seconds = time / 1000, resting = behavior.state === "resting", pull = behavior.state === "dragging" ? pulse((progress * 3) % 1, 0, .68, .12) : 0;
  // Ease activity in and out across the drag's own start and end instead of stepping it at the
  // behaviour boundary; a resting string keeps a tiny, exponentially damped creep toward its
  // wander target rather than stopping dead, and settles fully without any springy overshoot.
  const activity = resting ? 0 : (.5 + pull * .5) * easeInOut(progress, .15, .15), restCreep = resting ? .06 * Math.exp(-progress * 4) : 0;
  const targetX = .5 + Math.sin(seconds * .43 + actor.turnBias) * .34, targetY = .53 + Math.sin(seconds * .71 + actor.phase * .0007) * .2 + Math.cos(seconds * .27) * .055, desired = normalize(targetX - actor.x, targetY - actor.y);
  steer(actor, desired.x, desired.y, deltaSeconds, 4.2, context.score);
  const previousSpeed = actor.currentSpeed;
  const speed = accelerateAndMove(actor, withDart(actor, time, behavior, context.score.baseSpeed * ((.58 + .42 * pull) * activity + restCreep) * reducedScale, context), deltaSeconds, context.score), deformation = Math.sin(seconds * 3.3) * (isLowMotion(context.preferences) ? 0 : 1);
  // Follow-through: a light squash/stretch keyed to the current, measured acceleration rather than
  // a spring, so the rope visibly drags and catches up through a speed change without oscillating.
  const followThrough = clamp((speed - previousSpeed) / deltaSeconds / context.score.maxAcceleration, -1, 1);
  actor.angle = screenHeading(actor) + Math.PI / 2; actor.stretchX = 1 - deformation * .035 - followThrough * .02; actor.stretchY = 1 + deformation * .06 + followThrough * .03; actor.scale = actor.baseScale * (1 + activity * .035); actor.propulsion = lerp(actor.propulsion, pull, deltaSeconds * ROPE_FOLLOW); actor.state = resting ? "paused" : "moving";
  trail(actor, speed, deltaSeconds, context.score.baseSpeed);
};
/** A slow wave runs along the string while its end is pulled, and dies away when the pull stops. */
const trail = (actor: MutableActor, speed: number, deltaSeconds: number, baseSpeed: number): void => {
  actor.gait = (actor.gait + speed / baseSpeed * 1.1 * deltaSeconds) % 1;
  actor.effort = easeToward(actor.effort, clamp(speed / baseSpeed, 0, 1), 4, deltaSeconds);
};
export const settleString: SettleStrategy = (actor, deltaSeconds, context) => {
  const speed = accelerateAndMove(actor, 0, deltaSeconds, context.score);
  actor.propulsion = lerp(actor.propulsion, 0, deltaSeconds * ROPE_FOLLOW);
  trail(actor, speed, deltaSeconds, context.score.baseSpeed);
  return speed === 0;
};
