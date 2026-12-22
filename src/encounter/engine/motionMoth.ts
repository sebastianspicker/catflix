import type { MutableActor } from "./actorFactory";
import type { ActorMotionContext, MotionStrategy, SettleStrategy } from "./motionTypes";
import { accelerateAndMove, advancePoseBySpeed, rotateVelocity, screenHeading, seededNoise, steer, withDart } from "./motionMath";
import { clamp, seeded01, smoothstep } from "./simulationMath";
import { behaviorAt, isLowMotion } from "./simulationTiming";

// Frequency/weight terms for the deterministic flutter heading noise: a small sum of sines with a
// per-actor phase (actor.turnBias) in place of a single jittery term, so the path looks naturally
// unpredictable while every step-to-step heading change stays smooth and bounded.
const FLUTTER_NOISE_TERMS: readonly (readonly [number, number])[] = [[1.7, .5], [.47, .34], [2.9, .18], [.081, .22]];
const TOUCHDOWN_DISTANCE = .014;

export const advanceMoth: MotionStrategy = (actor, time, deltaSeconds, reducedScale, behavior, progress, context) => {
  const landing = behavior.state === "landed", fluttering = behavior.state === "fluttering", reappearing = behavior.state === "reappearing";
  const wingPhase = Math.sin(actor.posePhase * Math.PI * 2), approach = fluttering ? smoothstep(.72, 1, progress) : 0;
  // Landing spots sit on the open wall. The spot is picked once per landing and held, so a long
  // landing (a rest beat can outlast a behaviour cycle) never slides to a newly seeded spot.
  if (fluttering && approach === 0) actor.landingCycle = -1;
  if (actor.landingCycle < 0 && (approach > 0 || landing)) actor.landingCycle = behaviorAt(context.score, time, context.variants.motion === "continuous", actor.phase).cycle;
  const spot = { x: .28 + seeded01(actor.landingCycle * 3.7 + actor.turnBias * 9.1) * .44, y: .3 + seeded01(actor.landingCycle * 5.3 + actor.turnBias * 4.3) * .2 };
  const distance = Math.hypot(spot.x - actor.x, spot.y - actor.y), touching = landing && distance < TOUCHDOWN_DISTANCE, landed = touching && actor.currentSpeed < .008;
  const stroke = landed ? 0 : .42 + Math.abs(wingPhase) * .58;
  // A landing is flown to its end: the moth heads for the spot and only then becomes still.
  if (landing && !touching) steer(actor, spot.x - actor.x, spot.y - actor.y, deltaSeconds, 4.5, context.score);
  else if (!landing) rotateVelocity(actor, seededNoise(time / 1000, actor.turnBias, FLUTTER_NOISE_TERMS) * deltaSeconds * stroke * reducedScale);
  if (approach > 0) steer(actor, spot.x - actor.x, spot.y - actor.y, deltaSeconds, approach * 2.8, context.score);
  if (reappearing) steer(actor, actor.x < .5 ? 1 : -1, (.5 - actor.y) * 2, deltaSeconds, 2.8, context.score);
  const cruise = context.score.baseSpeed * (reappearing ? .58 : .5 + stroke * .45) * (1 - approach * .62) * reducedScale;
  const targetSpeed = touching ? 0 : landing ? Math.min(context.score.baseSpeed * .82 * reducedScale, distance * 1.6) : withDart(actor, time, behavior, cruise, context);
  const speed = accelerateAndMove(actor, targetSpeed, deltaSeconds, context.score);
  poseMoth(actor, landed, wingPhase, stroke, speed, reducedScale, deltaSeconds, context);
  actor.state = landed ? "paused" : "moving";
};

/** The moth stops where it is, on the wall, and folds its wings once it has stopped. */
export const settleMoth: SettleStrategy = (actor, deltaSeconds, context) => {
  const speed = accelerateAndMove(actor, 0, deltaSeconds, context.score), stopped = speed < .004;
  poseMoth(actor, stopped, Math.sin(actor.posePhase * Math.PI * 2), 0, speed, 1, deltaSeconds, context);
  return stopped && actor.wing === 0;
};

const foldedWing = (foldPhase: number): number => .8 * (.5 + .5 * Math.sin(foldPhase * Math.PI * 2));

const poseMoth = (actor: MutableActor, still: boolean, wingPhase: number, stroke: number, speed: number, reducedScale: number, deltaSeconds: number, context: ActorMotionContext): void => {
  const lowMotion = isLowMotion(context.preferences), referenceSpeed = context.score.baseSpeed * .7 * reducedScale, wing = lowMotion ? 0 : wingPhase;
  actor.angle = lowMotion ? 0 : screenHeading(actor) + Math.PI / 2 + (still ? 0 : wing * .018);
  actor.scale = actor.baseScale;
  actor.motionEnergy = still ? 0 : clamp(speed / context.score.maxSpeed + Math.abs(wing) * .35, 0, 1);
  actor.propulsion = stroke;
  // Wingbeat cadence tracks actual flutter speed instead of wall time alone. The reference speed
  // scales with reducedScale too, so low motion's slower flutter still spans the same relative part
  // of the cadence curve instead of saturating at its floor and reverting to a fixed rate.
  if (!still) actor.posePhase = advancePoseBySpeed(actor.posePhase, deltaSeconds, speed, referenceSpeed, lowMotion ? .35 : .9 + stroke * .35);
  // Wing fold for the renderer runs on its own 6 Hz cadence so the pose-frame selection above is
  // unchanged. A landing moth finishes its beat, and the next take-off starts from open wings.
  if (lowMotion || still && foldedWing(actor.foldPhase) < .08) { actor.foldPhase = .75; actor.wing = 0; return; }
  actor.foldPhase = advancePoseBySpeed(actor.foldPhase, deltaSeconds, speed, referenceSpeed, 6);
  actor.wing = foldedWing(actor.foldPhase);
};
