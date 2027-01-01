import type { Point, SceneEvent, SceneScore, SceneSimulation, SceneSnapshot, SimulationPreferences, SoundEvent, VariantSelection } from "../../domain";
import { createActors } from "./actorFactory";
import { advanceActorForFixedStep } from "./actorMotion";
import { ContactController } from "./contactController";
import { admitLiveSoundEvent, createAudioScheduler, updateSceneAudio } from "./sceneAudio";
import { FixedSceneClock, SeededRandom } from "./sceneClock";
import { sceneSnapshot } from "./sceneSnapshot";
import { isLowMotion, scenePhaseAt } from "./simulationTiming";
import type { EncounterAudioMetadata } from "./sceneAudio";

/** One step of an actor, live or shadow: the stillness limit compares it with where it was before. */
const step: typeof advanceActorForFixedStep = (actor, encounter, deltaMs, context) => {
  actor.previous.x = actor.x; actor.previous.y = actor.y; actor.previous.angle = actor.angle; actor.previous.scale = actor.scale;
  advanceActorForFixedStep(actor, encounter, deltaMs, context);
};

/** Pure fixed-step encounter engine. The compiled score is its sole scene input. */
export const createSceneSimulationEngine = (score: SceneScore, audio: EncounterAudioMetadata | undefined, variants: VariantSelection, seed: number, preferences: SimulationPreferences): SceneSimulation => {
  const sceneId = score.id;
  // A touched run can only pick which of the contact-free schedule's events survive, never add
  // to it: the shadow below replays the same fixed steps with no touches, purely to arbitrate
  // sound. It has no observable surface of its own and is absent whenever contacts or sound are impossible.
  const hasShadow = score.audioEventKinds.length > 0 && audio?.enabled === true && variants.sound === "on" && preferences.playbackMode !== "tv-passive";
  const clock = new FixedSceneClock();
  let random = new SeededRandom(seed), elapsedMs = 0, liveScheduler = createAudioScheduler(), shadowScheduler = createAudioScheduler(), completionSent = false;
  const contacts = new ContactController(score, preferences, () => random.next());
  const actorCount = isLowMotion(preferences) ? score.lowMotionOverride.actorCount : score.actorCount[0] + Math.floor(random.next() * (score.actorCount[1] - score.actorCount[0] + 1));
  let lastPhase = scenePhaseAt(score, 0).phase, actors = createActors(sceneId, actorCount, random), shadowActors = hasShadow ? structuredClone(actors) : undefined, frameEvents: SceneEvent[] = [], pendingEvents: SceneEvent[] = [], soundEvents: SoundEvent[] = [];
  function advance(deltaMs: number): SceneSnapshot {
    frameEvents = pendingEvents; pendingEvents = [];
    clock.advance(deltaMs, () => elapsedMs, score.durationMs, advanceFixedStep);
    soundEvents = frameEvents.filter((event): event is Extract<SceneEvent, { type: "audio" }> => event.type === "audio").map(({ kind, x, y, atMs }) => ({ kind, x, y, atMs }));
    return snapshot();
  }
  function advanceFixedStep(stepMs: number): void {
    const deltaMs = Math.min(stepMs, score.durationMs - elapsedMs); elapsedMs = Math.min(score.durationMs, elapsedMs + deltaMs);
    const encounter = scenePhaseAt(score, elapsedMs);
    if (encounter.phase !== lastPhase) { frameEvents.push({ type: "phase-change", phase: encounter.phase, beatId: encounter.id, atMs: elapsedMs }); lastPhase = encounter.phase; }
    frameEvents.push(...contacts.step(actors, elapsedMs));
    const context = { sceneId, score, variants, preferences, elapsedMs, forcedRestUntilMs: contacts.state.forcedRestUntilMs, actors };
    for (const actor of actors) { step(actor, encounter, deltaMs, context); }
    // Switching to low motion mid-run also leaves only its number of animals on screen.
    if (isLowMotion(preferences)) actors.forEach((actor, index) => { if (index >= score.lowMotionOverride.actorCount) actor.visible = false; });
    if (shadowActors) {
      const shadowContext = { sceneId, score, variants, preferences, elapsedMs, forcedRestUntilMs: 0, actors: shadowActors };
      for (const actor of shadowActors) step(actor, encounter, deltaMs, shadowContext);
      const scheduled = updateSceneAudio(sceneId, score, audio, variants.sound === "on", elapsedMs, shadowActors, shadowScheduler);
      const admitted = admitLiveSoundEvent(score, scheduled, actors, elapsedMs, contacts.state.forcedRestUntilMs, contacts.state.quietUntilMs);
      frameEvents.push(...admitted.frameEvents);
    } else {
      frameEvents.push(...updateSceneAudio(sceneId, score, audio, variants.sound === "on", elapsedMs, actors, liveScheduler).frameEvents);
    }
    if (elapsedMs >= score.durationMs && !completionSent) { frameEvents.push({ type: "complete", atMs: elapsedMs }); completionSent = true; }
  }
  function touch(point: Point, pointerId = 0) { const contact = contacts.touch(actors, elapsedMs, point, pointerId); pendingEvents.push(...contact.events); return contact.result; }
  function move(point: Point, pointerId = 0): void { pendingEvents.push(...contacts.move(actors, elapsedMs, point, pointerId)); }
  function release(pointerId = 0): void { pendingEvents.push(...contacts.release(actors, elapsedMs, pointerId)); }
  function releaseAll(): void { pendingEvents.push(...contacts.releaseAll(actors, elapsedMs)); }
  function snapshot(): SceneSnapshot {
    return sceneSnapshot({ score, elapsedMs, forcedRestUntilMs: contacts.state.forcedRestUntilMs, actors, soundEvents, frameEvents, pendingEvents, reminder: contacts.state.reminder, interpolationAlpha: clock.alpha, latestContact: contacts.state.latest });
  }
  function dismissReminder(): SceneSnapshot { contacts.dismissReminder(); return snapshot(); }
  return { score, variants, advance, touch, move, release, releaseAll, snapshot, dismissReminder };
};
