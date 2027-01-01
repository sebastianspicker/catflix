import type { Point } from "../../domain";
import type { MutableActor } from "./actorFactory";
import type { ActorMotionContext, MotionStrategy, SettleStrategy } from "./motionTypes";
import { accelerateAndMove, advanceBeatBySpeed, coveredShare, restGesture, rotateVelocity, screenHeading, steer, turnToward, withDart } from "./motionMath";
import { clamp, lerp, normalize, seeded01 } from "./simulationMath";
import { beatStartMs, isLowMotion, scenePhaseAt } from "./simulationTiming";
import { rhythmAt } from "./rhythm";

/** The moth shivers, flies a dash, comes in to land and sits; after a catch it first recovers. */
export interface MothFlight {
  stage: "shiver" | "fly" | "approach" | "landed" | "recover";
  /** Time in this stage, not counting holds under a paw. */
  ageMs: number;
  /** The time line of the rhythm. It runs in flight and on the ground only, so a freeze counts from touchdown. */
  clockMs: number;
  /** Where it will land next, and where it sat last. */
  goal: Point;
  last: Point;
  /** Its landing spot, and its way out again, lie behind scenery. */
  hidden: boolean;
  lastHideMs: number;
  /** Landings so far, and the present stretch of the flight path. */
  landings: number;
  bend: number;
  bendAgeMs: number;
}

// A landing and its shiver stay short of the stillness guard, so that it never has to step in.
const TOUCHDOWN_DISTANCE = .012, APPROACH_LIMIT_MS = 6_000, LONGEST_LANDING_MS = 4_800, HIDDEN_LANDING_MS = 2_800, WIND_DOWN_DASH_MS = 1_600;
const FOLD_MS = 500, CRAWL_MS = 1_500, CRAWL_SPEED = .048, CRAWL_OFF_MS = 1_300, CRAWL_OFF_SPEED = .065, CRAWL_FROM_MS = 1_200, HIDE_APART_MS = 14_000, SPOT_DISTANCE = .24;
/** Where the moth sits partly behind the painted lantern and the plant in its vase. */
export const mothHideSpots: readonly Point[] = [{ x: .214, y: .55 }, { x: .825, y: .53 }];
const apart = (a: Point, b: Point): number => Math.hypot(a.x - b.x, (a.y - b.y) * 9 / 16);
const seedOf = (actor: MutableActor): number => actor.turnBias * 3.7 + actor.phase * .0131;

/** The next landing spot, anywhere on the usable area but never beside the last one. Now and then it lies behind scenery. */
const pickGoal = (actor: MutableActor, flight: MothFlight, context: ActorMotionContext): void => {
  const { elapsedMs, score } = context, seed = seedOf(actor) + flight.landings * 7.31;
  const mayHide = !isLowMotion(context.preferences) && elapsedMs >= actor.calmUntilMs && elapsedMs - flight.lastHideMs >= HIDE_APART_MS
    && [0, 8_000, 16_000].every((ahead) => !["rest", "finale"].includes(scenePhaseAt(score, elapsedMs + ahead).phase));
  const pick = seeded01(seed * 5.9) < .5 ? 0 : 1, far = (spot: Point): boolean => apart(spot, flight.last) >= SPOT_DISTANCE;
  const behind = far(mothHideSpots[pick]!) ? mothHideSpots[pick]! : mothHideSpots[1 - pick]!;
  flight.hidden = mayHide && seeded01(seed * 3.3 + 1) < .6 && far(behind);
  if (flight.hidden) { flight.goal = behind; flight.lastHideMs = elapsedMs; return; }
  let best: Point = score.openSpot;
  for (let index = 0; index < 12; index += 1) {
    const spot = { x: lerp(.22, .78, seeded01(seed + index * 2.17)), y: lerp(.27, .77, seeded01(seed * 1.7 + index * 4.93)) };
    // An ordinary landing is in the open.
    if (coveredShare({ ...spot, angle: 0, scale: actor.scale }, score) > .15) continue;
    if (apart(spot, flight.last) > apart(best, flight.last)) best = spot;
    if (apart(spot, flight.last) >= SPOT_DISTANCE) break;
  }
  flight.goal = best;
};

