import type { AnimationState, EncounterBeat, InteractionPolicy, SceneResponse, SceneScore } from "../../domain";
import type { AudioProfile, ContentManifest } from "./contentManifest";

/** The catalogue's only authored scene source, with manifest and runtime inputs together. */
export type AuthoredScene = ContentManifest & {
  readonly runtime: AuthoredRuntime & {
    encounterStates: readonly [AnimationState, AnimationState, AnimationState];
  };
};

interface AuthoredRuntime extends Omit<SceneScore, "id" | "durationMs" | "audioEventKinds" | "encounter" | "interactionPolicy"> {
  touchPolicy: { allowedResponses: readonly SceneResponse[]; };
}

const withAudioProvenance = (audio: NonNullable<AuthoredScene["audio"]>): AudioProfile => ({
  ...audio,
  provenance: audio.eventKinds.map((eventKind) => ({
    eventKind,
    source: "Synthesized in the browser by Catflix",
    license: "Original work (MIT)",
    eligible: true,
  })),
});

export function compileContentManifest(scene: AuthoredScene): ContentManifest {
  const manifest = { ...scene };
  Reflect.deleteProperty(manifest, "runtime");
  const { audio } = manifest;
  return { ...manifest, ...(audio ? { audio: withAudioProvenance(audio) } : {}) };
}

const REST_MS = 5_000, FINALE_MS = 10_000;

function compileEncounter(scene: AuthoredScene): readonly EncounterBeat[] {
  const [resting, moving, finale] = scene.runtime.encounterStates, total = scene.finiteDurationMs;
  const beat = (phase: EncounterBeat["phase"], durationMs: number, behaviorState: AnimationState): EncounterBeat => ({
    id: `${scene.id}:${phase}`,
    phase,
    durationMs: [durationMs, durationMs],
    behaviorState,
  });
  const invitation = total * .05, occlusion = total * .1, reappearance = total * .08, response = total * .17, rest = Math.min(REST_MS, total * .05), windDown = total * .15, closing = Math.min(FINALE_MS, total * .12);
  return [
    beat("invitation", invitation, resting),
    // The passage takes what the other beats leave, about .3 of the scene.
    beat("passage", total - invitation - occlusion - reappearance - response - rest - windDown - closing, moving),
    beat("occlusion", occlusion, moving),
    beat("reappearance", reappearance, "reappearing"),
    beat("contact-response", response, moving),
    beat("rest", rest, resting),
    beat("wind-down", windDown, moving),
    beat("finale", closing, finale),
  ];
}

export function compileSceneScore(scene: AuthoredScene): SceneScore {
  const { touchPolicy, ...runtime } = scene.runtime;
  const interactionPolicy: InteractionPolicy = {
    targetMode: "subject-only",
    hitMargin: .03,
    allowedResponses: touchPolicy.allowedResponses,
    catch: { holdMs: 250, secondPatMs: 1_500, maxHoldMs: 5_000, limpMs: [2_000, 3_000], cooldownMs: 4_000 },
    brake: { touches: 12, windowMs: 6_000, calmMs: [6_000, 8_000] },
    neverEscalate: true,
  };
  return { ...runtime, id: scene.id, durationMs: scene.finiteDurationMs, audioEventKinds: scene.audio?.eventKinds ?? [], encounter: compileEncounter(scene), interactionPolicy };
}
