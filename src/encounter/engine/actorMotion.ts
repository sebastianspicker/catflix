import type { AnimationState, EncounterBeat, SceneId } from "../../domain";
import type { MutableActor } from "./actorFactory";
import { advanceBeetle } from "./motionBeetle";
import { advanceBird, settleBird } from "./motionBird";
import { advanceKoi, advanceString, ROPE_FOLLOW } from "./motionKoiString";
import { accelerateAndMove, coveredShare } from "./motionMath";
import { advanceMoth, settleMoth } from "./motionMoth";
import { advanceAuthoredActor, applyCrouch, finishStep, syncRendererFields } from "./motionRuntime";
import { sceneAnimationState } from "./simulationAnimation";
import { lerp } from "./simulationMath";
import { scenePhaseAt } from "./simulationTiming";
import type { ActorMotionContext, MotionStrategy, SettleStrategy } from "./motionTypes";

const slowToStop: SettleStrategy = (actor, deltaSeconds, context) => {
  actor.propulsion = lerp(actor.propulsion, 0, deltaSeconds * ROPE_FOLLOW);
  return accelerateAndMove(actor, 0, deltaSeconds, context.score) === 0;
};
const sceneStrategies: Readonly<Record<SceneId, { advance: MotionStrategy; settle: SettleStrategy; settling?: AnimationState }>> = {
  "balcony-birds": { advance: advanceBird, settle: settleBird, settling: "flying" },
  "koi-pool": { advance: advanceKoi, settle: slowToStop },
  "paper-moth": { advance: advanceMoth, settle: settleMoth, settling: "fluttering" },
  "beetle-under-the-fern": { advance: advanceBeetle, settle: slowToStop },
  "red-string": { advance: advanceString, settle: slowToStop },
};

export const advanceActorForFixedStep = (actor: MutableActor, encounter: EncounterBeat, deltaMs: number, context: ActorMotionContext): void => {
  const resting = context.elapsedMs < context.forcedRestUntilMs || encounter.phase === "finale";
  resetVisualState(actor);
  updateCover(actor, encounter, resting, deltaMs, context);
  if ((resting || actor.pauseUntilMs > context.elapsedMs) && !actor.leavingCover) { settleActor(actor, !resting, deltaMs / 1000, context); return; }
  advanceAuthoredActor(sceneStrategies[context.sceneId].advance, actor, deltaMs, context);
  if (coveredShare(actor, context.score) > .5) actor.state = "occluded";
  if (actor.responseUntilMs > context.elapsedMs) { applyCrouch(actor, context.elapsedMs); actor.motionEnergy = 1; }
  syncRendererFields(actor, context);
};

const LONGEST_COVER_MS = 1_200, REST_NOTICE_MS = 8_000;
/** Cover is brief: an actor leaves it after a few seconds, and before or during any long rest. */
const updateCover = (actor: MutableActor, encounter: EncounterBeat, resting: boolean, deltaMs: number, context: ActorMotionContext): void => {
  const covered = coveredShare(actor, context.score);
  actor.coveredMs = covered > .5 ? actor.coveredMs + deltaMs : 0;
  const restAhead = resting || encounter.phase === "rest" || scenePhaseAt(context.score, context.elapsedMs + REST_NOTICE_MS).phase === "rest";
  actor.leavingCover = actor.leavingCover ? covered > .15 : covered > .5 && (restAhead || actor.coveredMs > LONGEST_COVER_MS);
};

const resetVisualState = (actor: MutableActor): void => { actor.opacity = 1; actor.stretchX = 1; actor.stretchY = 1; actor.scale = actor.baseScale; actor.motionEnergy = 0; actor.state = "moving"; actor.visible = true; actor.wing = 0; };
const settleActor = (actor: MutableActor, showContactResponse: boolean, deltaSeconds: number, context: ActorMotionContext): void => {
  const { settle, settling } = sceneStrategies[context.sceneId], still = settle(actor, deltaSeconds, context);
  turnHead(actor, context.elapsedMs);
  finishStep(actor, context);
  if (still) actor.state = "paused";
  if (showContactResponse) applyCrouch(actor, context.elapsedMs);
  syncRendererFields(actor, context, still || actor.wing === 0 ? sceneAnimationState(context.sceneId, "paused") : settling);
};
// The bird turns at the midpoint of a 250 ms squeeze; a negative turnStartMs marks the turn as done.
const turnHead = (actor: MutableActor, elapsedMs: number): void => {
  if (actor.turnStartMs === 0) return;
  const turn = elapsedMs - Math.abs(actor.turnStartMs);
  if (turn < 0) return;
  if (turn >= 125 && actor.turnStartMs > 0) { actor.vx = -actor.vx; actor.turnStartMs = -actor.turnStartMs; }
  if (turn < 250) actor.stretchX = Math.abs(Math.cos(Math.PI * turn / 250));
};
