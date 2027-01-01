import type { SceneId, VariantSelection } from "./scene";

export interface Point { x: number; y: number; }
/** Scenes are painted and simulated in 16:9; every position is a fraction of that picture. */
export const SCENE_ASPECT = 16 / 9;
export type ActorState = "moving" | "paused" | "occluded";
export type AnimationState = "perching" | "hopping" | "flying" | "gliding" | "swimming" | "fluttering" | "landed" | "crawling" | "sheltering" | "dragging" | "resting" | "scurrying" | "freezing" | "reappearing";
export type SceneMotionMode = "standard" | "low";
export type PlaybackMode = "tablet-touch" | "tv-passive";
export type EncounterPhase = "invitation" | "passage" | "occlusion" | "reappearance" | "contact-response" | "rest" | "wind-down" | "finale";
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

/** What a scene does for a single pat. */
export type SceneResponse = "head-turn" | "hop" | "reroute" | "land" | "pause" | "reverse" | "hide" | "redirect";
/** Every pat on an animal gets at least a twitch; a held or quickly repeated one catches it. */
export interface TouchResponse { accepted: boolean; response?: SceneResponse | "twitch" | "catch"; }
export interface EncounterBeat {
  id: string;
  phase: EncounterPhase;
  durationMs: readonly [number, number];
  behaviorState: AnimationState;
}
export interface InteractionPolicy {
  targetMode: "subject-only" | "disabled";
  /** Added around the drawn body, as a share of the scene's width. */
  hitMargin: number;
  allowedResponses: readonly SceneResponse[];
  /** A paw that stays down or pats twice pins the animal; it then lies limp and slips away. */
  catch: { holdMs: number; secondPatMs: number; maxHoldMs: number; limpMs: readonly [number, number]; cooldownMs: number };
  /** So many touches in the window, hit or miss, calm the whole scene. */
  brake: { touches: number; windowMs: number; calmMs: readonly [number, number] };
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
  | { type: "catch-started"; actorId: string; atMs: number }
  | { type: "catch-ended"; actorId: string; atMs: number }
  | { type: "rest-window"; reason: "contact-brake" | "authored"; durationMs: number; atMs: number }
  | { type: "contact-reminder"; id: "contact-brake"; touches: number; windowMs: number; dismissible: true; editorialSafetyCap: true; atMs: number }
  | { type: "complete"; atMs: number };
/** The red string behind its knot: a chain of scene positions from the knot to the tail, after and before the latest step. */
export interface StringShape {
  points: readonly Point[];
  previous: readonly Point[];
  /** While a paw holds it taut: how far along from the knot (0 to 1) it is held, and its faint tremble, -1 to 1. */
  heldAt: number;
  strain: number;
  /** Where a pat touched it, from the knot (0) to the tail (1), and how far its shiver has run, 0 to 1. */
  shiverAt: number;
  shiverAge: number;
}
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
  /** Moth: how far the wings are folded, 0 to 0.8. Bird: how far the wing is raised, 0 to 1. Beetle: how far the legs are drawn in, 0 to 1. Mouse: how far it sits up, 0 to 1. All 0 at rest. */
  wing: number;
  /** The red string only: its shape behind the knot. */
  trail?: StringShape | undefined;
  /** Where the swimming or walking cycle stands, in turns. */
  gait: number;
  /** How far the koi's or the mouse's tail swings in that cycle, or how far a bird's wing is open, 0 to 1. */
  effort: number;
  /** A small movement of a resting animal, such as a tilted head: -1 to 1, 0 when still. */
  gesture: number;
  /** Height above the ground, as a share of the scene's height. */
  lift: number;
  /** How far the animal is caught, eased, 0 to 1; it covers both the pin and the limp time after it. */
  caught: number;
  /** A short, decaying reply to a pat, -1 to 1; much weaker in low motion. */
  twitch: number;
  /** Beetle: how far it has tipped over, 0 on its feet to 1 on its back. Mouse: how far it lies flat on its side. */
  roll: number;
  /** A koi at the water's surface: how far it has risen, 0 to 1, and the ring spreading from where its mouth was. */
  surface?: { rise: number; ripple?: { x: number; y: number; progress: number } | undefined } | undefined;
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
  contactMark?: Point & { progress: number; strength: number } | undefined;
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
  /** A pointer goes down. All input happens at the current simulation time. */
  touch(point: Point, pointerId?: number): TouchResponse;
  move(point: Point, pointerId?: number): void;
  release(pointerId?: number): void;
  releaseAll(): void;
  snapshot(): SceneSnapshot;
  dismissReminder(): SceneSnapshot;
}
