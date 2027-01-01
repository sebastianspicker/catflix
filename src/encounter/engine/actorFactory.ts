import type { BirdPlan } from "./motionBird";
import type { Point, SceneId, SceneActorSnapshot } from "../../domain";
import { LAID_HEADING, layString } from "./motionString";
import { initialPlacement } from "./simulationPlacement";
import { normalize } from "./simulationMath";
import type { MothFlight } from "./motionMoth";

export interface MutableActor extends SceneActorSnapshot {
  stretchX: number;
  stretchY: number;
  vx: number;
  vy: number;
  pauseUntilMs: number;
  responseUntilMs: number;
  baseScale: number;
  phase: number;
  anchorY: number;
  turnBias: number;
  currentSpeed: number;
  /** The string's current pull: the rhythm step it belongs to and where it is headed. */
  pullIndex: number;
  goal: Point;
  /** The way the string's knot points on screen, in radians; it turns only as the knot travels. */
  heading: number;
  /** Where a paw holds the string, which way the tail is drawn from there, and where the knot is drawn to tighten it. */
  hold: { index: number; at: Point; away: number; knot: Point } | undefined;
  /** Where the latest pat touched the string, from the knot (0) to the tail (1). */
  shiverAt: number;
  /** The resting gesture an animal is moving towards; `gesture` follows it smoothly. */
  gestureTarget: number;
  /** Vertical speed of a bird coming down to its perch. */
  sinkSpeed: number;
  /** A heading to turn to gradually, set by a contact or by leaving cover. */
  turnTarget: Point | undefined;
  turnUntilMs: number;
  coveredMs: number;
  leavingCover: boolean;
  turnStartMs: number;
  /** A touched bird comes down before its hold begins. */
  landsFirst: boolean;
  /** Which way a bird shows itself, -1 left to 1 right; it passes through 0 while the bird turns around. */
  side: number;
  foldPhase: number;
  /** Moth: where it is in its flight and landing. */
  flight: MothFlight | undefined;
  /** No darts until this time; set on every actor by any accepted contact. */
  calmUntilMs: number;
  /** The authored behaviour actually being performed, unlike the renderer label in animationState. */
  behaviorState: SceneActorSnapshot["animationState"];
  /** What an animal that follows the shared rhythm is doing in this step; its sound and its label follow this instead of the authored behaviour. */
  performing: SceneActorSnapshot["animationState"] | undefined;
  catchStage: "free" | "pinned" | "limp";
  catchSinceMs: number;
  /** Pinned: the earliest end without a paw. Limp: when it slips away. */
  catchEndsMs: number;
  cooldownUntilMs: number;
  /** Where the paw caught it. */
  paw: Point;
  lastPatMs: number;
  patQuietUntilMs: number;
  twitchAtMs: number;
  twitchSign: -1 | 1;
  /** Slipping away from a catch until this time. */
  slipUntilMs: number;
  /** Set each step: the fastest it may travel now, and the share of its target speed it keeps. */
  speedCap: number;
  pace: number;
  /** The part of `angle` that a catch or twitch added in the latest step. */
  lean: number;
  /** The stillness guard: how long it has not visibly moved, whether the moving behaviour has taken over, and how long it has moved since. */
  stillMs: number;
  stirring: boolean;
  movedMs: number;
  /** Beetle and mouse: the rhythm step it is in, its visit under a frond or in the hole, and when the last one ended. A bird notes there when it last went behind the planter. */
  runIndex: number;
  hide: { stage: "go" | "enter" | "under" | "creep" | "peek" | "out" | "wait" | "leave"; sinceMs: number; coveredAtStart: number; waitMs: number; byPaw?: boolean } | undefined;
  lastHideMs: number;
  /** Birds: what it is doing on the floor or above it. */
  bird: BirdPlan | undefined;
  /** Mouse: where the present leg of a run ends, whether it turns round in this stop, and the lean of its run. */
  leg: { fromX: number; x: number; arc: number } | undefined;
  legTurn: boolean;
  /** Beetle and mouse: a pat, or for the mouse a catch, sends it to cover once it moves again. */
  toCover: boolean;
  tilt: number;
  /** Koi: its quick turn, its time under the pads, and its rises to the surface. */
  koi: { flick: Point | undefined; flickAtMs: number; out: Point | undefined; coverMs: number; riseAtMs: number; riseMs: number; lastRiseMs: number; ringed: boolean; ring: Point & { atMs: number } | undefined };
}

interface RandomSource {
  next(): number;
  signed(): number;
}

export function createActors(sceneId: SceneId, actorCount: number, random: RandomSource): MutableActor[] {
  const actors: MutableActor[] = [];
  for (let index = 0; index < actorCount; index += 1) actors.push(createActor(sceneId, index, actorCount, random));
  return actors;
}

function createActor(sceneId: SceneId, index: number, actorCount: number, random: RandomSource): MutableActor {
  const drawn = normalize(random.signed(), random.signed()), direction = sceneId === "mouse-hole" ? { x: 1, y: 0 } : drawn;
  const placement = initialPlacement(sceneId, random.next(), random.next(), index, actorCount);
  const baseScale = 0.92 + random.next() * 0.16;
  const mouse = sceneId === "mouse-hole" ? { hide: { stage: "peek" as const, sinceMs: 0, coveredAtStart: 0, waitMs: 1_400 } } : {};
  return {
    id: `${sceneId}-${index + 1}`, x: placement.x, y: placement.y, vx: direction.x || 1, vy: direction.y, angle: 0, state: "moving", visible: true, scale: baseScale,
    stretchX: 1, stretchY: 1, facing: direction.x < 0 ? -1 : 1, animationState: "resting", stateProgress: 0, gait: random.next(), effort: 0, gesture: 0, lift: 0,
    depth: 2 + placement.y, alpha: 1, scaleX: 1, scaleY: 1, pauseUntilMs: 0, responseUntilMs: 0, baseScale,
    previous: { x: placement.x, y: placement.y, angle: 0, scale: baseScale },
    phase: random.next() * 1_200 + index * 650, anchorY: placement.y, turnBias: random.signed(), currentSpeed: 0, pullIndex: -1, goal: placement, heading: LAID_HEADING, hold: undefined, shiverAt: 0, trail: sceneId === "red-string" ? layString(placement) : undefined, gestureTarget: 0, sinkSpeed: 0, turnTarget: undefined, turnUntilMs: 0, coveredMs: 0, leavingCover: false, turnStartMs: 0, landsFirst: false, side: direction.x < 0 ? -1 : 1, foldPhase: 0, flight: undefined, calmUntilMs: 0, behaviorState: "resting", performing: undefined, wing: 0,
    caught: 0, twitch: 0, roll: 0, runIndex: -1, hide: undefined, lastHideMs: 0, bird: undefined, catchStage: "free", catchSinceMs: 0, catchEndsMs: 0, cooldownUntilMs: 0, paw: { x: placement.x, y: placement.y }, lastPatMs: -Infinity, patQuietUntilMs: 0, twitchAtMs: -Infinity, twitchSign: -1, slipUntilMs: 0, speedCap: Infinity, pace: 1, lean: 0, stillMs: 0, stirring: false, movedMs: 0, leg: undefined, legTurn: false, toCover: false, tilt: 0, ...mouse,
    koi: { flick: undefined, flickAtMs: 0, out: undefined, coverMs: 0, riseAtMs: 0, riseMs: 0, lastRiseMs: 0, ringed: false, ring: undefined },
  };
}
