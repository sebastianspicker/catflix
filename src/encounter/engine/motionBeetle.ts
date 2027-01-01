import type { ActorMotionContext, MotionStrategy, SettleStrategy } from "./motionTypes";
import { accelerateAndMove, calmed, coveredShare, easeToward, restGesture, rotateVelocity, screenHeading, screenSpeed, steer, turnToward } from "./motionMath";
import { clamp, lerp, normalize, seeded01 } from "./simulationMath";
import { beatStartMs, isLowMotion, scenePhaseAt } from "./simulationTiming";
import { rhythmAt, type RhythmStep } from "./rhythm";
import type { MutableActor } from "./actorFactory";
import type { Point, SceneScore, SimulationPreferences } from "../../domain";

/** Ground covered in one full cycle of the legs, in scene widths: twice what a foot sweeps along the body, so a standing foot stays about where it was put down. */
export const STRIDE = .0316;

export const advanceBeetle: MotionStrategy = (actor, time, deltaSeconds, reducedScale, _behavior, _progress, context) => {
  const seed = actor.turnBias * 3.7 + actor.phase * .0131;
  const run = rhythmAt(time, { seed, continuous: context.variants.motion === "continuous", windDownFromMs: beatStartMs(context.score, "wind-down") + actor.phase });
  if (actor.toCover && actor.catchStage === "free") {
    actor.toCover = false;
    if (!actor.leavingCover && context.elapsedMs >= actor.slipUntilMs && !isLowMotion(context.preferences)) {
      // The walk is the movement a long stillness asks for.
      actor.stirring = false; actor.stillMs = 0; actor.turnTarget = undefined;
      actor.hide = { stage: "go", sinceMs: context.elapsedMs, coveredAtStart: 0, waitMs: 0, byPaw: true };
    }
  }
  const urged = actor.leavingCover || actor.stirring || context.elapsedMs < actor.slipUntilMs;
  // Low motion gives up a walk to the fern. A pat calms the scene, which ends a visit of the rhythm's own but not the one it sent the beetle on.
  if (urged || actor.hide?.stage === "go" && isLowMotion(context.preferences) || !actor.hide?.byPaw && context.elapsedMs < actor.calmUntilMs) actor.hide = undefined;
  if (run.index !== actor.runIndex) { actor.runIndex = run.index; if (run.kind === "dash" && !urged) seekShelter(actor, seeded01(run.index * 5.3 + seed), context); }
  let target = 0;
  if (actor.hide) target = hideStep(actor, deltaSeconds, seed, context) * (coveredShare(actor, context.score) > .5 ? 1 : reducedScale);
  else if (urged) target = runAlong(actor, deltaSeconds, run, seed, context.score.baseSpeed, context) * reducedScale;
  // Each run has its own speed, from a stroll to as fast as the scene goes.
  else if (run.kind === "dash") target = runAlong(actor, deltaSeconds, run, seed, calmed(actor, lerp(.7 * context.score.baseSpeed, context.score.maxSpeed, seeded01(run.index * 4.17 + seed * 9.1)), context), context) * reducedScale;
  else target = shuffle(actor, deltaSeconds, run, seed, context);
  const speed = accelerateAndMove(actor, target, deltaSeconds, context.score), still = speed < .005;
  walk(actor, speed, deltaSeconds);
  if (still) actor.gestureTarget = restGesture(actor, time, context);
  actor.state = still ? "paused" : "moving";
  actor.performing = target > STEP_SPEED ? "crawling" : "sheltering";
  poseCatch(actor, deltaSeconds, context);
};

export const settleBeetle: SettleStrategy = (actor, deltaSeconds, context) => {
  actor.hide = undefined;
  // A calm pause also drops a visit that a pat has only just asked for.
  if (context.elapsedMs < context.forcedRestUntilMs) actor.toCover = false;
  const speed = accelerateAndMove(actor, 0, deltaSeconds, context.score);
  walk(actor, speed, deltaSeconds);
  poseCatch(actor, deltaSeconds, context);
  return speed === 0;
};

