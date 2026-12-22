import type { Point, SceneId } from "../../domain";
import { clamp } from "./simulationMath";

export function initialPlacement(sceneId: SceneId, xRandom: number, yRandom: number): Point {
  if (sceneId === "balcony-birds") { const x = .3 + xRandom * .42; return { x, y: clamp(.89 - x * .2 + yRandom * .018, .72, .83) }; }
  const [x, xSpan, y, ySpan] = sceneId === "koi-pool" ? [.42, .3, .32, .38] : sceneId === "paper-moth" ? [.24, .52, .3, .36] : sceneId === "beetle-under-the-fern" ? [.3, .4, .54, .12] : [.3, .5, .3, .4];
  return { x: x + xRandom * xSpan, y: y + yRandom * ySpan };
}
