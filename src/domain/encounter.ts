import type { SceneId, VariantSelection } from "./scene";

export interface Point { x: number; y: number; }
/** Scenes are painted and simulated in 16:9; every position is a fraction of that picture. */
export const SCENE_ASPECT = 16 / 9;
export type ActorState = "moving" | "paused" | "occluded";
export type AnimationState = "perching" | "hopping" | "flying" | "gliding" | "swimming" | "fluttering" | "landed" | "crawling" | "sheltering" | "dragging" | "resting" | "reappearing";
export type SceneMotionMode = "standard" | "low";
export type PlaybackMode = "tablet-touch" | "tv-passive";
export type EncounterPhase = "invitation" | "passage" | "occlusion" | "reappearance" | "contact-response" | "rest" | "finale";
type MovementTrajectory = "perch" | "spline" | "flutter" | "ground" | "rope";

/** Pure setup inputs; browser, catalogue, and persistence concerns stay outside domain. */
export interface SetupContext {
  stableDevice: true;
  protectedCables: true;
  openExit: true;
  supervised: true;
  roomLightBand: "dim" | "moderate" | "bright";
  viewingDistanceBand: "near-screen" | "room-display";
  observedCat?: "Arri" | "Ozzy" | "Mika" | undefined;
}

export interface SessionSetup {
  sceneId: SceneId;
  seed: number;
  variants: VariantSelection;
  playbackMode: PlaybackMode;
  sceneMotionMode: SceneMotionMode;
  setup: SetupContext;
}

export interface TouchResponse { accepted: boolean; response?: "head-turn" | "hop" | "reroute" | "land" | "pause" | "reverse" | "hide" | "redirect"; refractoryUntilMs?: number; }
export interface EncounterBeat {
  id: string;
  phase: EncounterPhase;
  durationMs: readonly [number, number];
  behaviorState: AnimationState;
}
export interface InteractionPolicy {
  targetMode: "subject-only" | "disabled";
  hitTolerance: number;
  refractoryMs: number;
  allowedResponses: readonly NonNullable<TouchResponse["response"]>[];
  rollingContactCap: { contacts: number; windowMs: number };
  restResponse: { durationMs: readonly [number, number]; editorialSafetyCap: true };
  neverEscalate: true;
}
export interface OcclusionZone { id: string; outline: readonly Readonly<Point>[]; }
export interface SceneScore {
  id: SceneId;
  durationMs: number;
  actorCount: readonly [number, number];
  baseSpeed: number;
  maxSpeed: number;
  maxAcceleration: number;
  displayWidth: number;
  containment: { readonly minX: number; readonly maxX: number; readonly minY: number; readonly maxY: number; };
  interactionPolicy: InteractionPolicy;
  encounter: readonly EncounterBeat[];
  audioEventKinds: readonly string[];
  behaviors: readonly SceneBehaviorScore[];
  /** Half width and half height of the drawn animal, as fractions of its display width. */
  body: { readonly halfWidth: number; readonly halfHeight: number };
  /** Scenery in front of the animals, outlined in scene coordinates along its painted edge. */
  occlusionZones: readonly OcclusionZone[];
  /** A place without cover, where an animal heads when it has been hidden for too long. */
  openSpot: Readonly<Point>;
  audioEventMappings: Readonly<Record<string, readonly AnimationState[]>>;
  lowMotionOverride: { actorCount: number; travelScale: number };
}
interface SceneBehaviorScore {
  state: AnimationState;
  durationMs: readonly [number, number];
  trajectory: MovementTrajectory;
}
export type SceneEvent =
  | { type: "audio"; kind: string; x: number; y: number; atMs: number }
  | { type: "phase-change"; phase: EncounterPhase; beatId: string; atMs: number }
  | { type: "contact-accepted"; actorId: string; atMs: number }
  | { type: "contact-response"; actorId: string; response: NonNullable<TouchResponse["response"]>; atMs: number }
  | { type: "rest-window"; reason: "editorial-contact-cap" | "authored"; durationMs: number; atMs: number }
  | { type: "contact-reminder"; id: "contact-cap"; acceptedContacts: number; windowMs: number; dismissible: true; editorialSafetyCap: true; atMs: number }
  | { type: "complete"; atMs: number };
/** The actor's fixed-step transform immediately before its most recent step, for renderer interpolation. */
interface ActorTransform { x: number; y: number; angle: number; scale: number; }
export interface SceneActorSnapshot extends Point {
  id: string;
  angle: number;
  state: ActorState;
  visible: boolean;
  scale: number;
  facing: -1 | 1;
  animationState: AnimationState;
  stateProgress: number;
  depth: number;
  alpha: number;
  scaleX: number;
  scaleY: number;
  /** Moth: how far the wings are folded, 0 to 0.8. Bird: how far the wing is raised, 0 to 1. Both 0 at rest. */
  wing: number;
  /** Where the swimming, walking or trailing cycle stands, in turns. */
  gait: number;
  /** How far the koi's tail or the string swings in that cycle, or how far a bird's wing is open, 0 to 1. */
  effort: number;
  /** A small movement of a resting animal, such as a tilted head: -1 to 1, 0 when still. */
  gesture: number;
  /** Height above the ground, as a share of the scene's height. */
  lift: number;
  previous: ActorTransform;
}
export interface SoundEvent extends Point { kind: string; atMs: number; }
export interface SceneSnapshot {
  sceneId: SceneId;
  elapsedMs: number;
  durationMs: number;
  complete: boolean;
  phase: EncounterPhase;
  beatId: string;
  remainingMs: number;
  /** Fixed-step accumulator leftover, as a fraction of one step (0 up to but excluding 1). Renderers use it to interpolate actor transforms between steps; it is not itself interpolated. */
  interpolationAlpha: number;
  /** The trace of the latest contact, where it landed; `progress` runs from 0 to 1 while it fades. */
  contactMark?: Point & { progress: number } | undefined;
  actors: readonly SceneActorSnapshot[];
  soundEvents: readonly SoundEvent[];
  events: readonly SceneEvent[];
  reminder?: Extract<SceneEvent, { type: "contact-reminder" }> | undefined;
}
export interface SimulationPreferences {
  sceneMotionMode?: SceneMotionMode;
  playbackMode?: PlaybackMode;
}

export interface SceneSimulation {
  readonly score: SceneScore;
  readonly variants: VariantSelection;
  advance(deltaMs: number): SceneSnapshot;
  touch(point: Point, timestampMs?: number): TouchResponse;
  snapshot(): SceneSnapshot;
  dismissReminder(): SceneSnapshot;
}
