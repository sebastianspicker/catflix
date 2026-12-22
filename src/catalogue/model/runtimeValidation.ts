import { insideOutline, VISIBLE_SHARE, type AnimationState, type Point, type SceneId } from "../../domain";
import type { AuthoredScene } from "./authoredScene";

/** The behaviours each scene's motion code can perform; any other one would stop the scene. */
const performedStates: Readonly<Record<SceneId, readonly AnimationState[]>> = {
  "balcony-birds": ["perching", "hopping", "flying", "reappearing"],
  "koi-pool": ["gliding", "swimming", "reappearing"],
  "paper-moth": ["fluttering", "landed", "reappearing"],
  "beetle-under-the-fern": ["crawling", "sheltering", "reappearing"],
  "red-string": ["dragging", "resting", "reappearing"],
};

/** Faults in the part of a scene that drives the simulation; a wrong value here freezes or empties the stage. */
export function sceneRuntimeErrors(scene: AuthoredScene): string[] {
  const { runtime } = scene;
  const states = new Set<string>(runtime.behaviors.map((behavior) => behavior.state));
  const { containment } = runtime, soundKinds = scene.audio?.eventKinds ?? [];
  const checks: readonly (readonly [string, boolean])[] = [
    ["At least one behaviour is required.", runtime.behaviors.length > 0],
    ["A behaviour does not belong to this scene.", runtime.behaviors.every((behavior) => performedStates[scene.id].includes(behavior.state))],
    ["Every behaviour needs a positive, ordered duration range.", runtime.behaviors.every((behavior) => isRange(behavior.durationMs))],
    ["Every behaviour needs pose frames from 0 to 7.", runtime.behaviors.every((behavior) => behavior.poseFrames.length > 0 && behavior.poseFrames.every((frame) => Number.isInteger(frame) && frame >= 0 && frame <= 7))],
    ["The number of animals must be a whole number of at least 1.", isRange(runtime.actorCount) && [...runtime.actorCount, runtime.lowMotionOverride.actorCount].every((count) => Number.isInteger(count) && count >= 1)],
    ["Speeds and acceleration must be positive, and the base speed at most the maximum.", [runtime.baseSpeed, runtime.maxSpeed, runtime.maxAcceleration, runtime.lowMotionOverride.travelScale].every(isPositive) && runtime.baseSpeed <= runtime.maxSpeed],
    ["Sizes must be positive shares of the scene.", [runtime.displayWidth, runtime.subjectHitRadius, runtime.body.halfWidth, runtime.body.halfHeight].every((size) => isPositive(size) && size <= 1)],
    ["The containment must lie inside the part of the scene that every screen shows.", isShown(containment.minX, containment.maxX, VISIBLE_SHARE.width) && isShown(containment.minY, containment.maxY, VISIBLE_SHARE.height)],
    ["The open spot must lie inside the containment.", runtime.openSpot.x >= containment.minX && runtime.openSpot.x <= containment.maxX && runtime.openSpot.y >= containment.minY && runtime.openSpot.y <= containment.maxY],
    ["The open spot must not lie behind cover.", !runtime.occlusionZones.some((zone) => insideOutline(zone.outline, runtime.openSpot.x, runtime.openSpot.y))],
    ["Every cover outline needs at least three points inside the scene.", runtime.occlusionZones.every((zone) => zone.outline.length >= 3 && zone.outline.every(isInside))],
    ["The encounter names a state without a behaviour.", runtime.encounterStates.every((state) => states.has(state)) && states.has("reappearing")],
    ["Sound events and their behaviours must match.", sameNames(Object.keys(runtime.audioEventMappings), soundKinds) && Object.values(runtime.audioEventMappings).every((mapped) => mapped.length > 0 && mapped.every((state) => states.has(state)))],
    ["Contacts need a positive pause and at least one response.", isPositive(runtime.touchPolicy.refractoryMs) && runtime.touchPolicy.allowedResponses.length > 0],
    ["Every scene except the red string needs a pose sheet.", scene.id === "red-string" ? scene.visuals.ropeTextureUrl !== undefined : scene.visuals.subjectPoseSheetUrl !== undefined],
  ];
  return checks.flatMap(([message, valid]) => valid ? [] : [message]);
}

const isPositive = (value: number): boolean => Number.isFinite(value) && value > 0;
const isRange = ([minimum, maximum]: readonly [number, number]): boolean => isPositive(minimum) && isPositive(maximum) && minimum <= maximum;
const isShown = (minimum: number, maximum: number, share: number): boolean => minimum < maximum && minimum >= (1 - share) / 2 - 1e-9 && maximum <= (1 + share) / 2 + 1e-9;
const isInside = ({ x, y }: Readonly<Point>): boolean => x >= 0 && x <= 1 && y >= 0 && y <= 1;
const sameNames = (left: readonly string[], right: readonly string[]): boolean => left.length === right.length && left.every((name) => right.includes(name));
