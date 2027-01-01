import type { MutableActor } from "./actorFactory";
import type { ActorMotionContext, MotionStrategy, SettleStrategy } from "./motionTypes";
import { accelerateAndMove, coveredShare, easeToward, restGesture } from "./motionMath";
import { clamp, lerp, seeded01 } from "./simulationMath";
import { beatStartMs, isLowMotion, scenePhaseAt } from "./simulationTiming";
import { stepDurationMs } from "./rhythm";

/** What a bird is doing on the floor or above it. `target` is where along the floor it is heading, so that the other bird can keep clear of it. */
export interface BirdPlan {
  mode: "sit" | "crouch" | "hop" | "fly" | "peek";
  target: number;
  hops: number;
  /** Time into the present hop, crouch or peek. */
  ms: number;
  peak: number;
  /** A flight has reached its height and is on its way down. */
  down: boolean;
  /** Dashes begun, which seeds the next one, and when it is due. */
  count: number;
  dueMs: number;
  sitMs: number;
  readyMs: number;
  /** After being held it first hops the way it then looks. */
  looked: boolean;
  /** A pat answered with a hop still owes it; that hop does not start the freeze anew. */
  owes: boolean;
  extra: boolean;
  slipMs: number;
  visit: "in" | "out" | undefined;
  crouch: number;
  pin: number;
}

export const advanceBird: MotionStrategy = (actor, time, deltaSeconds, reducedScale, _behavior, _progress, context) => {
  const plan = planOf(actor), { elapsedMs } = context, low = isLowMotion(context.preferences), seed = seedOf(actor);
  actor.vx = actor.vx < 0 ? -1 : 1; actor.vy = 0;
  const urged = actor.leavingCover || actor.stirring, slipping = elapsedMs < actor.slipUntilMs && plan.slipMs !== actor.slipUntilMs;
  if (plan.mode === "sit") {
    // One bird moves at a time, the longest due first. Only a paw, cover or a long sit does not wait. In the continuous variant, where waiting would be a long pause, both may hop, but only one flies.
    const continuous = context.variants.motion === "continuous";
    const waits = !actor.stirring && othersOf(actor, context).some((other) => { const theirs = planOf(other); return continuous ? theirs.mode === "fly" || theirs.mode === "crouch" : theirs.mode !== "sit" || theirs.dueMs < plan.dueMs && elapsedMs >= theirs.dueMs; });
    if (slipping) { plan.slipMs = actor.slipUntilMs; startHops(actor, plan, context, 5, Math.sign(actor.turnTarget?.x ?? 0)); }
    else if (elapsedMs < plan.readyMs) { /* It looks about before it sets off again. */ }
    else if (actor.leavingCover) { if (!startHops(actor, plan, context, 3, -1)) startFlight(actor, plan, context); }
    else if (plan.owes) { plan.owes = false; plan.extra = startHops(actor, plan, context, 1, actor.vx); }
    else if (!waits && (elapsedMs >= plan.dueMs || urged)) startDash(actor, plan, context, urged);
  }
  let speed = 0;
  if (plan.mode === "fly") speed = flyStep(actor, plan, deltaSeconds, reducedScale, context);
  else if (plan.mode === "hop") speed = hopStep(actor, plan, deltaSeconds, reducedScale, context);
  else {
    speed = accelerateAndMove(actor, 0, deltaSeconds, context.score);
    sinkToPerch(actor, deltaSeconds, context);
    plan.ms += deltaSeconds * 1000;
    if (plan.mode === "crouch" && plan.ms >= CROUCH_MS) { plan.mode = "fly"; plan.ms = 0; plan.down = false; }
    // Without a way out yet it keeps peeking and tries again.
    else if (plan.mode === "peek" && plan.ms >= peekMs(plan, seed, context)) { if (startHops(actor, plan, context, 3, -1)) plan.visit = "out"; else startFlight(actor, plan, context); }
  }
  // Off the ground from its first moving step, so that label and wing sound start together with it.
  const airborne = plan.mode === "fly" && plan.ms > 0;
  actor.performing = airborne ? "flying" : plan.mode === "hop" || plan.mode === "peek" ? "hopping" : "perching";
  actor.state = !airborne && speed < .004 && Math.abs(actor.sinkSpeed) < .008 ? "paused" : "moving";
  if (plan.mode === "sit" && !low) actor.gestureTarget = restGesture(actor, time, context);
  poseBird(actor, plan, time, deltaSeconds, context, plan.mode === "sit" ? peckAt(plan, seed, actor.calmUntilMs, context) : 0);
};

