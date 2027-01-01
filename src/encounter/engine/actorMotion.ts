import { SCENE_ASPECT, type AnimationState, type EncounterBeat, type SceneId } from "../../domain";
import type { MutableActor } from "./actorFactory";
import { HOLD_MS, PAT_QUIET_MS } from "./contactController";
import { advanceBeetle, settleBeetle } from "./motionBeetle";
import { advanceBird, settleBird } from "./motionBird";
import { advanceKoi, settleKoi } from "./motionKoi";
import { coveredShare, easeToward, TWITCH_MS } from "./motionMath";
import { advanceMoth, settleMoth } from "./motionMoth";
import { advanceMouse, settleMouse } from "./motionMouse";
import { advanceAuthoredActor, applyCrouch, finishStep, syncRendererFields } from "./motionRuntime";
import { advanceString, settleString } from "./motionString";
import { sceneAnimationState } from "./simulationAnimation";
import { isLowMotion, scenePhaseAt } from "./simulationTiming";
import type { ActorMotionContext, MotionStrategy, SettleStrategy } from "./motionTypes";

const sceneStrategies: Readonly<Record<SceneId, { advance: MotionStrategy; settle: SettleStrategy; settling?: AnimationState }>> = {
  "balcony-birds": { advance: advanceBird, settle: settleBird, settling: "flying" },
  "koi-pool": { advance: advanceKoi, settle: settleKoi },
  "paper-moth": { advance: advanceMoth, settle: settleMoth, settling: "fluttering" },
  "beetle-under-the-fern": { advance: advanceBeetle, settle: settleBeetle },
  "red-string": { advance: advanceString, settle: settleString },
  "mouse-hole": { advance: advanceMouse, settle: settleMouse },
};

export const advanceActorForFixedStep = (actor: MutableActor, encounter: EncounterBeat, deltaMs: number, context: ActorMotionContext): void => {
  const resting = context.elapsedMs < context.forcedRestUntilMs || encounter.phase === "finale";
  resetVisualState(actor);
  updateContact(actor, encounter, deltaMs / 1000, context);
  updateCover(actor, encounter, resting, deltaMs, context);
  if ((resting || actor.catchStage !== "free" || actor.pauseUntilMs > context.elapsedMs) && !actor.leavingCover) settleActor(actor, !resting, deltaMs / 1000, context);
  else moveActor(actor, deltaMs, context);
  updateStillness(actor, resting, deltaMs, context);
};

const moveActor = (actor: MutableActor, deltaMs: number, context: ActorMotionContext): void => {
  advanceAuthoredActor(sceneStrategies[context.sceneId].advance, actor, deltaMs, context);
  if (coveredShare(actor, context.score) > .5) actor.state = "occluded";
  if (actor.responseUntilMs > context.elapsedMs) applyCrouch(actor, context.elapsedMs);
  syncRendererFields(actor, context);
};

const WIND_DOWN_PACE = .7;
/** The eased catch pose, the decaying twitch and the speed limits of this step. */
const updateContact = (actor: MutableActor, encounter: EncounterBeat, deltaSeconds: number, context: ActorMotionContext): void => {
  actor.caught = easeToward(actor.caught, actor.catchStage === "free" ? 0 : 1, 10, deltaSeconds);
  if (actor.catchStage === "free" && actor.caught < .01) actor.caught = 0;
  const age = (context.elapsedMs - actor.twitchAtMs) / TWITCH_MS;
  actor.twitch = age < 1 ? Math.sin(age * Math.PI * 4) * (1 - age) * actor.twitchSign * (isLowMotion(context.preferences) ? .3 : 1) : 0;
  actor.speedCap = context.elapsedMs < actor.slipUntilMs ? context.score.baseSpeed : Infinity;
  // What still moves as the finale begins does not speed up again.
  actor.pace = encounter.phase === "wind-down" || encounter.phase === "finale" ? WIND_DOWN_PACE : 1;
};

