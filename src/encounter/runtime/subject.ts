import type { Point, SceneActorSnapshot, SceneId } from "../../domain";
import { ENHANCED_LIFT } from "./renderGeometry";

/**
 * Each picture sheet holds one animal taken apart: 4 by 2 cells that lie exactly over each other.
 * The parts are put together again for every frame, so legs, wings and heads really move. Both
 * renderers place them by the same joints and angles.
 */
export const sheetCell = (sheet: { width: number; height: number }): { width: number; height: number } => ({ width: Math.floor(sheet.width / 4), height: Math.floor(sheet.height / 2) });

export type Pose = Pick<SceneActorSnapshot, "wing" | "gait" | "effort" | "gesture" | "roll">;
export type AnimalScene = Exclude<SceneId, "red-string">;
/** `at` is where the joint `pivot` is put, if not where it was painted; `shade` darkens a part, 0 to 1. */
interface Part { cell: number; pivot: Point; angle: number; scaleX: number; at?: Point; shade?: number }

/** The point of a cell that lies on the actor's position. */
const anchors: Readonly<Record<AnimalScene, Point>> = {
  "balcony-birds": { x: .5, y: .58 },
  "koi-pool": { x: .5, y: .5 },
  "paper-moth": { x: .498, y: .49 },
  "beetle-under-the-fern": { x: .5, y: .53 },
  "mouse-hole": { x: .635, y: .617 },
};
export const subjectAnchor = (sceneId: SceneId): Point => sceneId === "red-string" ? { x: .5, y: .5 } : anchors[sceneId];

// Hips from front to back; the left side first. Three legs step together: front and back of one side with the middle of the other.
// `reach` turns a leg forward (or back) while it walks, `swing` moves it around that place, so that every foot sweeps the same way along the body.
const hips: readonly (Point & { side: -1 | 1; half: 0 | .5; reach: number; swing: number })[] = [
  { x: .364, y: .391, side: -1, half: 0, reach: -.3, swing: .38 }, { x: .326, y: .468, side: -1, half: .5, reach: .5, swing: .36 }, { x: .332, y: .641, side: -1, half: 0, reach: .7, swing: .39 },
  { x: .611, y: .369, side: 1, half: .5, reach: -.35, swing: .4 }, { x: .664, y: .439, side: 1, half: 0, reach: .4, swing: .34 }, { x: .69, y: .609, side: 1, half: .5, reach: .6, swing: .36 },
];
const still = { angle: 0, scaleX: 1 };
/** A leg moves back and forth at an even pace, as a foot does that stands on the ground: a wave of straight lines from -1 to 1. */
const stride = (cycle: number): number => Math.asin(Math.sin(cycle * Math.PI * 2)) * 2 / Math.PI;

/** On its back the shell is darker and the legs lie over it, their hips drawn towards the middle. */
const BELLY_SHADE = .4;
function beetleParts(drawnIn: number, gait: number, gesture: number, roll: number): readonly Part[] {
  const onBack = roll > .5, inwards = onBack ? .45 : .35 * drawnIn;
  const legs = hips.map(({ x, y, side, half, reach, swing }, index) => ({ cell: index + 1, pivot: { x, y }, at: { x: x + (.5 - x) * inwards, y }, angle: -side * ((onBack ? .6 : 1) * reach + (onBack ? 1.2 : 1 - drawnIn) * swing * stride(gait + half)), scaleX: 1 }));
  const antennae = { cell: 7, pivot: { x: .48, y: .3 }, angle: gesture * .2 + Math.sin(gait * Math.PI * 4) * .05, scaleX: 1 };
  const body = { cell: 0, pivot: { x: .5, y: .5 }, ...still, shade: BELLY_SHADE * Math.min(1, roll * 2) };
  // The narrowing that hides this change of order is part of the actor's width.
  return onBack ? [antennae, body, ...legs] : [...legs, antennae, body];
}

/** `uneven` folds one wing further than the other, as a caught moth does. */
function mothParts(wing: number, uneven: number): readonly Part[] {
  const left = Math.min(1, Math.max(0, wing + uneven)), right = Math.min(1, Math.max(0, wing - uneven));
  return [
    { cell: 1, pivot: { x: .498, y: .49 }, angle: -.1 * left, scaleX: 1 - left },
    { cell: 2, pivot: { x: .498, y: .49 }, angle: .1 * right, scaleX: 1 - right },
    { cell: 0, pivot: { x: .5, y: .5 }, ...still },
  ];
}

