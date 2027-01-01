import type { ActorMotionContext, MotionStrategy, SettleStrategy } from "./motionTypes";
import { accelerateAndMove, calmed, coveredShare, easeToward, restGesture, screenSpeed, steer, turnToward } from "./motionMath";
import { clamp, lerp, seeded01 } from "./simulationMath";
import { beatStartMs, isLowMotion, scenePhaseAt } from "./simulationTiming";
import { rhythmAt, type RhythmStep } from "./rhythm";
import type { MutableActor } from "./actorFactory";
import { SCENE_ASPECT } from "../../domain";

/** Ground covered in one full cycle of the legs, in scene widths: twice what a paw sweeps along the body, so a standing paw stays about where it was put down. */
export const STRIDE = .042;

/**
 * The places of the painted room. `line` is the run along the skirting board, `y` the floor of the
 * hole. At `hidden` the whole mouse is behind the wall, at `peek` only nose and whiskers show, at
 * `out` the head; `mouth` is where a run to the hole straightens out.
 */
export const mouseHole = { y: .625, line: .682, hidden: .17, peek: .258, out: .305, mouth: .39, left: .4, right: .78 } as const;

const STEP_SPEED = .042, ENTER_SPEED = .18, CREEP_SPEED = .14, HIDE_APART_MS = 8_000, GO_LIMIT_MS = 7_000;

export const advanceMouse: MotionStrategy = (actor, time, deltaSeconds, reducedScale, _behavior, _progress, context) => {
  const seed = actor.turnBias * 3.7 + actor.phase * .0131, continuous = context.variants.motion === "continuous";
  const run = rhythmAt(time, { seed, continuous, windDownFromMs: beatStartMs(context.score, "wind-down") + actor.phase });
  const slipping = context.elapsedMs < actor.slipUntilMs, urged = actor.leavingCover || actor.stirring || slipping;
  if (run.index !== actor.runIndex) {
    actor.runIndex = run.index; actor.leg = undefined;
    // A turn on the spot in some stops, so that it does not always set off the way it came.
    if (run.kind === "freeze" && !actor.hide && !urged && seeded01(run.index * 8.9 + seed) < .2) actor.legTurn = true;
    if (run.kind === "dash" && !urged && seeded01(run.index * 5.3 + seed) < .8) seekHole(actor, context, HIDE_APART_MS);
  }
  // Out of a catch it often makes for the hole; a pat on a running mouse can send it there too.
  if (actor.catchStage === "free" && actor.toCover) { actor.toCover = false; actor.turnTarget = undefined; seekHole(actor, context, 0); }
  // Leaving cover before a rest is the ordinary way out of the hole.
  if (actor.leavingCover) { actor.turnTarget = undefined; if (actor.hide?.stage !== "leave") actor.hide = { stage: "leave", sinceMs: context.elapsedMs, coveredAtStart: 0, waitMs: 0 }; }
  keepOnFloor(actor, deltaSeconds, context);
  let target: number, sit = 0;
  // Low motion may begin during a visit: one on its way in is given up, and behind the wall it does not dawdle.
  if (actor.hide?.stage === "go" && isLowMotion(context.preferences)) actor.hide = undefined;
  // Only behind the wall, on its way in and back out, is low motion not slowed: anywhere else the step from nose to head would show.
  if (actor.hide) target = hideStep(actor, deltaSeconds, seed, context) * (["enter", "creep"].includes(actor.hide?.stage ?? "") && coveredShare(actor, context.score) > .5 ? 1 : reducedScale);
  else if (urged) target = runLeg(actor, deltaSeconds, run, seed, context.score.baseSpeed, { ...context, urged }) * reducedScale;
  // Each run has its own speed, from brisk to as fast as the scene goes.
  else if (run.kind === "dash") target = runLeg(actor, deltaSeconds, run, seed, calmed(actor, lerp(.9 * context.score.baseSpeed, context.score.maxSpeed, seeded01(run.index * 4.17 + seed * 9.1)), context), context) * reducedScale;
  else ({ target, sit } = pause(actor, run, seed, context));
  const speed = accelerateAndMove(actor, target, deltaSeconds, context.score), still = speed < .005;
  scurry(actor, speed, deltaSeconds);
  actor.wing = settleTo(actor.wing, sit, 7, deltaSeconds);
  if (still) actor.gestureTarget = restGesture(actor, time, context) + sniff(time, context);
  actor.state = still ? "paused" : "moving";
  // Creeping at the hole is silent: only a run counts as setting off.
  const creeping = actor.hide && ["under", "creep", "peek", "out", "wait"].includes(actor.hide.stage);
  actor.performing = !creeping && target > STEP_SPEED * reducedScale ? "scurrying" : "freezing";
  poseCatch(actor, deltaSeconds, context);
};