/** Screen widths per second below which an animal does not visibly move, and how long it may stay so before it stirs. */
const VISIBLE_SPEED = .03, LONGEST_STILL_MS = 6_500, SHORTEST_MOVE_MS = 250, STIR_MS = 1_200;
const updateStillness = (actor: MutableActor, resting: boolean, deltaMs: number, context: ActorMotionContext): void => {
  if (resting || actor.catchStage !== "free" || !actor.visible) { actor.stillMs = 0; actor.stirring = false; return; }
  const speed = Math.hypot(actor.x - actor.previous.x, (actor.y - actor.previous.y) / SCENE_ASPECT) / (deltaMs / 1000);
  // Low motion travels slower throughout, so less counts as movement there.
  const moving = speed >= VISIBLE_SPEED * (isLowMotion(context.preferences) ? context.score.lowMotionOverride.travelScale : 1);
  if (actor.stirring) {
    if (moving) actor.movedMs += deltaMs;
    if (actor.movedMs >= STIR_MS) { actor.stirring = false; actor.stillMs = 0; }
    return;
  }
  // A start of a few frames is not seen as movement and does not end a stillness.
  actor.movedMs = moving ? actor.movedMs + deltaMs : 0;
  actor.stillMs = actor.movedMs >= SHORTEST_MOVE_MS ? 0 : actor.stillMs + deltaMs;
  if (actor.stillMs >= LONGEST_STILL_MS) { actor.stirring = true; actor.movedMs = 0; }
};

const LONGEST_COVER_MS = 1_200, REST_NOTICE_MS = 8_000;
/** Cover is brief: an actor leaves it after a few seconds, and before or during any long rest. */
const updateCover = (actor: MutableActor, encounter: EncounterBeat, resting: boolean, deltaMs: number, context: ActorMotionContext): void => {
  const covered = coveredShare(actor, context.score);
  actor.coveredMs = covered > .5 ? actor.coveredMs + deltaMs : 0;
  const ahead = scenePhaseAt(context.score, context.elapsedMs + REST_NOTICE_MS).phase, restAhead = resting || encounter.phase === "rest" || ahead === "rest" || ahead === "finale";
  // A visit under a frond or behind the moth's scenery has its own short limit.
  actor.leavingCover = actor.catchStage === "free" && !((actor.hide || actor.flight?.hidden) && !restAhead) && (actor.leavingCover ? covered > .15 : covered > .5 && (restAhead || actor.coveredMs > LONGEST_COVER_MS));
};

const resetVisualState = (actor: MutableActor): void => { actor.stretchX = 1; actor.stretchY = 1; actor.scale = actor.baseScale; actor.state = "moving"; actor.visible = true; actor.gestureTarget = 0; actor.lift = 0; actor.angle -= actor.lean; actor.lean = 0; actor.performing = undefined; };
const settleActor = (actor: MutableActor, showContactResponse: boolean, deltaSeconds: number, context: ActorMotionContext): void => {
  const { settle, settling } = sceneStrategies[context.sceneId], still = settle(actor, deltaSeconds, context);
  if (still) actor.landsFirst = false;
  // The hold is counted from the moment the bird sits, however long its way down was.
  if (actor.landsFirst) { actor.pauseUntilMs = Math.max(actor.pauseUntilMs, context.elapsedMs + HOLD_MS); actor.patQuietUntilMs = Math.max(actor.patQuietUntilMs, actor.pauseUntilMs + PAT_QUIET_MS); }
  turnHead(actor, context.elapsedMs);
  finishStep(actor, deltaSeconds, context);
  if (still) actor.state = "paused";
  if (showContactResponse) applyCrouch(actor, context.elapsedMs);
  syncRendererFields(actor, context, still || actor.wing === 0 ? sceneAnimationState(context.sceneId, "paused") : settling);
};
/** A contact that makes the bird look the other way does so once. */
const turnHead = (actor: MutableActor, elapsedMs: number): void => {
  if (actor.turnStartMs === 0 || elapsedMs < actor.turnStartMs) return;
  actor.vx = -actor.vx; actor.turnStartMs = 0;
};