/** Where a bird's feet are under its body. It tips about them to peck; `BACK` keeps its lowered head within the cell. */
const FEET: Point = { x: .48, y: .69 }, TIP = .62, NOD = .22, BACK = .06, BIRD_CELL = 512 / 384;
function birdParts(wing: number, gesture: number, tipped: number): readonly Part[] {
  const turn = tipped * TIP, cos = Math.cos(turn), sin = Math.sin(turn);
  const part = (cell: number, pivot: Point, angle: number): Part => {
    const x = pivot.x - FEET.x, y = (pivot.y - FEET.y) * BIRD_CELL;
    return { cell, pivot, angle: angle + turn, scaleX: 1, at: { x: FEET.x + x * cos - y * sin - BACK * tipped, y: FEET.y + (x * sin + y * cos) / BIRD_CELL } };
  };
  // A gesture one way flicks the tail, the other way lifts the head to look.
  return [
    part(2, { x: .359, y: .596 }, Math.max(0, gesture) * .5),
    part(1, { x: .638, y: .461 }, Math.min(0, gesture) * .4 + tipped * NOD),
    part(0, { x: .5, y: .5 }, 0),
    part(3, { x: .594, y: .453 }, 1.45 * wing),
  ];
}

// The mouse faces right in cells of 480 by 300 pixels. Far legs are painted darker behind the near ones.
// `phase` pairs the legs diagonally; lying flat, a leg is stretched out to `flat` with its hip at `down`, and a hind foot turns back.
const mousePaws = [
  { cell: 7, x: 244, y: 194, phase: 0, flat: .7, down: { x: 206, y: 214 } }, { cell: 6, x: 342, y: 194, phase: .5, flat: -.65, down: { x: 378, y: 214 } },
  { cell: 5, x: 222, y: 196, phase: .5, flat: .55, down: { x: 226, y: 210 } }, { cell: 4, x: 322, y: 196, phase: 0, flat: -.65, down: { x: 358, y: 210 } },
] as const;
const inCell = (x: number, y: number): Point => ({ x: x / 480, y: y / 300 });
const LEG_SWING = .55, SIT = .5, FLAT_DROP = 17;
/** `sit` raises the front about the haunch, `flat` lays it on its side with its legs stretched out. */
function mouseParts(sit: number, gait: number, effort: number, gesture: number, flat: number): readonly Part[] {
  const turn = -SIT * sit, cos = Math.cos(turn), sin = Math.sin(turn), phase = gait * Math.PI * 2, drop = FLAT_DROP * flat - 3 * effort * Math.abs(Math.sin(phase)) * (1 - flat);
  /** Where a point of the upper body goes. */
  const carried = (x: number, y: number): { x: number; y: number } => ({ x: 214 + (x - 214) * cos - (y - 226) * sin, y: 226 + (x - 214) * sin + (y - 226) * cos + drop });
  const placed = (cell: number, x: number, y: number, angle: number, at = carried(x, y)): Part => ({ cell, pivot: inCell(x, y), at: inCell(at.x, at.y), angle, scaleX: 1 });
  const [farHind, farFore, hind, fore] = mousePaws.map((leg) => {
    const cycle = (gait + leg.phase) * Math.PI * 2, front = leg.x > 300, swing = stride(gait + leg.phase);
    const hip = front ? carried(leg.x, leg.y) : { x: leg.x, y: leg.y }, up = 5 * Math.max(0, -Math.cos(cycle)) * (1 - flat);
    const angle = (1 - flat) * (LEG_SWING * swing - (front ? 1.1 * sit : 0)) + flat * (leg.flat + .3 * effort * swing);
    const part = placed(leg.cell, leg.x, leg.y, angle, { x: hip.x + (leg.down.x - hip.x) * flat, y: hip.y - up + (leg.down.y - hip.y) * flat });
    // It narrows to an edge and widens again facing the other way.
    return front ? part : { ...part, scaleX: Math.min(1, Math.max(-1, (.75 - flat) * 4)) };
  }) as [Part, Part, Part, Part];
  // A small wave while it runs; pinned, a slow whip.
  const wave = effort * (.06 + .2 * flat), root = wave * Math.sin(phase) + .13 * flat, tip = root + 2 * wave * Math.sin(phase - 1.7);
  const joint = carried(190, 204), tail = placed(2, 190, 204, root, joint);
  const end = placed(3, 105, 232, tip, { x: joint.x - 85 * Math.cos(root) - 28 * Math.sin(root), y: joint.y - 85 * Math.sin(root) + 28 * Math.cos(root) });
  const body = placed(0, 240, 180, turn);
  const head = placed(1, 338, 190, turn * .45 + gesture * .09 + .14 * flat);
  return [farHind, farFore, end, tail, hind, fore, body, head];
}