/** A bird that must rest comes down first, wings beating, beside the other bird and not on it, and only then sits. */
export const settleBird: SettleStrategy = (actor, deltaSeconds, context) => {
  const plan = planOf(actor), { elapsedMs } = context;
  if (actor.landsFirst) plan.owes = true;
  plan.visit = undefined; plan.extra = false; plan.looked = true; plan.readyMs = Math.max(plan.readyMs, elapsedMs + LOOK_MS);
  const clear = freeSpot(actor, context), aside = clear - actor.x;
  // Stopped in the last moment of a landing it still moves clear of the other bird before it sits.
  const hopping = plan.mode === "hop" && plan.ms < HOP_MS, airborne = !hopping && (Math.abs(actor.anchorY - actor.y) > LANDED || Math.abs(actor.sinkSpeed) > .02 || plan.mode === "fly" && Math.abs(aside) > .004);
  let speed: number;
  if (airborne && Math.abs(aside) > .004) {
    plan.mode = "fly"; plan.target = clear; actor.vx = Math.sign(aside); actor.vy = 0;
    speed = accelerateAndMove(actor, Math.min(context.score.baseSpeed * 1.4, brakingSpeed(Math.abs(aside))), deltaSeconds, context.score);
    // It comes no lower than this until it is past the other one, and never climbs again.
    if (actor.anchorY - actor.y > .08) sinkToPerch(actor, deltaSeconds, context);
    else slew(actor, 0, deltaSeconds, context.score);
  } else {
    speed = accelerateAndMove(actor, 0, deltaSeconds, context.score);
    if (hopping) hopArc(actor, plan, deltaSeconds, context);
    else sinkToPerch(actor, deltaSeconds, context);
  }
  const landed = (!hopping || plan.ms >= HOP_MS) && !(airborne && Math.abs(aside) > .004) && Math.abs(actor.anchorY - actor.y) <= LANDED && Math.abs(actor.sinkSpeed) < .02, sitting = landed && speed < .004;
  if (landed) { plan.mode = "sit"; plan.target = actor.x; plan.hops = 0; }
  // A bird that had to come down sits from then on.
  if (!sitting) plan.sitMs = elapsedMs;
  poseBird(actor, plan, elapsedMs + actor.phase, deltaSeconds, context, 0);
  return sitting;
};

/** Along the floor a bird keeps to these, clear of the edges; only a visit behind the planter goes further right. */
const FLOOR_MIN = .23, FLOOR_MAX = .77, BEHIND_PLANTER = .836, OUT_OF_PLANTER = .772;
const HOP_MS = 600, HOP_REST_MS = 90, HOP_HEIGHT = .013, HOP_SPEED = .15, HOP_LENGTH = .043, SHORT_HOP = .018, SHORT_FLIGHT = .16, LOW_PEAK = .05;
const VISITS_APART_MS = 20_000, CROUCH_MS = 380, LOOK_MS = 250, LANDED = .006, SHAKE_MS = 500;

const seedOf = (actor: MutableActor): number => actor.turnBias * 3.7 + actor.phase * .0131;
export const planOf = (actor: MutableActor): BirdPlan => actor.bird ??= { mode: "sit", target: actor.x, hops: 0, ms: 0, peak: 0, down: false, count: 0, dueMs: 1_200 + actor.phase * 1.5, sitMs: 0, readyMs: 0, looked: false, owes: false, extra: false, slipMs: 0, visit: undefined, crouch: 0, pin: 0 };
/** The other birds on screen. */
const othersOf = (actor: MutableActor, context: ActorMotionContext): readonly MutableActor[] =>
  (context.actors ?? []).slice(0, isLowMotion(context.preferences) ? context.score.lowMotionOverride.actorCount : undefined).filter((other) => other !== actor);

