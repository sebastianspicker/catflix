import { insideOutline, SCENE_ASPECT, type Point, type SceneScore } from "../../domain";
import type { ActorMotionContext } from "./motionTypes";
import type { MutableActor } from "./actorFactory";
import { clamp, lerp, normalize, seeded01, smoothstep } from "./simulationMath";
import { behaviorAt, isLowMotion, scenePhaseAt } from "./simulationTiming";

/** Maximum heading change any single fixed step may apply through {@link rotateVelocity}, so
 *  wobble noise can never spike into a hard direction cut regardless of its authored amplitude. */
const MAX_HEADING_STEP_RADIANS = .35;
export const rotateVelocity = (actor: MutableActor, radians: number): void => {
  const bounded = clamp(radians, -MAX_HEADING_STEP_RADIANS, MAX_HEADING_STEP_RADIANS);
  const cosine = Math.cos(bounded), sine = Math.sin(bounded), direction = normalize(actor.vx * cosine - actor.vy * sine, actor.vx * sine + actor.vy * cosine);
  actor.vx = direction.x; actor.vy = direction.y;
};
/** Advances a wingbeat by actual travel speed rather than wall time, so it never drifts at a fixed rate while the actor is slow. */
export const advanceBeatBySpeed = (beat: number, deltaSeconds: number, speed: number, referenceSpeed: number, baseCadence: number): number =>
  (beat + deltaSeconds * baseCadence * clamp(speed / Math.max(referenceSpeed, Number.EPSILON), .35, 1.6)) % 1;
/** Moves a value towards its target by a share per second, without overshooting. */
export const easeToward = (value: number, target: number, rate: number, deltaSeconds: number): number => value + (target - value) * Math.min(1, rate * deltaSeconds);
/** How fast an actor travels on screen, in scene widths per second. */
export const screenSpeed = (actor: Pick<MutableActor, "vx" | "vy">, speed: number): number => speed * Math.hypot(actor.vx, actor.vy / SCENE_ASPECT);
/** How long the reply to a pat lasts. */
export const TWITCH_MS = 500;
const GESTURE_SLOT_MS = 2_400, GESTURE_MS = 340;
/** A resting animal is seldom quite still: in most slots it makes one small, short movement. None in low motion or while a contact still calms the scene. */
export const restGesture = (actor: MutableActor, time: number, context: ActorMotionContext): number => {
  if (isLowMotion(context.preferences) || context.elapsedMs < actor.calmUntilMs) return 0;
  const seed = Math.floor(time / GESTURE_SLOT_MS) * 3.1 + actor.turnBias * 11.3;
  if (seeded01(seed) < .25) return 0;
  const start = 200 + seeded01(seed + 1) * (GESTURE_SLOT_MS - GESTURE_MS - 400), progress = clamp((time % GESTURE_SLOT_MS - start) / GESTURE_MS, 0, 1);
  return (seeded01(seed + 2) < .5 ? -1 : 1) * Math.sin(progress * Math.PI);
};
export const turnToward = (actor: MutableActor, desiredX: number, desiredY: number, deltaSeconds: number, responsiveness: number, score: SceneScore, urgency = 1): void => {
  const desired = normalize(desiredX, desiredY), currentAngle = Math.atan2(actor.vy, actor.vx), desiredAngle = Math.atan2(desired.y, desired.x), angularDifference = Math.atan2(Math.sin(desiredAngle - currentAngle), Math.cos(desiredAngle - currentAngle));
  const maximumTurn = Math.min(responsiveness * deltaSeconds, score.maxAcceleration * .62 * urgency * deltaSeconds / Math.max(actor.currentSpeed, .012));
  const nextAngle = currentAngle + clamp(angularDifference, -maximumTurn, maximumTurn); actor.vx = Math.cos(nextAngle); actor.vy = Math.sin(nextAngle);
};
/** A scene's own steering. It waits while a contact or leaving cover is turning the actor. */
export const steer = (actor: MutableActor, desiredX: number, desiredY: number, deltaSeconds: number, responsiveness: number, score: SceneScore): void => {
  if (!actor.turnTarget) turnToward(actor, desiredX, desiredY, deltaSeconds, responsiveness, score);
};
/** Direction of travel as seen on screen, where a scene is wider than it is high. */
export const screenHeading = (actor: Pick<MutableActor, "vx" | "vy">): number => Math.atan2(actor.vy, actor.vx * SCENE_ASPECT);
const STEEPEST_PITCH = .87;
/** Animals painted from the side are mirrored by direction and tilted along their path. Beyond the
 *  steepest pitch they narrow, as a turning body does, so the mirroring happens while they are thin. */
