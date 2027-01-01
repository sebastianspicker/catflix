import type { AnimationState, EncounterPhase, SceneId, SceneResponse } from "../../domain";

const responseRules = new Map<string, SceneResponse>([
  ["balcony-birds:perching:*", "head-turn"],
  ["balcony-birds:*:*", "hop"],
  ["koi-pool:*:*", "redirect"],
  ["paper-moth:landed:*", "land"],
  ["paper-moth:*:*", "reroute"],
  ["beetle-under-the-fern:sheltering:*", "pause"],
  ["beetle-under-the-fern:crawling:reappearance", "reverse"],
  ["beetle-under-the-fern:crawling:*", "hide"],
  ["beetle-under-the-fern:*:reappearance", "reverse"],
  ["beetle-under-the-fern:*:*", "pause"],
  ["mouse-hole:scurrying:*", "hide"],
  ["mouse-hole:*:reappearance", "reverse"],
  ["mouse-hole:*:*", "pause"],
  ["red-string:resting:*", "pause"],
  ["red-string:*:*", "redirect"],
]);

export function contactResponseFor(sceneId: SceneId, state: AnimationState, phase: EncounterPhase, allowed: readonly SceneResponse[]): SceneResponse {
  const keys = [`${sceneId}:${state}:${phase}`, `${sceneId}:${state}:*`, `${sceneId}:*:${phase}`, `${sceneId}:*:*`];
  const preferred = keys.map((key) => responseRules.get(key)).find((response) => response !== undefined) ?? "redirect";
  return allowed.includes(preferred) ? preferred : allowed[0] ?? "redirect";
}
