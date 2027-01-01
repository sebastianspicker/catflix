import type { ActorMotionContext, MotionStrategy, SettleStrategy } from "./motionTypes";
import type { MutableActor } from "./actorFactory";
import { accelerateAndMove, coveredShare, easeToward, rotateVelocity, sideView, steer, turnToward } from "./motionMath";
import { clamp, lerp, normalize, seeded01, smoothstep } from "./simulationMath";
import { beatStartMs, isLowMotion, scenePhaseAt } from "./simulationTiming";
import { SCENE_ASPECT, type Point, type SceneScore } from "../../domain";

/** A koi swims in strokes: it gathers, pushes off, coasts, and now and then comes nearly to a stop. */
export interface KoiStroke { kind: "gather" | "push" | "glide" | "hover"; progress: number; durationMs: number; index: number }
const GATHER_MS = 600, CONTINUOUS_HOVER_MS = 900;
/** The stroke at a time, walked from 0, so that it does not depend on how frames are split. */
export function koiStrokeAt(timeMs: number, seed: number, continuous: boolean): KoiStroke {
  const time = Number.isFinite(timeMs) ? Math.max(0, timeMs) : 0;
  for (let index = 0, start = 0; ; index += 1) {
    const r = (salt: number): number => seeded01(index * 12.989 + seed * 78.233 + salt);
    const hover = r(3) < .85 ? 1_900 + 1_100 * r(4) : 0;
    const parts = [["gather", GATHER_MS], ["push", 1_200 + 900 * r(1)], ["glide", 2_800 + 2_200 * r(2)], ["hover", continuous ? Math.min(hover, CONTINUOUS_HOVER_MS) : hover]] as const;
    for (const [kind, durationMs] of parts) {
      if (time < start + durationMs) return { kind, progress: clamp((time - start) / durationMs, 0, 1), durationMs, index };
      start += durationMs;
    }
  }
}

const HOVER_SPEED = .008, GATHER_SPEED = .045, REST_NOTICE_MS = 7_000;
export const advanceKoi: MotionStrategy = (actor, time, deltaSeconds, reducedScale, _behavior, _progress, context) => {
  const { score, elapsedMs } = context, { koi } = actor, seconds = time / 1000, seed = actor.turnBias * 3.7 + actor.phase * .0131;
  const low = isLowMotion(context.preferences), calm = elapsedMs < actor.calmUntilMs, { phase } = scenePhaseAt(score, elapsedMs);
  const urged = actor.leavingCover || actor.stirring || elapsedMs < actor.slipUntilMs;
  const stroke = koiStrokeAt(time, seed, context.variants.motion === "continuous");
  const restAhead = ["rest", "finale"].includes(scenePhaseAt(score, elapsedMs + REST_NOTICE_MS).phase);
  if (urged) actor.hide = undefined;
  else if (!actor.hide && !calm && elapsedMs - actor.lastHideMs > REVISIT_MS && coveredShare(actor, score) > .6) startVisit(actor, "under", context);
  if (stroke.index !== actor.runIndex) {
    actor.runIndex = stroke.index;
    if (!urged && !calm && !low && !restAhead && phase !== "wind-down") {
      if (!actor.hide && elapsedMs - actor.lastHideMs > VISIT_APART_MS && seeded01(stroke.index * 5.3 + seed) < .5) startVisit(actor, "go", context);
      else if (!actor.hide && !actor.turnTarget && seeded01(stroke.index * 2.9 + seed) < .45) startFlick(actor, seeded01(stroke.index * 6.1 + seed), context);
    }
  }
  if (urged || calm || actor.turnTarget || actor.hide) koi.flick = undefined;
  const flicking = koi.flick !== undefined && elapsedMs - koi.flickAtMs < FLICK_MS;

  const heading = { vx: actor.vx, vy: actor.vy };
  let target: number, swimming: boolean;
  if (actor.hide) ({ target, swimming } = visit(actor, deltaSeconds, seed, context));
  else {
    const burst = !low && !calm && !["rest", "wind-down"].includes(phase) && seeded01(stroke.index * 7.7 + seed) < .34;
    const push = burst ? score.maxSpeed : score.baseSpeed * (phase === "rest" ? .8 : lerp(1.05, 1.35, seeded01(stroke.index * 4.1 + seed)));
    // The opening is quiet: no push and no sound yet.
    const pushing = stroke.kind === "push" && phase !== "invitation";
    target = urged ? score.baseSpeed * 1.1
      : stroke.kind === "gather" ? GATHER_SPEED
        : pushing ? push
          : stroke.kind === "push" ? score.baseSpeed * .8
            : stroke.kind === "glide" ? score.baseSpeed * lerp(phase === "rest" ? .5 : 1, .4, stroke.progress)
            : HOVER_SPEED;
    swimming = urged || pushing;
    // Slow arcs, or one quick turn; before a rest it makes for open water, so that it lies in full view.
    const { openSpot } = score, away = Math.hypot(openSpot.x - actor.x, openSpot.y - actor.y);
    if (flicking) turnToward(actor, koi.flick!.x, koi.flick!.y, deltaSeconds, 5, score, 2.2);
    else {
      rotateVelocity(actor, (Math.sin(seconds * .17 + actor.turnBias * 2.4) * .2 + Math.sin(seconds * .07) * .06) * deltaSeconds * reducedScale);
      if (restAhead && away > .1) steer(actor, openSpot.x - actor.x, openSpot.y - actor.y, deltaSeconds, 2.2, score);
      // Long, level passes: a steep heading eases back toward the horizontal.
      else if (Math.abs(sideView(actor).pitch) > .6 || sideView(actor).narrow < 1) steer(actor, actor.vx < 0 ? -1 : 1, Math.sign(actor.vy) * .6, deltaSeconds, 1.6, score);
    }
  }
  // Turning away from an edge it eases off, which keeps the turn tight.
  if (turnFromEdges(actor, deltaSeconds, score, heading)) target = Math.min(target, score.baseSpeed * .6);
  // It rights itself before it glides off.
  const speed = accelerateAndMove(actor, target * reducedScale * (1 - actor.roll), deltaSeconds, score);
  surface(actor, stroke, speed, deltaSeconds, context);
  const hovering = !urged && !actor.hide && stroke.kind === "hover";
  swim(actor, speed, deltaSeconds, context, flicking ? { effort: FLICK_EFFORT, ease: 12, beat: 2.1 } : hovering ? { effort: .24, ease: 3, beat: .9 } : !urged && !actor.hide && stroke.kind === "gather" ? { effort: .75, ease: 4, beat: .45 } : undefined);
  actor.state = "moving";
  actor.performing = swimming ? "swimming" : "gliding";
};