/** One run: on across the ground on its own slight curve, turning back before the edges. */
const runAlong = (actor: MutableActor, deltaSeconds: number, run: RhythmStep, seed: number, speed: number, context: ActorMotionContext): number => {
  const line = lerp(.52, .72, seeded01(run.index * 7.7 + seed)), curve = (seeded01(run.index * 3.9 + seed * 2.1) - .5) * 1.4;
  const way = actor.x > .7 ? -1 : actor.x < .3 ? 1 : actor.vx < 0 ? -1 : 1;
  steer(actor, way, (line - actor.y) * 2.5 + curve * (run.progress - .5) * 2, deltaSeconds, 2.3, context.score);
  return speed;
};

/** In some freezes it takes a single step, or turns a little on the spot, before the next run. */
const STEP_SPEED = .032, STEP_FROM_MS = 850, STEP_UNTIL_MS = 400;
const shuffle = (actor: MutableActor, deltaSeconds: number, run: RhythmStep, seed: number, context: ActorMotionContext): number => {
  const left = (1 - run.progress) * run.durationMs;
  if (isLowMotion(context.preferences) || context.elapsedMs < actor.calmUntilMs || run.durationMs < 1_500 || left > STEP_FROM_MS || left < STEP_UNTIL_MS || seeded01(run.index * 2.9 + seed) >= .45) return 0;
  rotateVelocity(actor, (seeded01(run.index * 6.1 + seed) - .5) * 2.4 * deltaSeconds);
  return STEP_SPEED;
};

/** Deep under the right fern, the only frond broad enough to hide nearly the whole beetle. */
const FERN_POCKET: Point = { x: .792, y: .43 };
const distanceTo = (actor: MutableActor, point: Point): number => Math.hypot(actor.x - point.x, actor.y - point.y);
const HIDE_APART_MS = 12_000, GO_LIMIT_MS = 7_000, PAW_GO_LIMIT_MS = 10_000, UNDER_MS = 500, CREEP_SPEED = .045, CREEP_LIMIT_MS = 2_000, OUT_MS = 700;

/**
 * What a pat does to a crawling beetle. It makes for the fern when there is time for the hold, the walk and the peek
 * before a rest or the end. By the fern, during a visit and in the wind-down it only stops: turned back, it could end under scenery.
 */
export const answerOfCrawling = (actor: MutableActor, score: SceneScore, preferences: SimulationPreferences, atMs: number, holdMs: number): "hide" | "pause" | "reverse" => {
  const near = (phases: readonly string[], ahead: readonly number[]): boolean => ahead.some((ms) => phases.includes(scenePhaseAt(score, atMs + ms).phase));
  if (actor.hide || distanceTo(actor, FERN_POCKET) <= .1 || near(["wind-down", "finale"], [0])) return "pause";
  return isLowMotion(preferences) || atMs + holdMs < actor.slipUntilMs || near(["rest", "wind-down", "finale"], [0, 4_000, 8_000, 12_000, 16_000, 20_000]) ? "reverse" : "hide";
};

/** Now and then a run ends under a frond, but never when a rest or the end of the scene is near, and not in low motion. */
const seekShelter = (actor: MutableActor, chance: number, context: ActorMotionContext): void => {
  const { elapsedMs, score } = context;
  if (actor.hide || chance >= .6 || isLowMotion(context.preferences) || elapsedMs < actor.calmUntilMs || elapsedMs - actor.lastHideMs < HIDE_APART_MS) return;
  if ([0, 8_000].some((ahead) => ["rest", "wind-down", "finale"].includes(scenePhaseAt(score, elapsedMs + ahead).phase))) return;
  if (distanceTo(actor, FERN_POCKET) > .1) actor.hide = { stage: "go", sinceMs: elapsedMs, coveredAtStart: 0, waitMs: 0 };
};