/** The parts of an animal from back to front, each turned about its joint. The koi is one piece and bends instead. */
export function subjectParts(sceneId: Exclude<AnimalScene, "koi-pool">, { wing, gait, effort, gesture, roll }: Pose): readonly Part[] {
  if (sceneId === "mouse-hole") return mouseParts(wing, gait, effort, gesture, roll);
  if (sceneId === "beetle-under-the-fern") return beetleParts(wing, gait, gesture, roll);
  if (sceneId === "paper-moth") return mothParts(wing, roll);
  return birdParts(wing, gesture, roll);
}

/** Sideways bend of the koi at a place along its body, 0 at the nose and 1 at the tail tip, as a share of the cell's width. */
export const koiBend = (along: number, { gait, effort }: Pick<Pose, "gait" | "effort">): number => effort * (.006 + .075 * along * along) * Math.sin((gait - along * .8) * Math.PI * 2);
const KOI_NOSE = .06, KOI_LENGTH = .87, KOI_SLICE = 3;
/** The bend at a place across the koi's cell, from 0 at its left edge to 1 at its right. */
export const koiBendAcross = (across: number, pose: Pick<Pose, "gait" | "effort">): number => koiBend(Math.min(1, Math.max(0, (across - KOI_NOSE) / KOI_LENGTH)), pose);

function drawKoi(context: CanvasRenderingContext2D, sheet: CanvasImageSource, width: number, height: number, pose: Pose): void {
  for (let x = 0; x < width; x += KOI_SLICE) {
    const slice = Math.min(KOI_SLICE, width - x);
    context.drawImage(sheet, x, 0, slice, height, x, koiBendAcross(x / width, pose) * width, slice, height);
  }
}

function drawParts(context: CanvasRenderingContext2D, sheet: CanvasImageSource, width: number, height: number, parts: readonly Part[], dark: () => CanvasImageSource): void {
  for (const { cell, pivot, angle, scaleX, at = pivot, shade = 0 } of parts) {
    context.save();
    context.translate(at.x * width, at.y * height);
    context.rotate(angle);
    context.scale(scaleX, 1);
    const draw = (source: CanvasImageSource): void => { context.drawImage(source, cell % 4 * width, Math.floor(cell / 4) * height, width, height, -pivot.x * width, -pivot.y * height, width, height); };
    draw(sheet);
    if (shade > 0) { context.globalAlpha = shade; draw(dark()); }
    context.restore();
  }
}

/** A black copy of the picture sheet; laid over a part it darkens it as a tint does. */
function silhouette(source: HTMLImageElement | HTMLCanvasElement): HTMLCanvasElement {
  const copy = document.createElement("canvas");
  copy.width = source.width;
  copy.height = source.height;
  const context = copy.getContext("2d");
  if (!context) return copy;
  context.drawImage(source, 0, 0);
  context.globalCompositeOperation = "source-in";
  context.fillRect(0, 0, copy.width, copy.height);
  return copy;
}

/** A copy of a picture with the "enhanced" lift, prepared once instead of filtering every frame. */
export function liftedCopy(source: HTMLImageElement): HTMLCanvasElement {
  const copy = document.createElement("canvas");
  copy.width = source.naturalWidth;
  copy.height = source.naturalHeight;
  const context = copy.getContext("2d");
  if (!context) return copy;
  context.drawImage(source, 0, 0);
  context.globalCompositeOperation = "screen";
  context.fillStyle = `#${ENHANCED_LIFT.toString(16)}`;
  context.fillRect(0, 0, copy.width, copy.height);
  context.globalCompositeOperation = "destination-in";
  context.drawImage(source, 0, 0);
  return copy;
}

export interface SubjectPainter {
  readonly canvas: HTMLCanvasElement;
  /** Puts the animal together in its present pose. */
  paint(pose: Pose): void;
}
export function createSubjectPainter(sheet: HTMLImageElement | HTMLCanvasElement, sceneId: AnimalScene): SubjectPainter {
  const { width, height } = sheetCell(sheet), canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  let painted = "", dark: HTMLCanvasElement | undefined;
  return {
    canvas,
    paint: (pose) => {
      const key = [pose.wing, pose.gait, pose.effort, pose.gesture, pose.roll].map((value) => value.toFixed(3)).join();
      if (!context || key === painted) return;
      painted = key;
      context.clearRect(0, 0, width, height);
      if (sceneId === "koi-pool") drawKoi(context, sheet, width, height, pose);
      else drawParts(context, sheet, width, height, subjectParts(sceneId, pose), () => dark ??= silhouette(sheet));
    },
  };
}