/** Centres this far apart along the floor keep two drawn bodies clear of each other. */
const gapTo = (actor: MutableActor, other: MutableActor, { score }: ActorMotionContext): number => score.body.halfWidth * score.displayWidth * (actor.baseScale + other.baseScale) + .012;
/** The stretches of floor the other birds stand on or are heading for. */
const takenBy = (actor: MutableActor, context: ActorMotionContext): { low: number; high: number; gap: number }[] => othersOf(actor, context).flatMap((other) => {
  const plan = planOf(other), gap = gapTo(actor, other, context), at = (a: number, b = a) => ({ low: Math.min(a, b), high: Math.max(a, b), gap });
  if (plan.mode === "sit") return [at(other.x)];
  if (plan.mode === "fly") return [at(plan.target)];
  if (plan.mode === "crouch") return [at(other.x), at(plan.target)];
  return plan.visit ? [at(Math.min(other.x, plan.target, OUT_OF_PLANTER), BEHIND_PLANTER)] : [at(other.x, plan.target)];
});
const isFree = (x: number, taken: ReturnType<typeof takenBy>): boolean => taken.every(({ low, high, gap }) => x <= low - gap || x >= high + gap);
/** How far a bird can go one way along the floor without coming too near the other. */
const roomToward = (actor: MutableActor, direction: number, context: ActorMotionContext): number => takenBy(actor, context).reduce((room, { low, high, gap }) =>
  ((low + high) / 2 - actor.x) * direction > 0 ? Math.min(room, (direction > 0 ? low - actor.x : actor.x - high) - gap) : room, ((direction > 0 ? FLOOR_MAX : FLOOR_MIN) - actor.x) * direction);
/** The nearest free place to come down, which is where it is unless another bird is there. */
const freeSpot = (actor: MutableActor, context: ActorMotionContext): number => {
  const taken = takenBy(actor, context);
  if (isFree(actor.x, taken)) return actor.x;
  const spots = taken.flatMap(({ low, high, gap }) => [low - gap - .002, high + gap + .002]).filter((x) => x >= FLOOR_MIN && x <= BEHIND_PLANTER && isFree(x, taken));
  return spots.sort((a, b) => Math.abs(a - actor.x) - Math.abs(b - actor.x))[0] ?? actor.x;
};

const nearEnd = (context: ActorMotionContext, ahead: number): boolean => ["rest", "wind-down", "finale"].includes(scenePhaseAt(context.score, context.elapsedMs + ahead).phase);
/** The next dash of the rhythm: two to four hops one way, about one time in three a flight instead, now and then a visit behind the planter. */
const startDash = (actor: MutableActor, plan: BirdPlan, context: ActorMotionContext, urged: boolean): void => {
  plan.count += 1;
  const looked = plan.looked ? actor.vx : 0;
  plan.looked = false;
  const seed = seedOf(actor), chance = seeded01(plan.count * 5.3 + seed), winding = scenePhaseAt(context.score, context.elapsedMs).phase === "wind-down";
  const finaleNear = context.elapsedMs > beatStartMs(context.score, "finale") - 7_000;
  if (!urged && !looked && !finaleNear && chance < (winding ? .18 : .36) && startFlight(actor, plan, context)) return;
  if (!urged && !looked && visitPlanter(actor, plan, context)) return;
  const hops = winding ? 2 : 2 + Math.floor(seeded01(plan.count * 2.7 + seed) * 3);
  if (!startHops(actor, plan, context, hops, looked) && !finaleNear) startFlight(actor, plan, context);
};

/** Hops the asked way if there is room, otherwise the other way; with no way asked it mostly takes the roomier one. */
const startHops = (actor: MutableActor, plan: BirdPlan, context: ActorMotionContext, hops: number, asked: number): boolean => {
  const left = roomToward(actor, -1, context), right = roomToward(actor, 1, context), roomier = right > left ? 1 : -1;
  const preferred = asked || (seeded01(plan.count * 8.9 + seedOf(actor)) < .35 && Math.min(left, right) >= hops * HOP_LENGTH ? -roomier : roomier);
  // Hemmed in and still for long, it makes do with a short hop.
  const least = actor.stirring ? Math.min(HOP_LENGTH, Math.max(SHORT_HOP, left, right)) : HOP_LENGTH;
  const direction = (preferred > 0 ? right : left) >= least ? preferred : -preferred, room = direction > 0 ? right : left;
  if (room < least) return false;
  plan.mode = "hop"; plan.ms = 0; plan.hops = Math.max(1, Math.min(hops, Math.floor(room / HOP_LENGTH)));
  plan.target = actor.x + direction * Math.min(room, plan.hops * HOP_LENGTH); actor.vx = direction;
  return true;
};