export const settleKoi: SettleStrategy = (actor, deltaSeconds, context) => {
  actor.hide = undefined; actor.koi.flick = undefined; actor.koi.riseMs = 0;
  turnFromEdges(actor, deltaSeconds, context.score);
  const speed = accelerateAndMove(actor, 0, deltaSeconds, context.score);
  surface(actor, undefined, speed, deltaSeconds, context);
  swim(actor, speed, deltaSeconds, context);
  return speed === 0;
};

const ROLL_MS = 500, DRIFT = .003;
/** Tail beat and body bend follow the speed, unless the fish is doing something else with its tail. */
const swim = (actor: MutableActor, speed: number, deltaSeconds: number, context: ActorMotionContext, stroke?: { effort: number; ease: number; beat: number }): void => {
  const { score, elapsedMs } = context, low = isLowMotion(context.preferences), share = clamp(speed / score.maxSpeed, 0, 1), view = sideView(actor);
  // Gone limp, it lies a little on its side and drifts; low motion only lies still.
  const over = !low && actor.catchStage === "limp" && elapsedMs < actor.catchEndsMs - 200 ? 1 : 0, step = deltaSeconds * 1000 / ROLL_MS;
  actor.roll += clamp(over - actor.roll, -step, step);
  if (actor.catchStage === "limp" && !low) {
    actor.x = clamp(actor.x + (actor.x < actor.paw.x ? -DRIFT : DRIFT) * actor.roll * deltaSeconds, score.containment.minX, score.containment.maxX);
    actor.y = clamp(actor.y + DRIFT * actor.roll * deltaSeconds, score.containment.minY, score.containment.maxY);
  }
  // Under a paw the tail beats weakly against it.
  const tail = actor.catchStage === "pinned" ? { effort: .7, ease: 5, beat: 1.5 } : actor.catchStage === "limp" ? { effort: .12, ease: 3, beat: .25 } : stroke ?? { effort: .14 + share * .86, ease: 3, beat: .3 + share * 1.5 };
  const still = low && actor.catchStage !== "free";
  if (!still) actor.gait = (actor.gait + tail.beat * deltaSeconds) % 1;
  actor.effort = easeToward(actor.effort, still ? 0 : tail.effort * (low ? .4 : 1), tail.ease, deltaSeconds);
  actor.angle = view.pitch + (actor.vx < 0 ? -.18 : .18) * actor.roll;
  actor.stretchX = view.narrow * (1 - .06 * actor.roll); actor.stretchY *= 1 - .17 * actor.roll;
  actor.scale = actor.baseScale * (1 + Math.sin((elapsedMs + actor.phase) / 1000 * .18 + actor.phase * .001) * (low ? .01 : .035) + (low ? .04 : RISE_GROWTH) * (actor.surface?.rise ?? 0));
};