/** To the frond, turn about under it, creep out head first, wait, and run on the way it is then heading. Returns the speed it wants. */
const hideStep = (actor: MutableActor, deltaSeconds: number, seed: number, context: ActorMotionContext): number => {
  const hide = actor.hide!, { score, elapsedMs } = context, age = elapsedMs - hide.sinceMs;
  const next = (stage: typeof hide.stage): void => { hide.stage = stage; hide.sinceMs = elapsedMs; };
  const out = normalize(score.openSpot.x - actor.x, score.openSpot.y - actor.y);
  if (hide.stage === "go") {
    const distance = distanceTo(actor, FERN_POCKET), covered = coveredShare(actor, score);
    steer(actor, FERN_POCKET.x - actor.x, FERN_POCKET.y - actor.y, deltaSeconds, 4, score);
    if (distance < .02 || covered > .84 && distance < .05 || age > (hide.byPaw ? PAW_GO_LIMIT_MS : GO_LIMIT_MS)) {
      if (covered > .6) next("under");
      else { actor.hide = undefined; actor.lastHideMs = elapsedMs; }
      return 0;
    }
    // Slower as it arrives, so that it stops under the frond.
    // A pat never makes it quicker.
    return Math.min(calmed(actor, score.baseSpeed * (hide.byPaw ? 1 : 1.3), context), distance * 2.5 + .03);
  }
  if (hide.stage === "under") {
    if (actor.currentSpeed > .005) return 0;
    turnToward(actor, out.x, out.y, deltaSeconds, 5, score);
    if ((context.variants.motion === "continuous" || age >= UNDER_MS) && actor.vx * out.x + actor.vy * out.y > .97) { hide.coveredAtStart = coveredShare(actor, score); next("creep"); }
    return 0;
  }
  if (hide.stage === "creep") {
    // Only the antennae, the head and the front of the shell come into view.
    if (coveredShare(actor, score) > Math.min(.65, hide.coveredAtStart - .1) && age < CREEP_LIMIT_MS) return CREEP_SPEED;
    // The continuous variant keeps every stop short.
    hide.waitMs = 600 + (context.variants.motion === "continuous" ? 200 : 600) * seeded01(actor.runIndex * 8.3 + seed); next("peek");
    return 0;
  }
  if (hide.stage === "peek") {
    // The wait counts from when it stands still.
    if (actor.currentSpeed > 0) hide.sinceMs = elapsedMs;
    else if (age >= hide.waitMs) next("out");
    return 0;
  }
  steer(actor, out.x, out.y, deltaSeconds, 2.3, score);
  if (age >= OUT_MS && (coveredShare(actor, score) <= .1 || age > 3_000)) { actor.hide = undefined; actor.lastHideMs = elapsedMs; }
  return calmed(actor, score.baseSpeed * (hide.byPaw ? 1 : 1.2), context);
};

/** The legs step exactly as far as the beetle travels: it walks instead of sliding, and stops in the middle of a step. */
const walk = (actor: MutableActor, speed: number, deltaSeconds: number): void => {
  const travelled = screenSpeed(actor, speed);
  actor.gait = (actor.gait + travelled / STRIDE * deltaSeconds) % 1;
  actor.angle = screenHeading(actor) + Math.PI / 2 + Math.sin(actor.gait * Math.PI * 2) * .02;
};

const ROLL_MS = 450, PINNED_PADDLE = 1.1, LIMP_PADDLE = .6, EDGE = .18;
/** Caught, its legs paddle weakly. Gone limp, it tips onto its back and rights itself in time to leave. Low motion only draws the legs in. */
const poseCatch = (actor: MutableActor, deltaSeconds: number, context: ActorMotionContext): void => {
  const low = isLowMotion(context.preferences), over = !low && actor.catchStage === "limp" && context.elapsedMs < actor.catchEndsMs - ROLL_MS - 100 ? 1 : 0, step = deltaSeconds * 1000 / ROLL_MS;
  actor.roll += clamp(over - actor.roll, -step, step);
  if (!low && actor.catchStage !== "free") actor.gait = (actor.gait + (actor.catchStage === "pinned" ? PINNED_PADDLE : LIMP_PADDLE) * deltaSeconds) % 1;
  actor.wing = easeToward(actor.wing, low && actor.catchStage !== "free" ? 1 : 0, 6, deltaSeconds);
  if (actor.wing < .01 && actor.catchStage === "free") actor.wing = 0;
  // It turns over sideways: the whole beetle narrows to an edge and widens again.
  actor.stretchX *= Math.max(EDGE, Math.abs(Math.cos(actor.roll * Math.PI)));
};