/** Now and then, well away from rests and the end, a bird on the right hops behind the planter, if the other bird leaves the way out free. */
const visitPlanter = (actor: MutableActor, plan: BirdPlan, context: ActorMotionContext): boolean => {
  const way = BEHIND_PLANTER - actor.x;
  if (isLowMotion(context.preferences) || context.elapsedMs < actor.calmUntilMs || actor.lastHideMs > 0 && context.elapsedMs - actor.lastHideMs < VISITS_APART_MS || actor.x < .56 || way < .03 || seeded01(plan.count * 6.7 + seedOf(actor)) >= .5) return false;
  if ([0, 8_000].some((ahead) => nearEnd(context, ahead)) || othersOf(actor, context).some((other) => other.x > OUT_OF_PLANTER - gapTo(actor, other, context) - .004)) return false;
  plan.mode = "hop"; plan.visit = "in"; plan.ms = 0; plan.hops = Math.ceil(way / HOP_LENGTH); plan.target = BEHIND_PLANTER; actor.vx = 1; actor.lastHideMs = context.elapsedMs;
  return true;
};
const peekMs = (plan: BirdPlan, seed: number, context: ActorMotionContext): number => (context.variants.motion === "continuous" ? 350 : 550) + 350 * seeded01(plan.count * 3.3 + seed);

/** A free place at some distance, a small crouch, and off. */
const startFlight = (actor: MutableActor, plan: BirdPlan, context: ActorMotionContext): boolean => {
  // A flight is faster than a bird slipping away from a paw may be.
  if (context.elapsedMs < actor.slipUntilMs) return false;
  // Only one bird is in the air at a time.
  if (othersOf(actor, context).some((other) => ["fly", "crouch"].includes(planOf(other).mode))) return false;
  const seed = seedOf(actor), taken = takenBy(actor, context);
  const spots = Array.from({ length: 12 }, (_, index) => lerp(FLOOR_MIN, FLOOR_MAX, seeded01(plan.count * 11.1 + index * 1.7 + seed))).filter((x) => isFree(x, taken));
  const low = isLowMotion(context.preferences), near = low ? spots.find((x) => Math.abs(x - actor.x) >= .08 && Math.abs(x - actor.x) <= SHORT_FLIGHT) : undefined;
  // Low motion flies only a short way or hops: a long flight would end sliding along the floor.
  const target = low ? near : spots.find((x) => Math.abs(x - actor.x) >= .2) ?? spots.sort((a, b) => Math.abs(b - actor.x) - Math.abs(a - actor.x))[0];
  if (target === undefined || Math.abs(target - actor.x) < .08) return false;
  plan.mode = "crouch"; plan.ms = 0; plan.target = target; plan.hops = 0; plan.visit = undefined;
  plan.peak = low ? LOW_PEAK : .13 + .04 * seeded01(plan.count * 4.9 + seed);
  return true;
};

/** Sitting down: the freeze counts from here. */
const land = (actor: MutableActor, plan: BirdPlan, context: ActorMotionContext): void => {
  plan.mode = "sit"; plan.target = actor.x; plan.hops = 0; plan.visit = undefined; plan.sitMs = context.elapsedMs;
  // A dash ends a long stillness, however short it was; without this a second one would follow at once.
  actor.stirring = false; actor.stillMs = 0;
  if (plan.extra) { plan.extra = false; return; }
  plan.dueMs = context.elapsedMs + stepDurationMs("freeze", plan.count * 2 + 1, seedOf(actor), context.variants.motion === "continuous");
};