const FLICK_MS = 700, FLICK_EFFORT = 1.45;
/** A quick turn: one strong tail flick, back the way it came or across to the other side of level. */
const startFlick = (actor: MutableActor, chance: number, context: ActorMotionContext): void => {
  const { containment } = context.score, side = actor.vx < 0 ? -1 : 1;
  const room = side > 0 ? containment.maxX - actor.x : actor.x - containment.minX, back = room < .22 || chance < .5;
  const climb = actor.y < .42 ? 1 : actor.y > .64 ? -1 : actor.vy > 0 ? -1 : 1;
  actor.koi.flick = normalize(back ? -side : side, climb * (back ? .4 : .9));
  actor.koi.flickAtMs = context.elapsedMs;
};

const LOOK_AHEAD_S = .7;
/** It turns away well before the edge of its water, so that it never has to slide along it. */
const turnFromEdges = (actor: MutableActor, deltaSeconds: number, score: SceneScore, before: { vx: number; vy: number } = actor): boolean => {
  const { minX, maxX, minY, maxY } = score.containment, reach = Math.max(.02, actor.currentSpeed * LOOK_AHEAD_S);
  // Looking ahead at least a little also while heading along an edge keeps it from being let go half way round.
  const look = (velocity: number): number => reach * Math.max(.4, velocity);
  const inX = actor.x - look(-actor.vx) < minX + .03 && actor.vx < .25 ? 1 : actor.x + look(actor.vx) > maxX - .03 && actor.vx > -.25 ? -1 : 0;
  const inY = actor.y - look(-actor.vy) < minY + .05 && actor.vy < .2 ? 1 : actor.y + look(actor.vy) > maxY - .04 && actor.vy > -.2 ? -1 : 0;
  if (!inX && !inY) return false;
  // Near an edge this turn alone counts: whatever else was steering in this step is set aside.
  actor.vx = before.vx; actor.vy = before.vy; actor.koi.flick = undefined;
  // A heading set by a contact that points out of the water is turned back as well.
  const { turnTarget } = actor;
  if (turnTarget) actor.turnTarget = normalize(inX ? inX * Math.max(.3, Math.abs(turnTarget.x)) : turnTarget.x, inY ? inY * Math.max(.3, Math.abs(turnTarget.y)) : turnTarget.y);
  // First away from the top or bottom, and round from a side by way of the middle: a fish turning in one go might swing through an edge.
  const along = actor.vx < 0 ? -1 : 1, middle = inY || (actor.y < .45 ? 1 : actor.y > .62 ? -1 : Math.abs(actor.vy) > .05 ? Math.sign(actor.vy) : actor.y < .53 ? 1 : -1);
  const goal = inY && actor.vy * inY < .15 ? { x: actor.vx * inX < 0 ? inX * .2 : along, y: inY } : !inX ? { x: along, y: inY * .6 } : actor.vx * inX < 0 ? { x: inX * .35, y: middle } : { x: inX, y: middle * .3 };
  turnToward(actor, goal.x, goal.y, deltaSeconds, 6, score, 2.6);
  return true;
};

/** Among the lily pads at the lower left, where they lie closest. */
const PAD_POCKET: Point = { x: .31, y: .71 };
const VISIT_APART_MS = 22_000, REVISIT_MS = 4_000, GO_LIMIT_MS = 8_000, UNDER_LIMIT_MS = 1_600, HEAD_OUT = .65, UNDER_SPEED = .04, CREEP_SPEED = .05, OUT_MS = 600;

const startVisit = (actor: MutableActor, stage: "go" | "under", context: ActorMotionContext): void => {
  if (isLowMotion(context.preferences) || [0, 8_000].some((ahead) => ["rest", "finale"].includes(scenePhaseAt(context.score, context.elapsedMs + ahead).phase))) return;
  actor.hide = { stage, sinceMs: context.elapsedMs, coveredAtStart: 0, waitMs: 0 };
  actor.koi.coverMs = 0; actor.koi.flick = undefined;
};

