import { SCENE_ASPECT, type Point, type SceneScore } from "../../domain";
import type { MutableActor } from "./actorFactory";
import { ROPE_THICKNESS_SHARE, ropeDistance } from "./ropeCurve";

/** How far a position lies from the drawn animal widened by `margin`: at most 1 on it. The string is all of its curve that no cover hides, every other animal a turned ellipse. */
export const reachOf = (score: SceneScore, actor: MutableActor, point: Point, margin: number): number => {
  if (score.id === "red-string") return ropeDistance(actor, point, score.occlusionZones) / (ROPE_THICKNESS_SHARE / 2 + margin);
  const width = score.displayWidth * actor.scale, x = point.x - actor.x, y = (point.y - actor.y) / SCENE_ASPECT, cos = Math.cos(actor.angle), sin = Math.sin(actor.angle);
  return Math.hypot((x * cos + y * sin) / (score.body.halfWidth * width + margin), (y * cos - x * sin) / (score.body.halfHeight * width + margin));
};
