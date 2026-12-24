import type { Point, SceneId, SceneActorSnapshot } from "../../domain";
import { initialPlacement } from "./simulationPlacement";
import { normalize } from "./simulationMath";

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
  /** How hard the string is being pulled, eased, 0 to 1. */
  propulsion: number;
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
  landingCycle: number;
  /** No darts until this time; set on every actor by any accepted contact. */
  calmUntilMs: number;
  /** The authored behaviour actually being performed, unlike the renderer label in animationState. */
  behaviorState: SceneActorSnapshot["animationState"];
}

interface RandomSource {
  next(): number;
  signed(): number;
}

export function createActors(sceneId: SceneId, actorCount: number, random: RandomSource): MutableActor[] {
  const actors: MutableActor[] = [];
  for (let index = 0; index < actorCount; index += 1) actors.push(createActor(sceneId, index, random));
  return actors;
}

function createActor(sceneId: SceneId, index: number, random: RandomSource): MutableActor {
  const direction = normalize(random.signed(), random.signed());
  const placement = initialPlacement(sceneId, random.next(), random.next());
  const baseScale = 0.92 + random.next() * 0.16;
  return {
    id: `${sceneId}-${index + 1}`, x: placement.x, y: placement.y, vx: direction.x || 1, vy: direction.y, angle: 0, state: "moving", visible: true, scale: baseScale,
    stretchX: 1, stretchY: 1, facing: direction.x < 0 ? -1 : 1, animationState: "resting", stateProgress: 0, gait: random.next(), effort: 0, gesture: 0, lift: 0,
    depth: 2 + placement.y, alpha: 1, scaleX: 1, scaleY: 1, pauseUntilMs: 0, responseUntilMs: 0, baseScale,
    previous: { x: placement.x, y: placement.y, angle: 0, scale: baseScale },
    phase: random.next() * 1_200 + index * 650, anchorY: placement.y, turnBias: random.signed(), currentSpeed: 0, propulsion: 0, gestureTarget: 0, sinkSpeed: 0, turnTarget: undefined, turnUntilMs: 0, coveredMs: 0, leavingCover: false, turnStartMs: 0, landsFirst: false, side: direction.x < 0 ? -1 : 1, foldPhase: 0, landingCycle: -1, calmUntilMs: 0, behaviorState: "resting", wing: 0,
  };
}