export const settleMouse: SettleStrategy = (actor, deltaSeconds, context) => {
  actor.hide = undefined; actor.leg = undefined;
  const speed = accelerateAndMove(actor, 0, deltaSeconds, context.score);
  scurry(actor, speed, deltaSeconds);
  actor.wing = settleTo(actor.wing, 0, 7, deltaSeconds);
  poseCatch(actor, deltaSeconds, context);
  return speed === 0;
};

const settleTo = (value: number, target: number, rate: number, deltaSeconds: number): number => {
  const next = easeToward(value, target, rate, deltaSeconds);
  return Math.abs(next - target) < .01 ? target : next;
};

/** Outside the hole it keeps to the floor: never up the skirting board, whatever a pat points it at. */
const keepOnFloor = (actor: MutableActor, deltaSeconds: number, context: ActorMotionContext): void => {
  // Sent towards an end it has all but reached, it would only stand until the turn ran out.
  if (actor.turnTarget && (actor.turnTarget.x < 0 ? actor.x - mouseHole.left : mouseHole.right - actor.x) < .05) actor.turnTarget = undefined;
  if (actor.turnTarget) {
    // Nothing points it into the wall beside the hole.
    const x = actor.x < .46 ? Math.abs(actor.turnTarget.x) : actor.turnTarget.x;
    actor.turnTarget = { x, y: clamp(actor.turnTarget.y, -.25 * Math.abs(x), .25 * Math.abs(x)) };
  }
  if (!actor.hide && (actor.y < mouseHole.y && actor.vy < 0 || actor.y > .78 && actor.vy > 0)) turnToward(actor, Math.sign(actor.vx) || 1, 0, deltaSeconds, 8, context.score, 3);
};

/** A mouse turns where it stands: it narrows and widens again facing the other way. Returns whether it may set off. */
const faces = (actor: MutableActor, way: -1 | 1): boolean => {
  if ((actor.vx < 0 ? -1 : 1) !== way) {
    if (actor.currentSpeed > .004 || actor.turnTarget) return false;
    actor.vx = -actor.vx; actor.vy = 0;
    return false;
  }
  return actor.side * way > .6;
};

/** Slower as it arrives, so that it stops on its spot. */
const approach = (speed: number, distance: number, context: ActorMotionContext): number => Math.min(speed, Math.sqrt(1.1 * context.score.maxAcceleration * Math.max(0, distance)));

/** One leg of a run: along the skirting board, sometimes out across the floor in a shallow arc and back. */
const runLeg = (actor: MutableActor, deltaSeconds: number, run: RhythmStep, seed: number, speed: number, context: ActorMotionContext & { urged?: boolean }): number => {
  actor.legTurn = false;
  // Sent off by a paw, it stops at the end of the floor.
  if (actor.turnTarget) { actor.leg = undefined; return approach(speed, actor.vx < 0 ? actor.x - mouseHole.left : mouseHole.right - actor.x, context); }
  if (actor.leg && Math.abs(actor.leg.x - actor.x) < .008) actor.leg = undefined;
  if (!actor.leg) {
    // Not worth setting off for the last moment of a run.
    if (!context.urged && (1 - run.progress) * run.durationMs < 800 && context.variants.motion !== "continuous") return 0;
    const r = seeded01(run.index * 7.7 + seed + actor.x * 13), room = (way: -1 | 1): number => way > 0 ? mouseHole.right - actor.x : actor.x - mouseHole.left;
    let way: -1 | 1 = actor.vx < 0 ? -1 : 1;
    if (room(way) < .12) way = way > 0 ? -1 : 1;
    const length = clamp(speed * (1 - run.progress) * run.durationMs / 1000, .1, Math.max(.1, room(way)));
    actor.leg = { fromX: actor.x, x: actor.x + way * length, arc: seeded01(r * 91.3) < .45 ? .04 + .05 * seeded01(r * 37.1) : 0 };
  }
  const { leg } = actor, way = leg.x < actor.x ? -1 : 1;
  if (!faces(actor, way)) return 0;
  const along = clamp((actor.x - leg.fromX) / (leg.x - leg.fromX || 1), 0, 1), line = actor.x < .37 ? mouseHole.y : mouseHole.line + leg.arc * Math.sin(along * Math.PI);
  steer(actor, way, (line - actor.y) * 7, deltaSeconds, 8, context.score);
  return approach(speed, Math.abs(leg.x - actor.x), context);
};

