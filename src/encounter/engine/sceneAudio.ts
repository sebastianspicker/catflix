import type { MutableActor } from "./actorFactory";
import type { AnimationState, SceneEvent, SceneScore, SoundEvent } from "../../domain";

/** The engine sees only audio eligibility, never catalogue manifests or browser media. */
export interface EncounterAudioMetadata { enabled: boolean; }

interface AudioScheduler { states: AnimationState[]; lastEventMs: number; }
export const createAudioScheduler = (): AudioScheduler => ({ states: [], lastEventMs: -Infinity });

const mappedKind = (score: SceneScore, state: AnimationState): string | undefined => score.audioEventKinds.find((kind) => score.audioEventMappings[kind]?.includes(state));
const audioEvent = (kind: string, actor: MutableActor, elapsedMs: number): { events: SoundEvent[]; frameEvents: SceneEvent[] } => {
  const event = { kind, x: actor.x, y: actor.y, atMs: elapsedMs };
  return { events: [event], frameEvents: [{ type: "audio", ...event }] };
};

/**
 * A sound fires when an actor enters a mapped authored behaviour, at least 7 s (14 s for koi) after
 * the last one. Entries follow behaviorState, not the renderer label, so pauses, occlusion and the
 * finale never count as entries; the state an actor starts in is not an entry either. Cover does
 * not matter, so an animal behind scenery can still rustle; one that low motion took off the stage cannot.
 */
export const updateSceneAudio = (sceneId: string, score: SceneScore, audio: EncounterAudioMetadata | undefined, soundEnabled: boolean, elapsedMs: number, actors: MutableActor[], scheduler: AudioScheduler): { events: SoundEvent[]; frameEvents: SceneEvent[]; actorIndex: number } => {
  const first = scheduler.states.length === 0;
  let entered = -1;
  actors.forEach((actor, index) => { if (!first && entered < 0 && actor.visible && scheduler.states[index] !== actor.behaviorState && mappedKind(score, actor.behaviorState)) entered = index; scheduler.states[index] = actor.behaviorState; });
  const actor = actors[entered];
  if (!actor || !soundEnabled || !audio?.enabled || elapsedMs - scheduler.lastEventMs < (sceneId === "koi-pool" ? 14_000 : 7_000)) return { events: [], frameEvents: [], actorIndex: -1 };
  scheduler.lastEventMs = elapsedMs;
  return { ...audioEvent(mappedKind(score, actor.behaviorState)!, actor, elapsedMs), actorIndex: entered };
};

/**
 * Gates a contact-free shadow's scheduled event against the live run: the live actor that owns
 * the event must independently be in a state mapped to that kind, the live run must not be in a
 * rest window or hold a caught animal, and no contact may lie within the quiet window before this
 * instant. Every condition can only remove an event, so live sound events stay a subset of the
 * shadow's — contact responses never add sound.
 */
export const admitLiveSoundEvent = (score: SceneScore, shadow: { events: SoundEvent[]; actorIndex: number }, liveActors: MutableActor[], elapsedMs: number, forcedRestUntilMs: number, quietUntilMs: number): { events: SoundEvent[]; frameEvents: SceneEvent[] } => {
  const shadowEvent = shadow.events[0], actor = liveActors[shadow.actorIndex];
  if (!shadowEvent || !actor?.visible || elapsedMs < forcedRestUntilMs || elapsedMs < quietUntilMs || liveActors.some((item) => item.catchStage !== "free")) return { events: [], frameEvents: [] };
  return score.audioEventMappings[shadowEvent.kind]?.includes(actor.behaviorState) ? audioEvent(shadowEvent.kind, actor, elapsedMs) : { events: [], frameEvents: [] };
};