const enter = (flight: MothFlight, stage: MothFlight["stage"]): void => { flight.stage = stage; flight.ageMs = 0; };

export const advanceMoth: MotionStrategy = (actor, _time, deltaSeconds, reducedScale, behavior, _progress, context) => {
  const { score, elapsedMs } = context, deltaMs = deltaSeconds * 1000, low = isLowMotion(context.preferences);
  const continuous = context.variants.motion === "continuous", seed = seedOf(actor);
  let flight = actor.flight;
  if (!flight) {
    flight = actor.flight = { stage: "fly", ageMs: 0, clockMs: 0, goal: score.openSpot, last: { x: actor.x, y: actor.y }, hidden: false, lastHideMs: 0, landings: 0, bend: 0, bendAgeMs: 0 };
    pickGoal(actor, flight, context);
  }
  // Without the helper's own wind-down trim: this time line lags the scene's, and a moving limit would retime past steps.
  const windDown = elapsedMs >= beatStartMs(score, "wind-down"), rhythm = () => rhythmAt(flight.clockMs, { seed, continuous });
  /** On to the next step of the rhythm, whatever is left of this one. */
  const skipStep = (): void => { const run = rhythm(); flight.clockMs += (1 - run.progress) * run.durationMs + .001; };
  const urged = actor.leavingCover || actor.stirring || elapsedMs < actor.slipUntilMs;
  const takeOff = (flight: MothFlight): void => {
    if (rhythm().kind === "freeze") skipStep();
    const out = flight.hidden;
    flight.landings += 1; pickGoal(actor, flight, context);
    flight.hidden ||= out;
    enter(flight, "fly");
  };
  // Leaving cover and moving again after a long stillness cannot wait.
  if (actor.leavingCover && flight.stage !== "fly") takeOff(flight);
  else if (actor.stirring && flight.stage === "landed") enter(flight, "shiver");
  flight.ageMs += deltaMs;

  const shiverMs = continuous ? 400 : 400 + 400 * seeded01(flight.landings * 9.7 + seed);
  let target = 0, airborne = false, crawling = false;
  if (flight.stage === "recover") {
    const from = low ? 0 : FOLD_MS;
    crawling = flight.ageMs > from;
    if (crawling) target = CRAWL_OFF_SPEED * reducedScale;
    // It has only just got free, so it flies at once and does not shiver first.
    if (flight.ageMs >= from + CRAWL_OFF_MS) takeOff(flight);
  }
  if (flight.stage === "shiver") {
    // From behind scenery it turns towards the open first and so comes out on that side.
    if (flight.hidden) turnToward(actor, score.openSpot.x - actor.x, score.openSpot.y - actor.y, deltaSeconds, 5, score);
    if (flight.ageMs >= shiverMs) takeOff(flight);
  }
  if (flight.stage === "fly") {
    airborne = true;
    if (!urged) flight.clockMs += deltaMs;
    // In the wind-down the dashes are short.
    if (!urged && windDown && flight.ageMs >= WIND_DOWN_DASH_MS && rhythm().kind === "dash") skipStep();
    target = flutter(actor, flight, deltaSeconds, reducedScale, context);
    target = withDart(actor, elapsedMs + actor.phase, behavior, target, context);
    if (!urged && rhythm().kind === "freeze") enter(flight, "approach");
  } else if (flight.stage === "approach") {
    airborne = true;
    const distance = Math.hypot(flight.goal.x - actor.x, flight.goal.y - actor.y);
    if (distance >= TOUCHDOWN_DISTANCE && flight.ageMs < APPROACH_LIMIT_MS) {
      steer(actor, flight.goal.x - actor.x, flight.goal.y - actor.y, deltaSeconds, 5.5, score);
      target = Math.min(score.baseSpeed, .03 + distance * 1.3) * reducedScale;
    } else if (actor.currentSpeed < .012) { flight.last = { x: actor.x, y: actor.y }; enter(flight, "landed"); airborne = false; }
  } else if (flight.stage === "landed") {
    flight.clockMs += deltaMs;
    const run = rhythm(), longest = Math.min(run.durationMs, flight.hidden ? HIDDEN_LANDING_MS : LONGEST_LANDING_MS);
    // The continuous variant keeps the whole stop short, the shiver included.
    if (run.kind === "dash" || flight.ageMs >= (continuous ? longest - shiverMs : longest)) {
      if (run.kind === "freeze") skipStep();
      enter(flight, "shiver");
    } else if (!low && !flight.hidden && elapsedMs >= actor.calmUntilMs && run.durationMs > 3_000 && seeded01(flight.landings * 4.1 + seed) < .45 && flight.ageMs > CRAWL_FROM_MS && flight.ageMs < CRAWL_FROM_MS + CRAWL_MS) {
      // A few short steps on the wall, about its own length, turning a little.
      crawling = true; target = CRAWL_SPEED;
      if (!actor.turnTarget) rotateVelocity(actor, (seeded01(flight.landings * 6.3 + seed) - .5) * 1.6 * deltaSeconds);
    }
  }
  const speed = accelerateAndMove(actor, target, deltaSeconds, score);
  if (flight.hidden && flight.stage === "fly" && (flight.ageMs > 500 && coveredShare(actor, score) <= .1 && !mothHideSpots.includes(flight.goal))) flight.hidden = false;
  const still = !airborne && !crawling && speed < .008;
  poseMoth(actor, airborne ? "flight" : flight.stage === "shiver" ? "shiver" : crawling || flight.stage === "landed" && speed >= .02 ? "crawl" : flight.stage === "recover" ? "fold" : "sit", speed, reducedScale, deltaSeconds, context);
  // A sitting moth now and then half folds its wings and spreads them again.
  if (still && flight.stage === "landed") actor.gestureTarget = restGesture(actor, elapsedMs + actor.phase, context);
  actor.state = airborne || speed >= .008 ? "moving" : "paused";
  actor.performing = airborne ? "fluttering" : "landed";
};

