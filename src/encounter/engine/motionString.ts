import { insideOutline, SCENE_ASPECT, type Point, type SceneScore, type StringShape } from "../../domain";
import type { ActorMotionContext, MotionStrategy, SettleStrategy } from "./motionTypes";
import type { MutableActor } from "./actorFactory";
import { accelerateAndMove, coveredShare, TWITCH_MS } from "./motionMath";
import { rhythmAt, type RhythmStep } from "./rhythm";
import { nearestOn } from "./ropeCurve";
import { clamp, lerp, normalize, seeded01 } from "./simulationMath";
import { beatStartMs, isLowMotion, scenePhaseAt } from "./simulationTiming";

/** The string is a short chain behind its knot: together about a third of the scene's width. */
const LINKS = 16, LINK = .02;
/** No point of the string moves further than this in one step, in scene widths, so its shape never jumps. */
const LINK_STEP = .005;
/** How far a held tail turns in one step (radians): straightening, and slackening in low motion. */
const TAIL_TURN = .03, SLACK_TURN = .001;
/** The string resists bending: the knot turns only as it travels, in arcs of at least this radius (scene widths), and a link bends at most this far (radians) from the one before. Even bent all one way, its ends then stay more than half its length apart. */
const TURN_RADIUS = .095, LINK_BEND = .21;
/** In low motion a wide arc would take too long, so the knot turns tighter; it is slow enough there for the links to come along within their bend. */
const TIGHT_RADIUS = .035;
/** Held this close to the knot (links), there is little string to tighten, so the tail beyond the paw answers. The knot travels a few links between the touch and its stop. */
const NEAR_KNOT = 6, TUG_MS = 380;
/** Between two tugs the hand stops for a moment. */
const SLACK_MS = 140;
/** A twitch of a lying knot: one short flick, a second one shortly after now and then. */
const FLICK_MS = 240, FLICK_GAP_MS = 500;
/** Which way a newly laid string's knot heads: out from under the paper. */
const LAID_TURN = 1.4;
export const LAID_HEADING = LAID_TURN - .07 - Math.PI;