/** A freeze: the nose works, sometimes it sits up, turns round, or takes a single step. */
const pause = (actor: MutableActor, run: RhythmStep, seed: number, context: ActorMotionContext): { target: number; sit: number } => {
  if (isLowMotion(context.preferences) || context.elapsedMs < actor.calmUntilMs) return { target: 0, sit: 0 };
  const age = run.progress * run.durationMs, left = run.durationMs - age, long = run.durationMs >= 1_800;
  // At an end of its room it turns while it stands, so that the next run starts at once; elsewhere only if there is room the other way.
  const way = actor.vx < 0 ? -1 : 1, room = way > 0 ? mouseHole.right - actor.x : actor.x - mouseHole.left, atEnd = room < .12;
  if ((atEnd || actor.legTurn && mouseHole.right - mouseHole.left - room > .15) && age > 300 && actor.currentSpeed < .004) { actor.legTurn = false; actor.vx = -actor.vx; actor.vy = 0; }
  const sit = long && age > 350 && left > 450 && seeded01(run.index * 2.3 + seed) < .4 ? 1 : 0;
  const ahead = actor.x + Math.sign(actor.vx) * .03, free = ahead > mouseHole.left && ahead < mouseHole.right;
  // The continuous variant keeps every stop short, so there it always shifts a little half way through.
  const step = free && !sit && (context.variants.motion === "continuous" ? age > 300 && age < 600 : long && left < 900 && left > 500 && seeded01(run.index * 2.9 + seed) < .6);
  return { target: step ? STEP_SPEED : 0, sit };
};

/** Short bursts of a working nose while it stands. */
const sniff = (time: number, context: ActorMotionContext): number =>
  isLowMotion(context.preferences) || context.elapsedMs < context.forcedRestUntilMs || time % 1_300 > 420 ? 0 : .22 * Math.sin(time % 1_300 / 420 * Math.PI * 6);

/** Runs end in the hole now and then, but never when a rest or the end of the scene is near, and not in low motion. */
const seekHole = (actor: MutableActor, context: ActorMotionContext, apartMs: number): void => {
  const { elapsedMs, score } = context;
  if (actor.hide || isLowMotion(context.preferences) || apartMs > 0 && (elapsedMs < actor.calmUntilMs || elapsedMs - actor.lastHideMs < apartMs)) return;
  if ([0, 4_000, 8_000, 12_000, 14_000].some((ahead) => ["rest", "finale"].includes(scenePhaseAt(score, elapsedMs + ahead).phase))) return;
  if (scenePhaseAt(score, elapsedMs).phase !== "wind-down") actor.hide = { stage: "go", sinceMs: elapsedMs, coveredAtStart: 0, waitMs: 0 };
};

/**
 * To the hole, in head first with the tail last, turn round behind the wall, show nose and whiskers,
 * wait, come out with the head, wait, run. Returns the speed it wants.
 */