/** Up to its height, and down at the landing speed, slowing across so that both end together. */
const flyStep = (actor: MutableActor, plan: BirdPlan, deltaSeconds: number, reducedScale: number, context: ActorMotionContext): number => {
  // Low motion switched on in the air: it comes down soon and close by instead of crossing the scene slowly.
  if (reducedScale < 1 && Math.abs(plan.target - actor.x) > SHORT_FLIGHT) plan.target = actor.x + Math.sign(plan.target - actor.x) * SHORT_FLIGHT;
  const { score } = context, away = plan.target - actor.x, distance = Math.abs(away), height = actor.anchorY - actor.y;
  const cruise = score.baseSpeed * 2.35 * reducedScale, descent = height / (score.baseSpeed * .82 * reducedScale) + .4;
  plan.ms += deltaSeconds * 1000;
  // Slow motion comes down only near the goal: begun earlier, the descent would end in a slide along the floor.
  plan.down ||= plan.ms > 300 && (height >= plan.peak * .85 && (reducedScale === 1 || distance <= .06 || height > LOW_PEAK * 1.3) || distance < .03);
  const descending = plan.down;
  if (distance > .004) { actor.vx = Math.sign(away); actor.vy = 0; }
  // In low motion it never catches up across, however late it comes down.
  const across = Math.max(score.baseSpeed * .6 * reducedScale, distance / descent), steady = reducedScale < 1 ? Math.min(across, cruise * .7) : across;
  const wanted = distance > .004 ? Math.min(descending ? steady : cruise * .7, brakingSpeed(distance)) : 0;
  const speed = accelerateAndMove(actor, wanted, deltaSeconds, score);
  if (descending) sinkToPerch(actor, deltaSeconds, context);
  else moveHeight(actor, actor.anchorY - plan.peak, deltaSeconds, context);
  if (descending && distance < .012 && Math.abs(actor.anchorY - actor.y) <= LANDED && Math.abs(actor.sinkSpeed) < .02) land(actor, plan, context);
  return speed;
};

/** One hop after another: push off, an arc, a moment on the floor. */
const hopStep = (actor: MutableActor, plan: BirdPlan, deltaSeconds: number, reducedScale: number, context: ActorMotionContext): number => {
  const slipping = context.elapsedMs < actor.slipUntilMs, distance = (plan.target - actor.x) * actor.vx;
  // Slipping away it may be no faster than its base speed, so it pushes for longer and hops low.
  const peak = (slipping ? context.score.baseSpeed * .9 : HOP_SPEED) * reducedScale;
  const push = plan.ms < HOP_MS * (slipping ? .75 : .5) && distance > .002 ? Math.min(peak, brakingSpeed(distance)) : 0;
  const speed = accelerateAndMove(actor, push, deltaSeconds, context.score);
  hopArc(actor, plan, deltaSeconds, context);
  if (plan.ms < HOP_MS + HOP_REST_MS) return speed;
  plan.ms = 0; plan.hops -= 1;
  // A visit keeps hopping until it is there.
  if (plan.hops > 0 || plan.visit === "in" && distance > .012) return speed;
  if (plan.visit === "in") { plan.mode = "peek"; actor.vx = -1; }
  else land(actor, plan, context);
  return speed;
};
const hopArc = (actor: MutableActor, plan: BirdPlan, deltaSeconds: number, context: ActorMotionContext): void => {
  const before = plan.ms;
  plan.ms += deltaSeconds * 1000;
  // Low motion shuffles, and a bird slipping away from a paw only skips, so that it is not faster than it may be.
  const height = isLowMotion(context.preferences) ? 0 : HOP_HEIGHT * (context.elapsedMs < actor.slipUntilMs ? .3 : 1);
  const arc = (ms: number): number => height * Math.sin(Math.PI * Math.min(1, ms / HOP_MS)) ** 2;
  // Added to where it is, so that what is left of a landing closes softly instead of jumping.
  const y = actor.y + arc(before) - arc(plan.ms) + (actor.anchorY - actor.y - arc(before)) * Math.min(1, 1.5 * deltaSeconds);
  actor.sinkSpeed = (y - actor.y) / deltaSeconds; actor.y = y;
};

const brakingSpeed = (distance: number): number => Math.sqrt(distance * .6);

/** Every descent has the same speed, so a contact never makes a landing bird drop faster. */
const sinkToPerch = (actor: MutableActor, deltaSeconds: number, context: ActorMotionContext): void => {
  const landingSpeed = context.score.baseSpeed * .82 * (isLowMotion(context.preferences) ? context.score.lowMotionOverride.travelScale : 1);
  const offset = actor.anchorY - actor.y;
  slew(actor, Math.sign(offset) * Math.min(landingSpeed, Math.abs(offset) * 3), deltaSeconds, context.score);
};
const moveHeight = (actor: MutableActor, y: number, deltaSeconds: number, context: ActorMotionContext): void => {
  const climb = context.score.baseSpeed * 2 * (isLowMotion(context.preferences) ? context.score.lowMotionOverride.travelScale : 1);
  slew(actor, clamp((y - actor.y) * 2.5, -climb, climb), deltaSeconds, context.score);
};
const slew = (actor: MutableActor, wanted: number, deltaSeconds: number, score: ActorMotionContext["score"]): void => {
  const change = score.maxAcceleration * .42 * deltaSeconds;
  actor.sinkSpeed += clamp(wanted - actor.sinkSpeed, -change, change); actor.y += actor.sinkSpeed * deltaSeconds;
};