/** Pulled like a wand toy: a few tugs, each a little to one side of the way across, then it lies still. */
export const advanceString: MotionStrategy = (actor, time, deltaSeconds, reducedScale, _behavior, _progress, context) => {
  const { score, elapsedMs } = context, low = isLowMotion(context.preferences), calm = elapsedMs < actor.calmUntilMs;
  const slipping = elapsedMs < actor.slipUntilMs, urged = actor.leavingCover || slipping || actor.stirring;
  const seed = actor.turnBias * 50 + actor.phase * .017, phase = scenePhaseAt(score, elapsedMs).phase;
  const step = rhythmAt(time, { seed, continuous: context.variants.motion === "continuous", windDownFromMs: beatStartMs(score, "wind-down") + actor.phase });
  const pulling = urged || step.kind === "dash" && phase !== "invitation" && phase !== "rest";
  let speed = 0, desired: number | undefined;
  if (pulling) {
    // Slipping away from a catch it is drawn off slowly and evenly.
    const tug = urged ? undefined : tugAt(step, seed);
    speed = tug === undefined ? score.baseSpeed * (slipping ? .7 : 1) * reducedScale
      : tug.strength === 0 ? 0 : low || calm ? score.baseSpeed * reducedScale : lerp(.85, 1, tug.strength) * score.maxSpeed;
    const close = Math.hypot(actor.goal.x - actor.x, (actor.goal.y - actor.y) / SCENE_ASPECT) < .07;
    if (actor.pullIndex !== step.index || close) { actor.goal = goalFor(actor, score, seed + step.index * 5.17 + (close ? 1.3 : 0), !close && !low && phase !== "wind-down"); actor.pullIndex = step.index; }
    desired = angleTo(actor, actor.goal) + (actor.goal === score.openSpot ? 0 : tug?.bend ?? 0);
  } else if (!low && !calm) {
    // While it peeks it may flick once; later it twitches in its freezes. A flick goes on ahead, a little to one side.
    const peek = 1_800 + seeded01(seed) * 1_800 - elapsedMs;
    const flick = phase === "invitation" ? peek <= 0 && peek > -FLICK_MS ? seeded01(seed + 1) : undefined : step.kind === "freeze" ? flickAt(step, seed) : undefined;
    if (flick !== undefined) { speed = score.maxSpeed * .6; desired = actor.heading + (flick - .5) * 1.4; }
  }
  // A contact or leaving cover says which way to go; the string still gets there in an arc.
  if (actor.turnTarget) desired = Math.atan2(actor.turnTarget.y / SCENE_ASPECT, actor.turnTarget.x);
  // Slow, sent off by a paw, or near the end, it does not slide under the paper, which it would take long to leave.
  if (!actor.leavingCover && (low || calm || phase === "wind-down") && headsForCover(actor, score)) {
    // The decision sticks: steering for its old goal again in the next step, the knot would flip to and fro.
    actor.goal = score.openSpot; actor.turnTarget = undefined; desired = angleTo(actor, actor.goal);
  }
  turnKnot(actor, desired ?? actor.heading, low ? TIGHT_RADIUS : TURN_RADIUS, deltaSeconds, score);
  const moved = accelerateAndMove(actor, speed, deltaSeconds, score);
  actor.performing = pulling ? "dragging" : "resting";
  // The slack instants within a pull belong to the pull.
  actor.state = pulling || moved >= .01 ? "moving" : "paused";
  actor.angle = actor.heading + Math.PI / 2;
};
/** Whether the knot would be under cover shortly if it went straight on. */
const headsForCover = (actor: MutableActor, score: SceneScore): boolean => [.05, .1, .16].some((ahead) => coveredShare({ ...actor, x: actor.x + Math.cos(actor.heading) * ahead, y: actor.y + Math.sin(actor.heading) * ahead * SCENE_ASPECT }, score) > .3);
/** An angle between -pi and pi. */
const wrap = (angle: number): number => Math.atan2(Math.sin(angle), Math.cos(angle));
/** The direction from one scene position to another, as it looks on screen. */
const angleTo = (from: Point, to: Point): number => Math.atan2((to.y - from.y) / SCENE_ASPECT, to.x - from.x);
/** Points the knot's velocity along its heading. */
const headAlong = (actor: MutableActor): void => {
  const direction = normalize(Math.cos(actor.heading), Math.sin(actor.heading) * SCENE_ASPECT);
  actor.vx = direction.x; actor.vy = direction.y;
};
/** Turns the knot's heading only as far as its travel allows, and early enough that there is always room to come round before the edge. */
const turnKnot = (actor: MutableActor, desired: number, radius: number, deltaSeconds: number, { containment }: SceneScore): void => {
  headAlong(actor);
  const most = actor.currentSpeed * deltaSeconds * Math.hypot(actor.vx, actor.vy / SCENE_ASPECT) / radius;
  // How far the circle of a turn to one side would reach past the containment.
  const over = (heading: number, side: number): number => {
    const x = actor.x - Math.sin(heading) * side * radius, y = actor.y / SCENE_ASPECT + Math.cos(heading) * side * radius;
    return Math.max(0, containment.minX + radius - x, x - containment.maxX + radius, containment.minY / SCENE_ASPECT + radius - y, y - containment.maxY / SCENE_ASPECT + radius);
  };
  let turn = clamp(wrap(desired - actor.heading), -most, most);
  if (Math.min(over(actor.heading + turn, 1), over(actor.heading + turn, -1)) > 0) turn = over(actor.heading, 1) <= over(actor.heading, -1) ? most : -most;
  actor.heading = wrap(actor.heading + turn);
  headAlong(actor);
};
/** A pull is two to four tugs; strength 0 is the slack moment at the end of each. */
const tugAt = (step: RhythmStep, seed: number): { strength: number; bend: number } => {
  const count = clamp(Math.floor(step.durationMs / 900) + 1, 2, 4), at = step.progress * count, tug = Math.min(count - 1, Math.floor(at)), draw = seed + step.index * 31.7 + tug * 7.3;
  const strength = (tug + 1 - at) * step.durationMs / count < SLACK_MS ? 0 : .01 + .99 * seeded01(draw);
  return { strength, bend: ((step.index + tug) % 2 ? 1 : -1) * (.14 + .22 * seeded01(draw + 3.1)) };
};
/** Which way a flick at this moment of a freeze leans, 0 to 1, if there is one. */
const flickAt = (step: RhythmStep, seed: number): number | undefined => {
  // Not before the knot has come to lie after the pull.
  const draw = seed + step.index * 17.9, since = step.progress * step.durationMs, first = 700 + seeded01(draw) * Math.max(0, step.durationMs - 1_700);
  const starts = seeded01(draw + 1) < .5 ? [first, first + FLICK_GAP_MS] : [first];
  const flick = starts.findIndex((start) => since >= start && since < start + FLICK_MS);
  return flick < 0 ? undefined : seeded01(draw + 2 + flick);
};
/** A pull goes to a far place that lies more or less ahead, so that the knot sweeps across the scene instead of doubling back; now and then it draws the knot back under the paper. */
const goalFor = (actor: MutableActor, { containment }: SceneScore, seed: number, mayHide: boolean): Point => {
  if (mayHide && seeded01(seed) < .2) return { x: .72 + seeded01(seed + 1) * .07, y: containment.maxY };
  const { minX, maxX, minY } = containment, places = [minX + .03, (minX + maxX) / 2, maxX - .03].flatMap((x) => [minY + .08, .68].map((y) => ({ x, y })));
  const worth = (place: Point, index: number): number => Math.hypot(place.x - actor.x, (place.y - actor.y) / SCENE_ASPECT) - .09 * Math.abs(wrap(angleTo(actor, place) - actor.heading)) + .12 * seeded01(seed + 2 + index);
  return places.map((place, index) => ({ place, worth: worth(place, index) })).reduce((best, next) => next.worth > best.worth ? next : best).place;
};