/** An erratic path to follow: every 300 to 700 ms a new bend, now and then a small loop or a dip, drifting towards the next spot. */
const flutter = (actor: MutableActor, flight: MothFlight, deltaSeconds: number, reducedScale: number, context: ActorMotionContext): number => {
  const { score } = context, seed = seedOf(actor);
  const length = (): number => 300 + 400 * seeded01(flight.bend * 3.17 + seed);
  flight.bendAgeMs += deltaSeconds * 1000;
  if (flight.bendAgeMs >= length()) { flight.bendAgeMs = 0; flight.bend += 1; }
  const along = flight.bendAgeMs / length(), kind = seeded01(flight.bend * 5.71 + seed * 2.3), side = seeded01(flight.bend * 8.9 + seed) < .5 ? -1 : 1;
  const cruise = score.baseSpeed * lerp(.65, 1.2, seeded01(flight.bend * 2.41 + seed * 3.1)) * reducedScale;
  if (flight.hidden && !mothHideSpots.includes(flight.goal) && coveredShare(actor, score) > .1) {
    // Straight out into the open first.
    steer(actor, score.openSpot.x - actor.x, score.openSpot.y - actor.y, deltaSeconds, 4, score);
    return cruise;
  }
  // No loops or dips beside an edge: there it heads back in.
  const { minX, maxX, minY, maxY } = score.containment, edge = actor.x < minX + .1 || actor.x > maxX - .1 || actor.y < minY + .11 || actor.y > maxY - .11;
  if (edge) {
    steer(actor, flight.goal.x - actor.x, flight.goal.y - actor.y, deltaSeconds, 4.5, score);
    return cruise;
  }
  const loop = kind < .14, dip = !loop && kind < .34, turn = loop ? 7.5 : dip ? 0 : 1.5 + kind * 3.5;
  if (!actor.turnTarget) rotateVelocity(actor, side * turn * Math.sin(along * Math.PI) * (isLowMotion(context.preferences) ? .4 : 1) * deltaSeconds);
  // A dip falls and climbs again.
  if (dip) steer(actor, actor.vx < 0 ? -1 : 1, Math.cos(along * Math.PI) * 1.6, deltaSeconds, 5, score);
  else if (!loop) steer(actor, flight.goal.x - actor.x, flight.goal.y - actor.y, deltaSeconds, 1.6, score);
  return dip ? Math.max(score.baseSpeed * .65 * reducedScale, cruise * (1 - .3 * Math.sin(along * Math.PI))) : cruise;
};