const hideStep = (actor: MutableActor, deltaSeconds: number, seed: number, context: ActorMotionContext): number => {
  const hide = actor.hide!, { score, elapsedMs } = context, age = elapsedMs - hide.sinceMs, continuous = context.variants.motion === "continuous";
  const roll = seeded01(actor.runIndex * 8.3 + seed + hide.stage.length);
  const next = (stage: typeof hide.stage, waitMs = 0): void => { hide.stage = stage; hide.sinceMs = elapsedMs; hide.waitMs = waitMs; };
  const urged = actor.stirring;
  if (hide.stage === "go") {
    if (actor.x <= mouseHole.mouth && Math.abs(actor.y - mouseHole.y) < .02) next("enter");
    else if (age > GO_LIMIT_MS) actor.hide = undefined;
    if (!faces(actor, -1)) return 0;
    // Along the skirting board until it is near, then in towards the floor of the hole.
    steer(actor, -1, actor.x > .5 ? (mouseHole.line - actor.y) * 7 : (mouseHole.y - actor.y) * 30, deltaSeconds, 8, score);
    return calmed(actor, lerp(score.baseSpeed, score.maxSpeed, roll), context);
  }
  if (hide.stage === "enter") {
    steer(actor, -1, (mouseHole.y - actor.y) * 9, deltaSeconds, 8, score);
    const left = actor.x - mouseHole.hidden;
    if (left < .004) { next("under", continuous ? 500 + 200 * roll : 600 + 500 * roll); return 0; }
    return Math.max(.02, approach(calmed(actor, ENTER_SPEED, context), left, context));
  }
  if (hide.stage === "under") {
    if (actor.currentSpeed > .004) return 0;
    // Nobody sees it turn round.
    actor.vx = 1; actor.vy = 0; actor.side = 1;
    if (age >= hide.waitMs) next("creep");
    return 0;
  }
  if (hide.stage === "creep" || hide.stage === "out") {
    const left = (hide.stage === "creep" ? mouseHole.peek : mouseHole.out) - actor.x;
    steer(actor, 1, (mouseHole.y - actor.y) * 9, deltaSeconds, 8, score);
    if (left < .004) {
      if (hide.stage === "creep") next("peek", continuous ? 600 + 150 * roll : 600 + 300 * roll);
      else next("wait", continuous ? 300 : 300 + 300 * roll);
      return 0;
    }
    return Math.max(.02, approach(calmed(actor, CREEP_SPEED, context), left, context));
  }
  if (hide.stage === "peek" || hide.stage === "wait") {
    // The wait counts from when it stands still.
    if (actor.currentSpeed > 0) hide.sinceMs = elapsedMs;
    else if (urged || age >= (continuous ? Math.min(800, hide.waitMs) : hide.waitMs)) next(hide.stage === "peek" ? "out" : "leave");
    return 0;
  }
  if (!faces(actor, 1)) return 0;
  steer(actor, 1, ((actor.x < .37 ? mouseHole.y : mouseHole.line) - actor.y) * 7, deltaSeconds, 8, score);
  if (actor.x >= mouseHole.left + .04) { actor.hide = undefined; actor.leg = undefined; actor.lastHideMs = elapsedMs; }
  return calmed(actor, score.baseSpeed * 1.3, context);
};

/** The legs step exactly as far as the mouse travels, the tail waves with them, and the body leans a little along an arc. */
const scurry = (actor: MutableActor, speed: number, deltaSeconds: number): void => {
  actor.gait = (actor.gait + screenSpeed(actor, speed) / STRIDE * deltaSeconds) % 1;
  actor.effort = settleTo(actor.effort, speed > .01 ? 1 : 0, 9, deltaSeconds);
  const slope = speed > .01 ? clamp(Math.atan2(actor.vy, Math.abs(actor.vx) * SCENE_ASPECT), -.2, .2) : 0;
  actor.tilt = settleTo(actor.tilt, slope, 8, deltaSeconds);
  // The tilt is mirrored with the picture when it faces left.
  actor.angle = actor.tilt;
};

const ROLL_MS = 380, GATHER_MS = 650, PINNED_ROLL = .35, SCRABBLE = 2;
/** Pinned, its legs scrabble weakly and the tail whips slowly; limp, it lies flat on its side and still, then gathers itself. Low motion lies flat and still. */
const poseCatch = (actor: MutableActor, deltaSeconds: number, context: ActorMotionContext): void => {
  const low = isLowMotion(context.preferences), free = actor.catchStage === "free", pinned = actor.catchStage === "pinned";
  const flat = free ? 0 : low ? 1 : pinned ? PINNED_ROLL : context.elapsedMs < actor.catchEndsMs - GATHER_MS ? 1 : 0, step = deltaSeconds * 1000 / ROLL_MS;
  actor.roll += clamp(flat - actor.roll, -step, step);
  if (free) return;
  actor.effort = settleTo(actor.effort, pinned && !low ? .6 : 0, 9, deltaSeconds);
  if (pinned && !low) actor.gait = (actor.gait + SCRABBLE * deltaSeconds) % 1;
};