export const settleString: SettleStrategy = (actor, deltaSeconds, context) => {
  headAlong(actor);
  const speed = accelerateAndMove(actor, 0, deltaSeconds, context.score);
  // Under a paw the wand hand draws a little further, which pulls the string taut.
  const hold = actor.catchStage === "pinned" && !isLowMotion(context.preferences) ? actor.hold : undefined;
  if (hold) {
    const dx = hold.knot.x - actor.x, dy = hold.knot.y - actor.y, left = Math.hypot(dx, dy), share = left > 0 ? Math.min(1, Math.min(.08 * actor.pace, actor.speedCap) * deltaSeconds / left) : 0;
    actor.x += dx * share; actor.y += dy * share;
  }
  return speed === 0;
};

/** A new string comes out from under the paper: the knot shows, the rest still lies beneath. */
export const layString = (knot: Point): StringShape => {
  const points = [knot];
  for (let index = 1; index <= LINKS; index += 1) {
    const last = points[index - 1]!, turn = LAID_TURN - index * .07;
    points.push({ x: last.x + Math.cos(turn) * LINK, y: last.y + Math.sin(turn) * LINK * SCENE_ASPECT });
  }
  return { points, previous: points, heldAt: 0, strain: 0, shiverAt: 0, shiverAge: 1 };
};
/** Notes where a paw holds the string, and how far the knot is drawn to tighten it from there. */
export const holdString = (actor: MutableActor, paw: Point, score: SceneScore): void => {
  const points = actor.trail!.points, index = nearestOn(points, paw), at = points[index]!;
  const dx = actor.x - at.x, dy = (actor.y - at.y) / SCENE_ASPECT, length = Math.hypot(dx, dy), more = index < 2 || length === 0 ? 0 : clamp(index * LINK * .96 - length, 0, .03);
  const { minX, maxX, minY, maxY } = score.containment;
  const drawn = { x: clamp(actor.x + (length ? dx / length : 0) * more, minX, maxX), y: clamp(actor.y + (length ? dy / length : 0) * more * SCENE_ASPECT, minY, maxY) };
  // The knot is never drawn under cover to tighten the string.
  // The tail beyond the paw is drawn straight out towards where its end lies, without a corner at the paw.
  const onward = index === 0 ? actor.heading + Math.PI : angleTo(actor, at);
  const away = onward + clamp(wrap(angleTo(at, points[LINKS]!) - onward), -LINK_BEND, LINK_BEND);
  actor.hold = { index, at, away, knot: coveredShare({ ...actor, ...drawn }, score) > .5 ? { x: actor.x, y: actor.y } : drawn };
};
/** The weak, irregular tugs of a held tail, -1 to 1. */
const tugsAt = (ms: number, seed: number): number => {
  const slot = Math.floor(ms / TUG_MS);
  return (.4 + .6 * seeded01(slot * 5.3 + seed)) * (seeded01(slot * 9.1 + seed) < .5 ? -1 : 1) * Math.sin((ms / TUG_MS - slot) * Math.PI);
};
/** A point `along` links from `from` in a direction, moved sideways by `aside`. */
const laidFrom = (from: Point, direction: number, along: number, aside: number): Point => ({ x: from.x + Math.cos(direction) * along * LINK - Math.sin(direction) * aside, y: from.y + (Math.sin(direction) * along * LINK + Math.cos(direction) * aside) * SCENE_ASPECT });
/** Each link follows the one before it and resists bending. Held by a paw, the part to the knot is drawn straight; held at the knot, the tail is drawn straight away and tugs. Let go, it sags. */
export const followString = (actor: MutableActor, context: ActorMotionContext): void => {
  const shape = actor.trail!, knot = { x: actor.x, y: actor.y }, low = isLowMotion(context.preferences);
  const hold = actor.catchStage === "free" ? undefined : actor.hold, heldMs = context.elapsedMs - actor.catchSinceMs;
  const points = [knot];
  // The way from the knot back along the string, which each link may leave only a little.
  let back = actor.heading + Math.PI;
  for (let index = 1; index <= LINKS; index += 1) {
    const leader = points[index - 1]!, old = shape.points[index]!;
    const dx = old.x - leader.x, dy = (old.y - leader.y) / SCENE_ASPECT, distance = Math.hypot(dx, dy);
    const toKnot = hold !== undefined && !low && hold.index > 1 && index <= hold.index;
    const tail = hold !== undefined && index > hold.index && (low || hold.index <= NEAR_KNOT);
    let way = distance > 0 ? Math.atan2(dy, dx) : back;
    if (tail) {
      // Link by link, so that the tail never has a corner on its way to lying straight or slack.
      const along = (index - hold.index) / (LINKS - hold.index), side = Math.cos(hold.away) < 0 ? -1 : 1;
      const slack = low || actor.catchStage === "limp";
      const wave = slack ? Math.cos(along * Math.PI) * side * .3 : tugsAt(heldMs, actor.phase) * .13;
      let want = hold.away + wave;
      // A tail that would run out of the picture curves back in.
      const ahead = laidFrom(leader, want, 3, 0), out = ahead.x < .06 || ahead.x > .94 || ahead.y < .12 || ahead.y > .9;
      if (out) want = angleTo(leader, { x: .5, y: .5 }) + wave;
      const turn = low ? SLACK_TURN : TAIL_TURN, before = shape.points[index - 1]!, was = angleTo(before, old);
      way = was + clamp(wrap(want - was), -turn, turn);
    }
    const bent = back + clamp(wrap(way - back), -LINK_BEND, LINK_BEND);
    let target = laidFrom(leader, bent, clamp(distance / LINK, .95, 1), 0);
    if (toKnot) {
      // It bellies out to the lower side of the straight line.
      const share = index / hold.index, line = angleTo(knot, hold.at), side = Math.cos(line) < 0 ? -1 : 1;
      // A short piece can belly out only a little without a corner.
      const sag = actor.catchStage === "limp" ? Math.sin(share * Math.PI) * side * Math.min(.025, 2 * (hold.index * LINK) ** 2) : 0;
      target = laidFrom({ x: lerp(knot.x, hold.at.x, share), y: lerp(knot.y, hold.at.y, share) }, line, 0, sag);
    }
    const moveX = target.x - old.x, moveY = (target.y - old.y) / SCENE_ASPECT, move = Math.hypot(moveX, moveY), part = move > LINK_STEP ? LINK_STEP / move : 1;
    points.push({ x: old.x + moveX * part, y: old.y + moveY * part * SCENE_ASPECT });
    back = angleTo(leader, points[index]!);
  }
  // A held knot comes to point the way its string lies, so that it is drawn off along it.
  if (hold) { actor.heading = wrap(actor.heading + clamp(wrap(angleTo(points[2]!, knot) - actor.heading), -.08, .08)); actor.angle = actor.heading + Math.PI / 2; }
  const strained = hold !== undefined && !low && hold.index > 1 && actor.catchStage === "pinned";
  actor.trail = {
    points, previous: shape.points,
    heldAt: strained ? hold.index / LINKS : 0,
    strain: strained ? Math.sin(heldMs / 1000 * Math.PI * 10) * actor.caught : 0,
    shiverAt: actor.shiverAt, shiverAge: clamp((context.elapsedMs - actor.twitchAtMs) / TWITCH_MS, 0, 1),
  };
};
