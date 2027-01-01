import type { ActorState, AnimationState, SceneId } from "../../domain";

const states = new Map<SceneId, { paused: AnimationState; moving: AnimationState }>([
  ["balcony-birds", { paused: "perching", moving: "flying" }],
  ["koi-pool", { paused: "gliding", moving: "swimming" }],
  ["paper-moth", { paused: "landed", moving: "fluttering" }],
  ["beetle-under-the-fern", { paused: "sheltering", moving: "crawling" }],
  ["red-string", { paused: "resting", moving: "dragging" }],
  ["mouse-hole", { paused: "freezing", moving: "scurrying" }],
]);

export function sceneAnimationState(sceneId: SceneId, state: ActorState): AnimationState {
  if (state === "occluded") return "reappearing";
  const sceneStates = states.get(sceneId);
  if (!sceneStates) return "resting";
  return state === "paused" ? sceneStates.paused : sceneStates.moving;
}
