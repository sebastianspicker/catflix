import type { MutableActor } from "./actorFactory";
import type { ActorMotionContext, MotionStrategy, SettleStrategy } from "./motionTypes";
import { accelerateAndMove, aheadOf, easeToward, restGesture, steer, turnToward, withDart } from "./motionMath";
import { clamp } from "./simulationMath";
import { isLowMotion } from "./simulationTiming";
import type { SceneScore } from "../../domain";

export const advanceBird: MotionStrategy = (actor, time, deltaSeconds, reducedScale, behavior, progress, context) => {
  const lowMotion = isLowMotion(context.preferences), mode = birdModes[behavior.state]!, motion = birdMotionFor(mode, actor, progress, lowMotion);
  let settled = false, reversing = false;
  if (mode.perch) { settled = sinkToPerch(actor, deltaSeconds, context); levelOut(actor, deltaSeconds, context.score); }
  else { takeOff(actor, context.score); reversing = steerBird(actor, motion.desiredY, deltaSeconds, mode, context.score); }
  // The acceleration cap in accelerateAndMove already ramps speed at a constant, jerk-free rate
  // between modes (measured: adding a further eased speed-target on top raised RMS jerk instead
  // of lowering it, by replacing that brief, minimal-jerk ramp with a longer, continuously curved
  // one), so take-off and landing stay a single constant-acceleration ramp rather than a re-eased
  // target; the hop's own vertical arc below is still a clean parabola.
  const cruise = context.score.baseSpeed * mode.speedScale * reducedScale;
  accelerateAndMove(actor, reversing ? cruise * .5 : withDart(actor, time, behavior, cruise, context), deltaSeconds, context.score);
  Object.assign(actor, birdPresentationFor({ actor, mode, motion, time, maxSpeed: context.score.maxSpeed, lowMotion, settled }));
  beatWing(actor, mode.flight === 1 || mode.perch === 1 && !settled && actor.anchorY - actor.y > .02, time, deltaSeconds, lowMotion);
  actor.lift = Math.max(0, actor.anchorY - actor.y);
  if (settled) actor.gestureTarget = restGesture(actor, time, context);
};

/** A bird that must rest comes down to its perch first, wings beating, and only then sits. */
export const settleBird: SettleStrategy = (actor, deltaSeconds, context) => {
  const speed = accelerateAndMove(actor, 0, deltaSeconds, context.score), landed = sinkToPerch(actor, deltaSeconds, context);
  levelOut(actor, deltaSeconds, context.score);
  const sitting = landed && speed < .004, airborne = Math.abs(actor.anchorY - actor.y) > .02;
  beatWing(actor, !sitting && airborne, context.elapsedMs + actor.phase, deltaSeconds, isLowMotion(context.preferences)); actor.lift = Math.max(0, actor.anchorY - actor.y);
  actor.angle = isLowMotion(context.preferences) ? 0 : tiltOf(actor, context.score.maxSpeed);
  return sitting;
};

type BirdMode = { perch: number; hop: number; flight: 0 | 1; speedScale: number; yTurn: number; responsiveness: number };
type BirdMotion = { hopArc: number; desiredY: number };
type BirdPresentationInput = { actor: MutableActor; mode: BirdMode; motion: BirdMotion; time: number; maxSpeed: number; lowMotion: boolean; settled: boolean };

/** Beak up when climbing. */
const tiltOf = (actor: MutableActor, maxSpeed: number): number => clamp((actor.vy * actor.currentSpeed + actor.sinkSpeed) / maxSpeed * .5, -.13, .13);
/** The wing opens over a few beats, beats five times a second, and folds again at rest; in low motion it is held half raised. */
const beatWing = (actor: MutableActor, flying: boolean, time: number, deltaSeconds: number, lowMotion: boolean): void => {
  actor.effort = easeToward(actor.effort, flying ? 1 : 0, 9, deltaSeconds);
  if (!flying && actor.effort < .03) actor.effort = 0;
  actor.wing = actor.effort * (lowMotion ? .4 : .5 - .5 * Math.cos(time / 1000 * Math.PI * 2 * 5));
};