export const sideView = (actor: Pick<MutableActor, "vx" | "vy">): { pitch: number; narrow: number } => {
  const pitch = Math.atan2(actor.vy, Math.abs(actor.vx) * SCENE_ASPECT), steep = clamp((Math.abs(pitch) - STEEPEST_PITCH) / (Math.PI / 2 - STEEPEST_PITCH), 0, 1), narrow = Math.max(.08, Math.cos(steep * Math.PI / 2));
  return { pitch: (actor.vx < 0 ? -1 : 1) * clamp(pitch, -STEEPEST_PITCH, STEEPEST_PITCH) * narrow, narrow };
};
/** The speed of a run that starts or goes on within a few seconds of a contact: no faster than the base speed, so a pat never makes an animal quicker. */
export const calmed = (actor: MutableActor, speed: number, context: ActorMotionContext): number => context.elapsedMs < actor.calmUntilMs ? Math.min(speed, context.score.baseSpeed) : speed;
const dartStates: ReadonlySet<string> = new Set(["flying", "fluttering", "crawling", "dragging"]);
/** Once per moving behaviour instance (seeded, ~50%), lifts the target speed toward maxSpeed for 300-600 ms. Never in low motion, in the wind-down or within 4 s of a contact; accelerateAndMove still caps it. */
export const withDart = (actor: MutableActor, time: number, behavior: SceneScore["behaviors"][number], target: number, context: ActorMotionContext): number => {
  if (!dartStates.has(behavior.state) || isLowMotion(context.preferences) || context.elapsedMs < actor.calmUntilMs || scenePhaseAt(context.score, context.elapsedMs).phase === "wind-down") return target;
  const { cycle, index, progress, durationMs } = behaviorAt(context.score, time, context.variants.motion === "continuous", actor.phase), seed = (cycle * context.score.behaviors.length + index) * 7.31 + actor.turnBias * 5.7 + actor.phase * .013;
  if (seeded01(seed) >= .5) return target;
  const length = 300 + seeded01(seed + 1) * 300, start = seeded01(seed + 2) * Math.max(0, durationMs - length);
  return lerp(target, context.score.maxSpeed, Math.sin(clamp((progress * durationMs - start) / length, 0, 1) * Math.PI));
};
export const accelerateAndMove = (actor: MutableActor, targetSpeed: number, deltaSeconds: number, score: SceneScore): number => {
  actor.currentSpeed += clamp(clamp(targetSpeed * actor.pace, 0, Math.min(score.maxSpeed, actor.speedCap)) - actor.currentSpeed, -score.maxAcceleration * .62 * deltaSeconds, score.maxAcceleration * .62 * deltaSeconds);
  actor.x += actor.vx * actor.currentSpeed * deltaSeconds; actor.y += actor.vy * actor.currentSpeed * deltaSeconds; return actor.currentSpeed;
};
export const aheadOf = (actor: MutableActor): Point => ({ x: actor.x + actor.vx * actor.currentSpeed * .7, y: actor.y + actor.vy * actor.currentSpeed * .7 });
export const keepInsideFrame = (actor: MutableActor, deltaSeconds: number, score: SceneScore): void => {
  const { minX, maxX, minY, maxY } = score.containment, margin = .06;
  // Where the actor would be shortly: a fast one needs more room to turn.
  const { x, y } = aheadOf(actor); let avoidX = actor.vx, avoidY = actor.vy;
  if (x < minX + margin) avoidX += (minX + margin - x) * 24; if (x > maxX - margin) avoidX -= (x - maxX + margin) * 24;
  if (y < minY + margin) avoidY += (minY + margin - y) * 24; if (y > maxY - margin) avoidY -= (y - maxY + margin) * 24;
  // Tighter than any other turn: a goal beyond the edge must not cancel this one out.
  turnToward(actor, avoidX, avoidY, deltaSeconds, 5.5, score, 2.4);
};
// The centre, an inner ring and an outer ring of the body.
const bodySamples: readonly Point[] = [{ x: 0, y: 0 }, ...[.5, .85].flatMap((radius, ring) => Array.from({ length: 6 }, (_, index) => ({ x: Math.cos((index + ring / 2) * Math.PI / 3) * radius, y: Math.sin((index + ring / 2) * Math.PI / 3) * radius })))];
const outlineBounds = new WeakMap<readonly Readonly<Point>[], { left: number; right: number; top: number; bottom: number }>();
/** Whether an outline's bounding box comes within reach of an actor. Most scenery lies far away, and this runs several times in every step. */
const isNear = (outline: readonly Readonly<Point>[], { x, y }: Point, reach: number): boolean => {
  let bounds = outlineBounds.get(outline);
  if (!bounds) { const across = outline.map((point) => point.x), down = outline.map((point) => point.y); outlineBounds.set(outline, bounds = { left: Math.min(...across), right: Math.max(...across), top: Math.min(...down), bottom: Math.max(...down) }); }
  return x + reach >= bounds.left && x - reach <= bounds.right && y + reach * SCENE_ASPECT >= bounds.top && y - reach * SCENE_ASPECT <= bounds.bottom;
};
/** Share of an actor's body behind the scene's cover, from 0 to 1. */
export const coveredShare = (actor: Pick<MutableActor, "x" | "y" | "angle" | "scale">, score: SceneScore): number => {
  if (score.occlusionZones.length === 0) return 0;
  const width = score.displayWidth * actor.scale, cos = Math.cos(actor.angle), sin = Math.sin(actor.angle);
  const reach = Math.max(score.body.halfWidth, score.body.halfHeight) * width, near = score.occlusionZones.filter((zone) => isNear(zone.outline, actor, reach));
  if (near.length === 0) return 0;
  const covered = bodySamples.filter((sample) => {
    const across = sample.x * score.body.halfWidth * width, down = sample.y * score.body.halfHeight * width;
    const x = actor.x + across * cos - down * sin, y = actor.y + (across * sin + down * cos) * SCENE_ASPECT;
    return near.some((zone) => insideOutline(zone.outline, x, y));
  });
  return covered.length / bodySamples.length;
};
