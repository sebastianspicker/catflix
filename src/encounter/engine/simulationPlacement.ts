import type { Point, SceneId } from "../../domain";
import { clamp } from "./simulationMath";
import { mouseHole } from "./motionMouse";

export function initialPlacement(sceneId: SceneId, xRandom: number, yRandom: number, index = 0, count = 1): Point {
  // Two birds start in their own halves of the floor, clear of each other.
  if (sceneId === "balcony-birds") { const x = count < 2 ? .3 + xRandom * .42 : .27 + index * .34 + xRandom * .13; return { x, y: clamp(.89 - x * .2 + yRandom * .018, .72, .83) }; }
  // The mouse scene begins with the nose in the hole.
  if (sceneId === "mouse-hole") return { x: mouseHole.peek, y: mouseHole.y };
  const [x, xSpan, y, ySpan] = sceneId === "koi-pool" ? [.42, .3, .32, .38] : sceneId === "paper-moth" ? [.24, .52, .3, .36] : sceneId === "beetle-under-the-fern" ? [.3, .4, .54, .12] : [.69, .03, .762, .012];
  return { x: x + xRandom * xSpan, y: y + yRandom * ySpan };
}