const birdMotionFor = (mode: BirdMode, actor: MutableActor, progress: number, lowMotion: boolean): BirdMotion => {
  const hopArc = mode.hop * (lowMotion ? 0 : 4 * progress * (1 - progress));
  return { hopArc, desiredY: actor.anchorY - hopArc * .055 - mode.flight * Math.sin(progress * Math.PI) * (.14 + Math.abs(actor.turnBias) * .05) };
};

/** Every descent has the same speed, so a contact never makes a landing bird drop faster. */
const sinkToPerch = (actor: MutableActor, deltaSeconds: number, { score, preferences }: ActorMotionContext): boolean => {
  const landingSpeed = score.baseSpeed * .82 * (isLowMotion(preferences) ? score.lowMotionOverride.travelScale : 1);
  const offset = actor.anchorY - actor.y, wanted = Math.sign(offset) * Math.min(landingSpeed, Math.abs(offset) * 1.5), change = score.maxAcceleration * .42 * deltaSeconds;
  actor.sinkSpeed += clamp(wanted - actor.sinkSpeed, -change, change); actor.y += actor.sinkSpeed * deltaSeconds;
  return Math.abs(offset) < .014 && Math.abs(actor.sinkSpeed) < .008;
};

/** Hands the speed of an unfinished descent to the flight, so an interrupted landing has no jump in it. */
const takeOff = (actor: MutableActor, score: SceneScore): void => {
  if (actor.sinkSpeed === 0) return;
  const direction = actor.vx < 0 ? -1 : 1, vx = actor.vx * actor.currentSpeed, vy = actor.vy * actor.currentSpeed + actor.sinkSpeed, speed = Math.hypot(vx, vy);
  if (speed > .001) { const level = Math.max(Math.abs(vx), Math.abs(vy)), length = Math.hypot(level, vy); actor.vx = direction * level / length; actor.vy = vy / length; }
  actor.currentSpeed = Math.min(speed, score.maxSpeed); actor.sinkSpeed = 0;
};

const levelOut = (actor: MutableActor, deltaSeconds: number, score: SceneScore): void => { turnToward(actor, actor.vx < 0 ? -1 : 1, 0, deltaSeconds, 5, score); };

/** Returns whether the bird is turning back, which it does slowly and in an upward loop, never through the floor. */
const steerBird = (actor: MutableActor, desiredY: number, deltaSeconds: number, mode: BirdMode, score: SceneScore): boolean => {
  const { x, y } = aheadOf(actor), horizontalDirection = x < .24 ? 1 : x > .76 ? -1 : actor.vx < 0 ? -1 : 1;
  const reversing = mode.flight === 1 && horizontalDirection !== (actor.vx < 0 ? -1 : 1);
  if (reversing) steer(actor, horizontalDirection * .5, actor.y > .45 ? -1 : 1, deltaSeconds, mode.responsiveness, score);
  else steer(actor, horizontalDirection, (desiredY - y) * mode.yTurn, deltaSeconds, mode.responsiveness, score);
  return reversing;
};

const birdPresentationFor = ({ actor, mode, motion, time, maxSpeed, lowMotion, settled }: BirdPresentationInput): Pick<MutableActor, "angle" | "stretchX" | "stretchY" | "scale" | "state"> => {
  const pulse = lowMotion ? 0 : Math.sin(time * .019) * mode.flight;
  return {
    angle: lowMotion ? 0 : tiltOf(actor, maxSpeed), stretchX: 1 + pulse * .035, stretchY: 1 - pulse * .055,
    scale: actor.baseScale * (1 + motion.hopArc * .035 + mode.flight * .045),
    state: mode.perch && settled && actor.currentSpeed <= .01 ? "paused" : "moving",
  };
};

const birdModes: Record<string, BirdMode> = {
  perching: { perch: 1, hop: 0, flight: 0, speedScale: 0, yTurn: 9, responsiveness: 6 },
  hopping: { perch: 0, hop: 1, flight: 0, speedScale: 1.4, yTurn: 9, responsiveness: 6 },
  flying: { perch: 0, hop: 0, flight: 1, speedScale: 2.35, yTurn: 5, responsiveness: 2.6 },
  reappearing: { perch: 0, hop: 0, flight: 1, speedScale: 2.35, yTurn: 5, responsiveness: 2.6 },
};
