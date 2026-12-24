import type { Point, SceneActorSnapshot, SceneId } from "../../domain";
import { ENHANCED_LIFT } from "./renderGeometry";

/**
 * Each picture sheet holds one animal taken apart: 4 by 2 cells that lie exactly over each other.
 * The parts are put together again for every frame, so legs, wings and heads really move. Both
 * renderers place them by the same joints and angles.
 */
export const sheetCell = (sheet: { width: number; height: number }): { width: number; height: number } => ({ width: Math.floor(sheet.width / 4), height: Math.floor(sheet.height / 2) });

export type Pose = Pick<SceneActorSnapshot, "wing" | "gait" | "effort" | "gesture">;
export type AnimalScene = Exclude<SceneId, "red-string">;
interface Part { cell: number; pivot: Point; angle: number; scaleX: number }

/** The point of a cell that lies on the actor's position. */
const anchors: Readonly<Record<AnimalScene, Point>> = {
  "balcony-birds": { x: .5, y: .58 },
  "koi-pool": { x: .5, y: .5 },
  "paper-moth": { x: .498, y: .49 },
  "beetle-under-the-fern": { x: .5, y: .53 },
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

/** The parts of an animal from back to front, each turned about its joint. The koi is one piece and bends instead. */
export function subjectParts(sceneId: Exclude<AnimalScene, "koi-pool">, { wing, gait, gesture }: Pose): readonly Part[] {
  if (sceneId === "beetle-under-the-fern") return [
    ...hips.map(({ x, y, side, half, reach, swing }, index) => ({ cell: index + 1, pivot: { x, y }, angle: -side * (reach + swing * stride(gait + half)), scaleX: 1 })),
    { cell: 7, pivot: { x: .48, y: .3 }, angle: gesture * .2 + Math.sin(gait * Math.PI * 4) * .05, scaleX: 1 },
    { cell: 0, pivot: { x: .5, y: .5 }, ...still },
  ];
  if (sceneId === "paper-moth") return [
    { cell: 1, pivot: { x: .498, y: .49 }, angle: -.1 * wing, scaleX: 1 - wing },
    { cell: 2, pivot: { x: .498, y: .49 }, angle: .1 * wing, scaleX: 1 - wing },
    { cell: 0, pivot: { x: .5, y: .5 }, ...still },
  ];
  return [
    { cell: 2, pivot: { x: .359, y: .596 }, angle: gesture * -.38, scaleX: 1 },
    { cell: 1, pivot: { x: .638, y: .461 }, angle: gesture * .3, scaleX: 1 },
    { cell: 0, pivot: { x: .5, y: .5 }, ...still },
    { cell: 3, pivot: { x: .594, y: .453 }, angle: 1.45 * wing, scaleX: 1 },
  ];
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

function drawParts(context: CanvasRenderingContext2D, sheet: CanvasImageSource, width: number, height: number, parts: readonly Part[]): void {
  for (const { cell, pivot, angle, scaleX } of parts) {
    const x = pivot.x * width, y = pivot.y * height;
    context.save();
    context.translate(x, y);
    context.rotate(angle);
    context.scale(scaleX, 1);
    context.drawImage(sheet, cell % 4 * width, Math.floor(cell / 4) * height, width, height, -x, -y, width, height);
    context.restore();
  }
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
  let painted = "";
  return {
    canvas,
    paint: (pose) => {
      const key = [pose.wing, pose.gait, pose.effort, pose.gesture].map((value) => value.toFixed(3)).join();
      if (!context || key === painted) return;
      painted = key;
      context.clearRect(0, 0, width, height);
      if (sceneId === "koi-pool") drawKoi(context, sheet, width, height, pose);
      else drawParts(context, sheet, width, height, subjectParts(sceneId, pose));
    },
  };
}
