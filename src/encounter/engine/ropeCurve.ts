import { insideOutline, SCENE_ASPECT, type OcclusionZone, type Point, type SceneActorSnapshot } from "../../domain";

/** The string's thickness as a share of the scene's width. */
export const ROPE_THICKNESS_SHARE = .01;

type RopeActor = Pick<SceneActorSnapshot, "x" | "y" | "twitch" | "trail">;

/** The string from its tail to the knot: a smooth line through the chain that follows the knot. Hit test and renderers share it, so touch and picture cannot disagree. */
export function ropePoints(actor: RopeActor, width: number, height: number): Point[] {
  const shape = actor.trail, knot = { x: actor.x * width, y: actor.y * height };
  if (!shape) return [knot];
  let chain: Point[] = [knot, ...shape.points.slice(1).map(({ x, y }) => ({ x: x * width, y: y * height }))];
  // A few passes of rounding take the corners out of sharp turns; the ends stay.
  for (let pass = 0; pass < 4; pass += 1) chain = chain.map((point, index) => {
    const before = chain[index - 1], after = chain[index + 1];
    return before && after ? { x: (before.x + 2 * point.x + after.x) / 4, y: (before.y + 2 * point.y + after.y) / 4 } : point;
  });
  const last = chain.length - 1, at = (index: number): Point => chain[Math.min(last, Math.max(0, index))]!;
  const curve = Array.from({ length: last * 2 + 1 }, (_, index) => {
    const from = index >> 1;
    if (index % 2 === 0) return at(from);
    const [a, b, c, d] = [at(from - 1), at(from), at(from + 1), at(from + 2)];
    return { x: (9 * (b.x + c.x) - a.x - d.x) / 16, y: (9 * (b.y + c.y) - a.y - d.y) / 16 };
  });
  return curve.map((point, index) => {
    const along = index / (curve.length - 1);
    // A pat's shiver starts where it touched and runs off both ways; a taut, held part trembles faintly.
    const shiver = actor.twitch * .018 * Math.exp(-(((Math.abs(along - shape.shiverAt) - shape.shiverAge * .7) / .14) ** 2));
    const strain = along < shape.heldAt ? shape.strain * .002 * Math.sin(along / shape.heldAt * Math.PI) : 0;
    // The knot itself stays where it is.
    const offset = (shiver + strain) * width * Math.min(1, along * 8);
    if (offset === 0) return point;
    const before = curve[Math.max(0, index - 2)]!, after = curve[Math.min(curve.length - 1, index + 2)]!, length = Math.hypot(after.x - before.x, after.y - before.y) || 1;
    return { x: point.x - (after.y - before.y) / length * offset, y: point.y + (after.x - before.x) / length * offset };
  }).reverse();
}

/** Which of a string's chain points lies nearest a scene position. */
export function nearestOn(points: readonly Point[], point: Point): number {
  const distances = points.map(({ x, y }) => Math.hypot(point.x - x, (point.y - y) / SCENE_ASPECT));
  return distances.indexOf(Math.min(...distances));
}

/** Distance from a scene position to the part of the string that no cover hides, in scene widths. */
export function ropeDistance(actor: RopeActor, point: Point, cover: readonly OcclusionZone[]): number {
  const height = 1 / SCENE_ASPECT, points = ropePoints(actor, 1, height), x = point.x, y = point.y * height;
  return Math.min(...points.slice(1).map((end, index) => {
    const start = points[index]!, dx = end.x - start.x, dy = end.y - start.y;
    // Neither can what has run off the picture.
    const middleX = start.x + dx / 2, middleY = (start.y + dy / 2) / height;
    if (middleX < 0 || middleX > 1 || middleY > 1 || cover.some((zone) => insideOutline(zone.outline, middleX, middleY))) return Infinity;
    const along = Math.min(1, Math.max(0, ((x - start.x) * dx + (y - start.y) * dy) / (dx * dx + dy * dy || 1)));
    return Math.hypot(x - start.x - dx * along, y - start.y - dy * along);
  }));
}