/** Under the pads, round to where there is open water, out with the head first, a short wait, and on the way it is heading. */
const visit = (actor: MutableActor, deltaSeconds: number, seed: number, context: ActorMotionContext): { target: number; swimming: boolean } => {
  const hide = actor.hide!, { koi } = actor, { score, elapsedMs } = context, age = elapsedMs - hide.sinceMs, covered = coveredShare(actor, score);
  const next = (stage: typeof hide.stage): void => { hide.stage = stage; hide.sinceMs = elapsedMs; };
  const end = (): void => { actor.hide = undefined; actor.lastHideMs = elapsedMs; };
  if (covered > .5) koi.coverMs += deltaSeconds * 1000;
  if (hide.stage === "go") {
    steer(actor, PAD_POCKET.x - actor.x, PAD_POCKET.y - actor.y, deltaSeconds, 3, score);
    if (covered > .7) next("under");
    else if (age > GO_LIMIT_MS || Math.hypot(actor.x - PAD_POCKET.x, actor.y - PAD_POCKET.y) < .03) end();
    return { target: score.baseSpeed, swimming: true };
  }
  if (hide.stage === "under") {
    // On the way it was going if that leads into open water, otherwise round toward the middle of the pond.
    const ahead = { x: actor.x + actor.vx * .14, y: actor.y + actor.vy * .14, angle: 0, scale: actor.scale }, { containment, openSpot } = score;
    const through = ahead.x > containment.minX + .04 && ahead.x < containment.maxX - .04 && ahead.y > containment.minY + .07 && ahead.y < containment.maxY - .05 && coveredShare(ahead, score) < .3;
    if (age === 0 || koi.out === undefined) koi.out = through ? { x: actor.vx, y: actor.vy } : normalize(openSpot.x - actor.x, (openSpot.y - actor.y) * .6);
    turnToward(actor, koi.out.x, koi.out.y, deltaSeconds, 4.5, score, 2.4);
    if (actor.vx * koi.out.x + actor.vy * koi.out.y > .96 || koi.coverMs > UNDER_LIMIT_MS) next("creep");
    return { target: UNDER_SPEED, swimming: false };
  }
  if (hide.stage === "creep") {
    steer(actor, koi.out!.x, koi.out!.y, deltaSeconds, 2, score);
    if (covered > HEAD_OUT && koi.coverMs < UNDER_LIMIT_MS) return { target: CREEP_SPEED, swimming: false };
    hide.waitMs = 500 + (context.variants.motion === "continuous" ? 250 : 500) * seeded01(actor.runIndex * 8.3 + seed); next("peek");
    return { target: 0, swimming: false };
  }
  if (hide.stage === "peek") {
    if (age >= hide.waitMs) next("out");
    return { target: 0, swimming: false };
  }
  steer(actor, koi.out!.x, koi.out!.y, deltaSeconds, 2.3, score);
  if (age >= OUT_MS && (covered <= .1 || age > 2_500)) end();
  return { target: score.baseSpeed * 1.3, swimming: true };
};

export const RIPPLE_MS = 1_600;
const RISE_GROWTH = .09, RISE_APART_MS = 12_000, RISE_LIMIT_MS = 2_800, NEAR_STOP = .03, MOUTH = .43;
/** Now and then, nearly stopped in open water, it comes up to the surface, leaves a ring at its mouth and sinks again. Never in answer to a touch. */
const surface = (actor: MutableActor, stroke: KoiStroke | undefined, speed: number, deltaSeconds: number, context: ActorMotionContext): void => {
  const { score, elapsedMs } = context, { koi } = actor;
  if (koi.riseMs > 0 && elapsedMs - koi.riseAtMs >= koi.riseMs) koi.riseMs = 0;
  if (stroke?.kind === "hover" && koi.riseMs === 0 && speed < NEAR_STOP && !actor.hide && !actor.leavingCover && !actor.stirring && elapsedMs >= actor.calmUntilMs && elapsedMs - koi.lastRiseMs >= RISE_APART_MS) {
    const left = Math.min(RISE_LIMIT_MS, (1 - stroke.progress) * stroke.durationMs);
    const open = actor.x > .29 && actor.x < .79 && actor.y > .31 && actor.y < .75 && coveredShare(actor, score) === 0;
    if (left >= (context.variants.motion === "continuous" ? 700 : 1_300) && open && scenePhaseAt(score, elapsedMs + left).phase !== "finale") { koi.riseAtMs = koi.lastRiseMs = elapsedMs; koi.riseMs = left; koi.ringed = false; }
  }
  const progress = koi.riseMs > 0 ? (elapsedMs - koi.riseAtMs) / koi.riseMs : 0;
  const wanted = koi.riseMs > 0 && actor.catchStage === "free" ? smoothstep(0, .4, progress) * (1 - smoothstep(.65, 1, progress)) : 0;
  let rise = easeToward(actor.surface?.rise ?? 0, wanted, 8, deltaSeconds);
  if (wanted === 0 && rise < .005) rise = 0;
  if (koi.riseMs > 0 && !koi.ringed && progress >= .35) {
    // The ring starts at the mouth and stays there on the water.
    const reach = MOUTH * score.displayWidth * actor.scale * actor.facing * sideView(actor).narrow;
    koi.ringed = true; koi.ring = { x: actor.x + Math.cos(actor.angle) * reach, y: actor.y + Math.sin(actor.angle) * reach * SCENE_ASPECT, atMs: elapsedMs };
  }
  const age = koi.ring ? (elapsedMs - koi.ring.atMs) / RIPPLE_MS : 1;
  if (age >= 1) koi.ring = undefined;
  actor.surface = rise > 0 || koi.ring ? { rise, ripple: koi.ring && { x: koi.ring.x, y: koi.ring.y, progress: age } } : undefined;
};
