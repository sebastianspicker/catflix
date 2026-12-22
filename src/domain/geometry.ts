import type { Point } from "./encounter";

/** The middle of a scene that every screen shows, as shares of its width and height; only what lies outside is ever cropped. */
export const VISIBLE_SHARE = { width: .84, height: .79 } as const;

export const insideOutline = (outline: readonly Readonly<Point>[], x: number, y: number): boolean => {
  let inside = false;
  for (let index = 0, last = outline.length - 1; index < outline.length; last = index, index += 1) {
    const a = outline[index]!, b = outline[last]!;
    if (a.y > y !== b.y > y && x < (b.x - a.x) * (y - a.y) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
};
