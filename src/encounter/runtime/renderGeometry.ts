import { SCENE_ASPECT, VISIBLE_SHARE, type Point, type SceneActorSnapshot, type SceneId, type SceneMotionMode, type SceneScore, type SceneSnapshot } from "../../domain";

/** Pose sheets hold 8 frames (4 by 2); any frame number wraps into that range. */
const poseIndex = (poseFrame: number): number => ((Math.floor(poseFrame) % 8) + 8) % 8;
export const poseTextureFrame = (poseFrame: number): string => `pose-${poseIndex(poseFrame)}`;
export const poseHalfTextureFrame = (poseFrame: number, side: -1 | 1): string => `${poseTextureFrame(poseFrame)}-${side < 0 ? "L" : "R"}`;
/** Horizontal mirroring of a side-view picture: birds are painted facing right, the koi facing left. */
export const spriteMirror = (sceneId: SceneId, facing: -1 | 1): -1 | 1 => sceneId === "balcony-birds" ? facing : sceneId === "koi-pool" && facing > 0 ? -1 : 1;
export const orderedActors = (state: SceneSnapshot): SceneActorSnapshot[] => [...state.actors].sort((left, right) => left.depth - right.depth);

const teleportDistance = 0.12;

/**
 * Blends an actor's transform toward its most recent fixed step using the clock's leftover
 * fraction, so 60Hz simulation steps read smoothly on faster displays and jittery rAF cadences.
 * Position, angle (shortest arc) and scale are blended; pose frame and alpha are not. The blend
 * is skipped for an invisible actor or one whose position jumped further than a plausible single
 * step, so teleports and reappearances snap instead of sliding.
 */
export function interpolateActor(actor: SceneActorSnapshot, alpha: number): SceneActorSnapshot {
  if (alpha <= 0 || !actor.visible) return actor;
  const { previous } = actor;
  if (Math.hypot(actor.x - previous.x, actor.y - previous.y) > teleportDistance) return actor;
  return {
    ...actor,
    x: previous.x + (actor.x - previous.x) * alpha,
    y: previous.y + (actor.y - previous.y) * alpha,
    angle: previous.angle + shortestAngleDelta(previous.angle, actor.angle) * alpha,
    scale: previous.scale + (actor.scale - previous.scale) * alpha,
  };
}

function shortestAngleDelta(from: number, to: number): number {
  const twoPi = Math.PI * 2;
  return ((to - from + Math.PI) % twoPi + twoPi) % twoPi - Math.PI;
}

export function poseCrop(sheetWidth: number, sheetHeight: number, poseFrame: number): { x: number; y: number; width: number; height: number } {
  const frame = poseIndex(poseFrame);
  const width = Math.floor(sheetWidth / 4);
  const height = Math.floor(sheetHeight / 2);
  return { x: (frame % 4) * width, y: frame < 4 ? 0 : sheetHeight - height, width, height };
}

// Hoisted out of poseAnchor(): it is called once per visible actor every frame, and rebuilding this
// map (and its Point literals) on every call was a measurable per-frame allocation.
const defaultAnchor: Point = { x: .5, y: .5 };
const poseAnchors = new Map<Exclude<SceneId, "red-string">, readonly Point[]>([
  ["balcony-birds", [{ x: .5, y: .58 }, { x: .51, y: .58 }, { x: .49, y: .58 }, { x: .5, y: .61 }, { x: .48, y: .53 }, { x: .47, y: .52 }, { x: .48, y: .53 }, { x: .5, y: .82 }]],
  ["koi-pool", [{ x: .5, y: .5 }]],
  ["paper-moth", [{ x: .48, y: .49 }, { x: .49, y: .5 }, { x: .5, y: .51 }, { x: .5, y: .52 }, { x: .6, y: .51 }, { x: .59, y: .51 }, { x: .58, y: .51 }, { x: .48, y: .52 }]],
  ["beetle-under-the-fern", [{ x: .5, y: .53 }]],
]);

export function poseAnchor(sceneId: SceneId, poseFrame: number): Point {
  if (sceneId === "red-string") return defaultAnchor;
  const frame = poseIndex(poseFrame);
  const sceneAnchors = poseAnchors.get(sceneId);
  return sceneAnchors?.at(frame) ?? sceneAnchors?.[0] ?? defaultAnchor;
}

/** Every stage shows at least this central share of a scene; animals stay inside it. */

/**
 * Where the 16:9 scene lies on a stage. It fills the stage like a cover image, but is never cropped
 * beyond the visible share: an upright screen shows dark bands instead of losing the animals.
 */
export function sceneRect(stageWidth: number, stageHeight: number): Rect {
  const fullWidth = stageHeight * SCENE_ASPECT;
  const width = Math.max(1, Math.round(Math.min(Math.max(stageWidth, fullWidth), stageWidth / VISIBLE_SHARE.width, fullWidth / VISIBLE_SHARE.height)));
  const height = Math.max(1, Math.round(width / SCENE_ASPECT));
  return { x: Math.round((stageWidth - width) / 2), y: Math.round((stageHeight - height) / 2), width, height };
}

/** Converts a position on the stage into scene coordinates. */
export function scenePoint(stageWidth: number, stageHeight: number, x: number, y: number): Point {
  const scene = sceneRect(stageWidth, stageHeight);
  return { x: (x - scene.x) / scene.width, y: (y - scene.y) / scene.height };
}

export const ropeThickness = (sceneWidth: number): number => Math.max(4, Math.round(sceneWidth * .01));

