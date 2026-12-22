import type { MutableActor } from "./actorFactory";
import type { ActorMotionContext, MotionStrategy, SettleStrategy } from "./motionTypes";
import { accelerateAndMove, advancePoseBySpeed, aheadOf, sideView, steer, turnToward, withDart } from "./motionMath";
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
  const speed = accelerateAndMove(actor, reversing ? cruise * .5 : withDart(actor, time, behavior, cruise, context), deltaSeconds, context.score);
  Object.assign(actor, birdPresentationFor({ actor, mode, motion, progress, time, deltaSeconds, speed, maxSpeed: context.score.maxSpeed, reducedScale, lowMotion, settled }));
};

/** A bird that must rest comes down to its perch first, wings beating, and only then sits. */
export const settleBird: SettleStrategy = (actor, deltaSeconds, context) => {
  const speed = accelerateAndMove(actor, 0, deltaSeconds, context.score), landed = sinkToPerch(actor, deltaSeconds, context);
  levelOut(actor, deltaSeconds, context.score);
  const sitting = landed && speed < .004, airborne = Math.abs(actor.anchorY - actor.y) > .02;
  actor.wing = sitting || !airborne ? 0 : isLowMotion(context.preferences) ? .5 : flapAt(context.elapsedMs + actor.phase);
  actor.stretchX = sideView(actor).narrow; actor.angle = isLowMotion(context.preferences) ? 0 : tiltOf(actor, context.score.maxSpeed);
  return sitting;
};

type BirdMode = { perch: number; hop: number; flight: 0 | 1; speedScale: number; yTurn: number; responsiveness: number };
type BirdMotion = { hopArc: number; desiredY: number };
type BirdPresentationInput = { actor: MutableActor; mode: BirdMode; motion: BirdMotion; progress: number; time: number; deltaSeconds: number; speed: number; maxSpeed: number; reducedScale: number; lowMotion: boolean; settled: boolean };

/** Beak up when climbing. The picture is mirrored for a bird facing left, so its tilt is mirrored too. */
const tiltOf = (actor: MutableActor, maxSpeed: number): number => (actor.vx < 0 ? -1 : 1) * clamp((actor.vy * actor.currentSpeed + actor.sinkSpeed) / maxSpeed * .5, -.13, .13);
const flapAt = (time: number): number => Math.sin(time / 1000 * Math.PI * 2 * 5);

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

const birdPresentationFor = ({ actor, mode, motion, progress, time, deltaSeconds, speed, maxSpeed, reducedScale, lowMotion, settled }: BirdPresentationInput): Pick<MutableActor, "angle" | "stretchX" | "stretchY" | "scale" | "motionEnergy" | "propulsion" | "posePhase" | "state" | "wing"> => {
  const pulse = lowMotion ? 0 : Math.sin(time * .019) * mode.flight;
  // Renderer wing: 5 Hz flap in flight, one half-flick on a hop, open and steady in low motion, 0 when perched.
  const flap = mode.flight ? lowMotion ? .5 : flapAt(time) : mode.hop && !lowMotion ? Math.sin(progress * Math.PI) : 0;
  return {
    wing: flap,
    angle: lowMotion ? 0 : tiltOf(actor, maxSpeed), stretchX: (1 + pulse * .035) * sideView(actor).narrow, stretchY: 1 - pulse * .055,
    scale: actor.baseScale * (1 + motion.hopArc * .035 + mode.flight * .045), motionEnergy: clamp(speed / maxSpeed + Math.abs(pulse) * .35, 0, 1), propulsion: mode.flight ? Math.abs(pulse) : motion.hopArc,
    // Wingbeat cadence tracks actual flight speed instead of wall time. The reference speed scales
    // with reducedScale too, so low motion mode's slower cruise still spans the same relative part
    // of the cadence curve rather than saturating at its floor and reverting to a fixed rate.
    posePhase: mode.flight ? advancePoseBySpeed(actor.posePhase, deltaSeconds, speed, maxSpeed * .55 * reducedScale, lowMotion ? .45 : 1.35) : actor.posePhase,
    state: mode.perch && settled && actor.currentSpeed <= .01 ? "paused" : "moving",
  };
};

const birdModes: Record<string, BirdMode> = {
  perching: { perch: 1, hop: 0, flight: 0, speedScale: 0, yTurn: 9, responsiveness: 6 },
  hopping: { perch: 0, hop: 1, flight: 0, speedScale: .95, yTurn: 9, responsiveness: 6 },
  flying: { perch: 0, hop: 0, flight: 1, speedScale: 2.35, yTurn: 5, responsiveness: 2.6 },
  reappearing: { perch: 0, hop: 0, flight: 1, speedScale: 2.35, yTurn: 5, responsiveness: 2.6 },
};