/** The moth stops where it is, on the wall. Caught, it beats weakly; gone limp, it lies flat. */
export const settleMoth: SettleStrategy = (actor, deltaSeconds, context) => {
  if (actor.catchStage !== "free" && actor.flight) { enter(actor.flight, "recover"); actor.flight.hidden = false; }
  const speed = accelerateAndMove(actor, 0, deltaSeconds, context.score), stopped = speed < .004;
  poseMoth(actor, actor.catchStage !== "free" ? actor.catchStage : stopped ? "still" : "flight", speed, 1, deltaSeconds, context);
  return stopped && (actor.catchStage !== "free" || actor.wing === 0);
};

const foldedWing = (foldPhase: number): number => .8 * (.5 + .5 * Math.sin(foldPhase * Math.PI * 2));
/** Moves a wing pose towards its target without ever jumping there. */
const toward = (value: number, target: number, deltaSeconds: number): number => value + clamp(target - value, -4.8 * deltaSeconds, 4.8 * deltaSeconds);
const wave = (seconds: number, hertz: number): number => Math.sin(seconds * hertz * Math.PI * 2);

type Pose = "flight" | "shiver" | "crawl" | "fold" | "sit" | "still" | "pinned" | "limp";
/** `wing` is how far both wings are folded, `roll` how much further the left one is than the right. */
const poseMoth = (actor: MutableActor, pose: Pose, speed: number, reducedScale: number, deltaSeconds: number, context: ActorMotionContext): void => {
  const low = isLowMotion(context.preferences), seconds = context.elapsedMs / 1000, flight = actor.flight;
  const quiver = pose === "shiver" && !low ? wave(seconds, 9) : 0, peeking = pose === "sit" && flight?.stage === "landed" && flight.hidden;
  const heading = low ? 0 : screenHeading(actor) + Math.PI / 2 + quiver * .02 + (peeking ? wave(seconds, .7) * .07 : 0), turn = Math.atan2(Math.sin(heading - actor.angle), Math.cos(heading - actor.angle));
  // Low motion shows it upright. Switched on or off, it turns there instead of jumping; only the very first picture is simply right.
  actor.angle += context.elapsedMs < 50 ? turn : clamp(turn, -12 * deltaSeconds, 12 * deltaSeconds);
  actor.scale = actor.baseScale;
  actor.roll = toward(actor.roll, !low && pose === "pinned" ? .14 * wave(seconds, 2.2) : 0, deltaSeconds);
  if (pose === "flight" && !low) {
    // The beat follows the flying speed.
    const reference = context.score.baseSpeed * .7 * reducedScale;
    actor.gait = advanceBeatBySpeed(actor.gait, deltaSeconds, speed, reference, 1.6);
    actor.foldPhase = advanceBeatBySpeed(actor.foldPhase, deltaSeconds, speed, reference, 6);
    actor.wing = foldedWing(actor.foldPhase);
    return;
  }
  let target = 0;
  if (low) target = 0;
  else if (pose === "pinned") target = .22 + .13 * wave(seconds, 3.1) + .07 * wave(seconds, 4.7);
  else if (pose === "shiver") target = .09 + .06 * quiver;
  else if (pose === "crawl") target = .08 + .04 * wave(seconds, 3);
  else if (pose === "fold") target = .85 * Math.sin(Math.min(1, (flight?.ageMs ?? 0) / FOLD_MS) * Math.PI);
  else if (peeking) target = .16 + .12 * wave(seconds, 1.1);
  else if (pose === "sit" && flight?.stage === "landed" && context.elapsedMs >= actor.calmUntilMs) {
    // Now and then the wings close slowly and open again.
    const slot = Math.floor(flight.ageMs / 2_200), along = clamp((flight.ageMs % 2_200 - 500) / 1_300, 0, 1);
    if (seeded01(slot * 7.9 + flight.landings * 3.3 + actor.turnBias) < .5) target = .65 * Math.sin(along * Math.PI);
  }
  // Low motion shows only the open wings; travelling there, it still counts as beating.
  if (low && (pose === "flight" || pose === "crawl")) target = .02;
  actor.wing = toward(actor.wing, target, deltaSeconds);
  if (target === 0) actor.foldPhase = .75;
};