export function ropeCurve(actor: SceneActorSnapshot, width: number, height: number, sceneMotionMode: SceneMotionMode): { start: Point; control: Point; end: Point } {
  const deformation = sceneMotionMode === "low" ? .25 : 1;
  const end = { x: actor.x * width, y: actor.y * height };
  const start = { x: Math.max(0, end.x - width * .32), y: Math.min(height, end.y + height * (.08 + actor.stateProgress * .08) * deformation) };
  return { start, control: { x: (start.x + end.x) / 2, y: end.y + height * (.12 + actor.stateProgress * .12) * deformation }, end };
}

export function quadraticPoints(start: Point, control: Point, end: Point): Point[] {
  return Array.from({ length: 13 }, (_, index) => {
    const t = index / 12;
    const inverse = 1 - t;
    return { x: inverse * inverse * start.x + 2 * inverse * t * control.x + t * t * end.x, y: inverse * inverse * start.y + 2 * inverse * t * control.y + t * t * end.y };
  });
}

export interface Rect { x: number; y: number; width: number; height: number }

interface MothWingHalf {
  side: -1 | 1;
  /** Source rect inside the pose sheet. */
  src: Rect;
  /** Where the half's inner edge (body axis) sits, as a fraction of the full display width measured from the anchor. */
  edge: number;
  /** Horizontal scale: the outer edge folds toward the body as wing grows. */
  scale: number;
  /** Width of the half at scale 1, as a fraction of the full display width. */
  widthFraction: number;
}

/** Splits a moth pose at its horizontal centre into two halves, each scaled toward the body axis by (1 - wing). */
export function mothWingHalves(crop: Rect, wing: number, anchorX: number): [MothWingHalf, MothWingHalf] {
  const leftWidth = Math.floor(crop.width / 2);
  const edge = leftWidth / crop.width - anchorX;
  const scale = 1 - wing;
  return [
    { side: -1, src: { ...crop, width: leftWidth }, edge, scale, widthFraction: leftWidth / crop.width },
    { side: 1, src: { ...crop, x: crop.x + leftWidth, width: crop.width - leftWidth }, edge, scale, widthFraction: (crop.width - leftWidth) / crop.width },
  ];
}

/** "Enhanced" lifts an animal by a screen blend with this grey; both renderers use the same formula. */
export const ENHANCED_LIFT = 0x3a3a3a;
const lifted = (color: string): string => `#${[1, 3, 5].map((at) => { const value = Number.parseInt(color.slice(at, at + 2), 16), lift = ENHANCED_LIFT & 0xff; return Math.round(value + lift - value * lift / 255).toString(16).padStart(2, "0"); }).join("")}`;
const wingColors = { fill: "#46639b", edge: "#2c3f6e" }, liftedWingColors = { fill: lifted(wingColors.fill), edge: lifted(wingColors.edge) };
export const birdWingColors = (enhanced: boolean): { fill: string; edge: string } => enhanced ? liftedWingColors : wingColors;

type WingPoint = readonly [number, number];
const wingOutline: readonly WingPoint[] = [[0, 0], [.3, -.15], [.75, -.1], [1, 0], [.6, .13]];
const wingEdgeBand: readonly WingPoint[] = [[0, 0], [.3, -.15], [.75, -.1], [1, 0], [.75, -.04], [.3, -.09]];

// The painted wing meets the body here, as a fraction of the bird's 3:4 picture cell.
const SHOULDER: Point = { x: .58, y: .47 }, BIRD_CELL_RATIO = 4 / 3;
/** Paper-cut wing (fill plus a thin leading-edge band) in screen space, rooted at the bird's shoulder and raised by wing * 50 degrees. */
export function birdWingPolygon(actor: SceneActorSnapshot, displayWidth: number, width: number, height: number): { fill: Point[]; edge: Point[] } {
  const anchor = poseAnchor("balcony-birds", actor.poseFrame);
  const length = displayWidth * .45;
  const theta = actor.wing * 50 * Math.PI / 180;
  const shoulder = { x: (SHOULDER.x - anchor.x) * displayWidth, y: (SHOULDER.y - anchor.y) * displayWidth * BIRD_CELL_RATIO };
  const along = { x: -Math.cos(theta), y: -Math.sin(theta) };
  const across = { x: -Math.sin(theta), y: Math.cos(theta) };
  const cos = Math.cos(actor.angle);
  const sin = Math.sin(actor.angle);
  const place = ([u, v]: WingPoint): Point => {
    const x = (shoulder.x + along.x * u * length + across.x * v * length) * actor.facing * actor.scaleX;
    const y = (shoulder.y + along.y * u * length + across.y * v * length) * actor.scaleY;
    return { x: actor.x * width + x * cos - y * sin, y: actor.y * height + x * sin + y * cos };
  };
  return {
    fill: wingOutline.map(place),
    edge: wingEdgeBand.map(place),
  };
}

/**
 * Offscreen copy of the plate inside each cover outline (stage colour first, then the plate at its
 * background alpha), so drawing it over the animals makes them pass behind the real planter or fern.
 */
export function buildForegroundCanvas(plate: CanvasImageSource, zones: SceneScore["occlusionZones"], width: number, height: number, plateAlpha: number): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) return canvas;
  // Filling the outlines and painting onto them is much cheaper than clipping to all of them.
  context.fillStyle = STAGE_COLOR;
  for (const { outline } of zones) {
    context.beginPath();
    outline.forEach((point, index) => { if (index === 0) context.moveTo(point.x * width, point.y * height); else context.lineTo(point.x * width, point.y * height); });
    context.closePath();
    context.fill();
  }
  context.globalCompositeOperation = "source-atop";
  context.globalAlpha = plateAlpha;
  context.drawImage(plate, 0, 0, width, height);
  return canvas;
}

/** The colour behind every scene and in the bands beside it; matches .simulation-stage. */
export const STAGE_COLOR = "#040711";
/** Identical for both variants: "enhanced" lifts the subject, not the scene. */
export const PLATE_ALPHA = .78;
