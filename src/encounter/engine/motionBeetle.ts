import type { MotionStrategy, SettleStrategy } from "./motionTypes";
import { accelerateAndMove, easeInOut, restGesture, rotateVelocity, screenHeading, screenSpeed, steer, withDart } from "./motionMath";
import { pulse, smoothstep } from "./simulationMath";
import type { MutableActor } from "./actorFactory";
import type { SceneScore } from "../../domain";

/** Ground covered in one full cycle of the legs, in scene widths: twice what a foot sweeps along the body, so a standing foot stays about where it was put down. */
export const STRIDE = .0316;
/** Runs of about two seconds with a clear stop between them. */
const RUN_CYCLE_MS = 2_900, STOP_FROM_MS = 1_950, STOP_TO_MS = 2_850;

export const advanceBeetle: MotionStrategy = (actor, time, deltaSeconds, reducedScale, behavior, progress, context) => {
  const seconds = time / 1000, sheltering = behavior.state === "sheltering";
  const stopping = context.variants.motion === "intermittent" && !actor.leavingCover ? pulse(time % RUN_CYCLE_MS, STOP_FROM_MS, STOP_TO_MS, 160) : 0;
  const activity = sheltering ? 0 : (1 - stopping) * easeInOut(progress, .1, .1);
  const desiredY = actor.anchorY + Math.sin(seconds * .31 + actor.turnBias) * .045 + (behavior.state === "reappearing" ? -.05 : 0);
  steer(actor, actor.vx < 0 ? -1 : 1, (desiredY - actor.y) * 3.5, deltaSeconds, 2.3, context.score);
  const approach = behavior.state === "crawling" ? smoothstep(.68, 1, progress) : 0;
  if (approach > 0) steerTowardShelter(actor, deltaSeconds, approach, context.score);
  rotateVelocity(actor, Math.sin(seconds * 1.1) * deltaSeconds * .12 * activity);
  // A dart never carries the beetle through one of its stops.
  const cruise = context.score.baseSpeed * activity * reducedScale, target = cruise + (withDart(actor, time, behavior, cruise, context) - cruise) * activity;
  const speed = accelerateAndMove(actor, target, deltaSeconds, context.score), still = activity < .08 && speed < .01;
  walk(actor, speed, deltaSeconds);
  if (still) actor.gestureTarget = restGesture(actor, time, context);
  actor.state = still ? "paused" : "moving";
};

export const settleBeetle: SettleStrategy = (actor, deltaSeconds, context) => {
  const speed = accelerateAndMove(actor, 0, deltaSeconds, context.score);
  walk(actor, speed, deltaSeconds);
  return speed === 0;
};

/** Ground beside the two ferns, where a frond hangs over part of the beetle. */
export const beetleShelters = [{ x: .27, y: .5 }, { x: .79, y: .5 }] as const;
const steerTowardShelter = (actor: MutableActor, deltaSeconds: number, approach: number, score: SceneScore): void => {
  const shelter = beetleShelters[actor.turnBias < 0 ? 0 : 1];
  steer(actor, shelter.x - actor.x, shelter.y - actor.y, deltaSeconds, 2.2 * approach, score);
};

/** The legs step exactly as far as the beetle travels: it walks instead of sliding, and stops in the middle of a step. */
const walk = (actor: MutableActor, speed: number, deltaSeconds: number): void => {
  const travelled = screenSpeed(actor, speed);
  actor.gait = (actor.gait + travelled / STRIDE * deltaSeconds) % 1;
  actor.angle = screenHeading(actor) + Math.PI / 2 + Math.sin(actor.gait * Math.PI * 2) * .02;
};