const PECK_MS = 1_500, PECK_FROM_MS = 350, DIP_MS = 260;
/** In some long enough freezes it tips forward, pecks two or three times and comes up again. */
const peckAt = (plan: BirdPlan, seed: number, calmUntilMs: number, context: ActorMotionContext): number => {
  const age = context.elapsedMs - plan.sitMs - PECK_FROM_MS, chance = seeded01(plan.count * 7.9 + seed * 1.3);
  if (age < 0 || age >= PECK_MS || chance >= .6 || plan.dueMs - plan.sitMs < PECK_FROM_MS + PECK_MS + 100 || isLowMotion(context.preferences) || context.elapsedMs < calmUntilMs) return 0;
  const dips = chance < .3 ? 2 : 3, into = age - 300;
  return into > 0 && into < dips * DIP_MS * 1.5 && into % (DIP_MS * 1.5) > DIP_MS ? .55 : age < 300 + dips * DIP_MS * 1.5 ? 1 : 0;
};

/** Wings, head, crouch and the look of a catch. `roll` is how far a bird is tipped forward about its feet. */
const poseBird = (actor: MutableActor, plan: BirdPlan, time: number, deltaSeconds: number, context: ActorMotionContext, peck: number): void => {
  const low = isLowMotion(context.preferences), flying = plan.mode === "fly" && plan.ms > 0, height = Math.max(0, actor.anchorY - actor.y);
  const pinned = actor.catchStage === "pinned", limp = actor.catchStage === "limp";
  actor.effort = easeToward(actor.effort, flying ? 1 : 0, 9, deltaSeconds);
  if (!flying && actor.effort < .03) actor.effort = 0;
  // The wing opens over a few beats, beats five times a second and folds again; in low motion it is held half raised.
  const beat = actor.effort * (low ? .4 : .5 - .5 * Math.cos(time / 1000 * Math.PI * 2 * 5));
  plan.pin = easeToward(plan.pin, pinned && !low ? 1 : 0, 8, deltaSeconds);
  if (plan.pin < .01) plan.pin = 0;
  actor.wing = Math.max(beat * (1 - plan.pin), plan.pin * (.65 + .12 * Math.sin(context.elapsedMs / 1000 * Math.PI * 2 * 3.5)));
  const tip = pinned ? .15 : limp ? low ? .35 : .9 : peck;
  actor.roll = easeToward(actor.roll, tip, 13, deltaSeconds);
  if (tip === 0 && actor.roll < .01) actor.roll = 0;
  plan.crouch = easeToward(plan.crouch, plan.mode === "crouch" ? 1 : pinned || limp ? .35 : 0, 11, deltaSeconds);
  if (plan.crouch < .01) plan.crouch = 0;
  const pulse = !low && flying ? Math.sin(time * .019) : 0, hop = plan.mode === "hop" && !low ? Math.sin(Math.PI * Math.min(1, plan.ms / HOP_MS)) ** 2 : 0;
  actor.stretchX = (1 + pulse * .035) * (1 + .05 * plan.crouch - .02 * hop);
  actor.stretchY = (1 - pulse * .055) * (1 - .1 * plan.crouch + .05 * hop);
  actor.scale = actor.baseScale * (1 + (flying ? .045 * Math.min(1, height / .1) : 0));
  actor.angle = low ? 0 : clamp(actor.sinkSpeed / context.score.maxSpeed * .5, -.13, .13);
  actor.lift = height;
  // It shakes itself once before it leaves.
  const left = actor.catchEndsMs - context.elapsedMs;
  if (limp && !low && left < SHAKE_MS) {
    const through = clamp(1 - left / SHAKE_MS, 0, 1), swing = Math.sin(through * Math.PI * 6) * Math.sin(through * Math.PI);
    actor.angle += .1 * swing; actor.gestureTarget = swing; actor.wing = Math.max(actor.wing, .3 * Math.sin(through * Math.PI));
  }
};
