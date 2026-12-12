import type { EncounterBeat, SceneId } from "../../domain";
import type { MutableActor } from "./actorFactory";
import { advanceBeetle } from "./motionBeetle";
import { advanceBird } from "./motionBird";
import { advanceKoi, advanceString } from "./motionKoiString";
import { advanceMoth } from "./motionMoth";
import { advanceAuthoredActor, applyCrouch, applyOcclusion, syncRendererFields } from "./motionRuntime";
import type { ActorMotionContext, MotionStrategy } from "./motionTypes";

export { scenePhaseAt } from "./simulationTiming";

const sceneStrategies: Readonly<Record<SceneId, MotionStrategy>> = {
  "balcony-birds": advanceBird,
  "koi-pool": advanceKoi,
  "paper-moth": advanceMoth,
  "beetle-under-the-fern": advanceBeetle,
  "red-string": advanceString,
};

export const advanceActorForFixedStep = (actor: MutableActor, encounter: EncounterBeat, deltaMs: number, context: ActorMotionContext): void => {
  resetVisualState(actor);
  if (context.elapsedMs < context.forcedRestUntilMs || encounter.phase === "finale") { pauseActor(actor, false, context); return; }
  if (actor.hiddenUntilMs > context.elapsedMs) { actor.visible = false; actor.state = "hidden"; syncRendererFields(actor, context); return; }
  actor.visible = true;
  if (actor.pauseUntilMs > context.elapsedMs) { pauseActor(actor, true, context); return; }
  advanceAuthoredActor(sceneStrategies, actor, deltaMs, context); applyOcclusion(actor, context); syncRendererFields(actor, context);
};

const resetVisualState = (actor: MutableActor): void => { actor.opacity = 1; actor.stretchX = 1; actor.stretchY = 1; actor.scale = actor.baseScale; actor.motionEnergy = 0; actor.state = "moving"; actor.wing = 0; };
const pauseActor = (actor: MutableActor, showContactResponse: boolean, context: ActorMotionContext): void => {
  actor.visible = true; actor.state = "paused"; actor.currentSpeed = 0; actor.propulsion = 0; actor.motionEnergy = 0;
  turnHead(actor, context.elapsedMs);
  if (showContactResponse) applyCrouch(actor, context.elapsedMs);
  syncRendererFields(actor, context, true);
};
// Facing flips at the midpoint of a 250 ms squeeze; a negative turnStartMs marks the flip as done.
const turnHead = (actor: MutableActor, elapsedMs: number): void => {
  if (actor.turnStartMs === 0) return;
  const turn = elapsedMs - Math.abs(actor.turnStartMs);
  if (turn < 0) return;
  if (turn >= 125 && actor.turnStartMs > 0) { actor.facing = actor.facing === 1 ? -1 : 1; actor.turnStartMs = -actor.turnStartMs; }
  if (turn < 250) actor.stretchX = Math.abs(Math.cos(Math.PI * turn / 250));
};
