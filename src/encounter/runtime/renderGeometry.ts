import type { Point, SceneActorSnapshot, SceneId, SceneMotionMode, SceneScore, SceneSnapshot } from "../../domain";

/** Pose sheets hold 8 frames (4 by 2); any frame number wraps into that range. */
const poseIndex = (poseFrame: number): number => ((Math.floor(poseFrame) % 8) + 8) % 8;
export const poseTextureFrame = (poseFrame: number): string => `pose-${poseIndex(poseFrame)}`;
export const poseHalfTextureFrame = (poseFrame: number, side: -1 | 1): string => `${poseTextureFrame(poseFrame)}-${side < 0 ? "L" : "R"}`;
export const spriteUsesHorizontalFlip = (sceneId: SceneId): boolean => sceneId === "balcony-birds";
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
  ["koi-pool", [{ x: .55, y: .72 }, { x: .34, y: .68 }, { x: .43, y: .66 }, { x: .44, y: .68 }, { x: .25, y: .69 }, { x: .41, y: .72 }, { x: .5, y: .72 }, { x: .42, y: .73 }]],
  ["paper-moth", [{ x: .48, y: .49 }, { x: .49, y: .5 }, { x: .5, y: .51 }, { x: .5, y: .52 }, { x: .6, y: .51 }, { x: .59, y: .51 }, { x: .58, y: .51 }, { x: .48, y: .52 }]],
  ["beetle-under-the-fern", [{ x: .5, y: .53 }, { x: .5, y: .53 }, { x: .5, y: .53 }, { x: .5, y: .53 }, { x: .5, y: .53 }, { x: .5, y: .53 }, { x: .5, y: .53 }, { x: .5, y: .53 }]],
]);

export function poseAnchor(sceneId: SceneId, poseFrame: number): Point {
  if (sceneId === "red-string") return defaultAnchor;
  const frame = poseIndex(poseFrame);
  const sceneAnchors = poseAnchors.get(sceneId);
  return sceneAnchors?.at(frame) ?? sceneAnchors?.[0] ?? defaultAnchor;
}

export function coverRect(sourceWidth: number, sourceHeight: number, targetWidth: number, targetHeight: number): { x: number; y: number; width: number; height: number } {
  const scale = Math.max(targetWidth / Math.max(sourceWidth, 1), targetHeight / Math.max(sourceHeight, 1));
  const width = sourceWidth * scale;
  const height = sourceHeight * scale;
  return { x: (targetWidth - width) / 2, y: (targetHeight - height) / 2, width, height };
}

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

export interface MothWingHalf {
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

export const birdWingColors = (enhanced: boolean): { fill: string; edge: string } => enhanced ? { fill: "#5b7ab3", edge: "#3d5287" } : { fill: "#46639b", edge: "#2c3f6e" };

type WingPoint = readonly [number, number];
const wingOutline: readonly WingPoint[] = [[0, 0], [.3, -.15], [.75, -.1], [1, 0], [.6, .13]];
const wingEdgeBand: readonly WingPoint[] = [[0, 0], [.3, -.15], [.75, -.1], [1, 0], [.75, -.04], [.3, -.09]];

/** Paper-cut wing (fill plus a thin leading-edge band) in screen space, rooted on the bird's back and raised by wing * 50 degrees. */
export function birdWingPolygon(actor: SceneActorSnapshot, displayWidth: number, width: number, height: number): { fill: Point[]; edge: Point[] } {
  const anchor = poseAnchor("balcony-birds", actor.poseFrame);
  const length = displayWidth * .45;
  const theta = actor.wing * 50 * Math.PI / 180;
  // Shoulder: on the back, slightly above and behind the body centre (the sprite faces +x before mirroring).
  const shoulder = { x: (.5 - anchor.x - .08) * displayWidth, y: (.5 - anchor.y) * displayWidth * .8 - .08 * displayWidth };
  const along = { x: -Math.cos(theta), y: -Math.sin(theta) };
  const across = { x: -Math.sin(theta), y: Math.cos(theta) };
  const cos = Math.cos(actor.angle);
  const sin = Math.sin(actor.angle);
  const place = ([u, v]: WingPoint): Point => {
    const x = (shoulder.x + along.x * u * length + across.x * v * length) * actor.facing;
    const y = shoulder.y + along.y * u * length + across.y * v * length;
    return { x: actor.x * width + x * cos - y * sin, y: actor.y * height + x * sin + y * cos };
  };
  return {
    fill: wingOutline.map(place),
    edge: wingEdgeBand.map(place),
  };
}

/**
 * Offscreen copy of the plate inside each occlusion zone (stage colour first, then the plate at its
 * background alpha), so drawing it over actors makes them pass behind the real planter, pots or fern.
 */
export function buildForegroundCanvas(plate: CanvasImageSource & { width: number; height: number }, zones: SceneScore["occlusionZones"], width: number, height: number, plateAlpha: number, stageColor: string): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) return canvas;
  const cover = coverRect(plate.width, plate.height, width, height);
  for (const zone of zones) {
    context.save();
    context.beginPath();
    context.rect(zone.minX * width, zone.minY * height, (zone.maxX - zone.minX) * width, (zone.maxY - zone.minY) * height);
    context.clip();
    context.fillStyle = stageColor;
    context.fillRect(0, 0, width, height);
    context.globalAlpha = plateAlpha;
    context.drawImage(plate, cover.x, cover.y, cover.width, cover.height);
    context.restore();
  }
  return canvas;
}

interface OccluderSurface {
  fillStyle(color: number, alpha: number): void;
  rect(x: number, y: number, width: number, height: number): void;
  ellipse(x: number, y: number, width: number, height: number): void;
}

export function drawOccluder(sceneId: SceneId, surface: OccluderSurface, width: number, height: number): void {
  // Foreground forms are intentionally static: they restore spatial layering without invented ambience.
  if (sceneId === "balcony-birds" || sceneId === "beetle-under-the-fern") return;
  if (sceneId === "koi-pool") { surface.fillStyle(0x1a3027, .14); surface.ellipse(width * .76, height * .84, width * .28, height * .08); return; }
  if (sceneId === "paper-moth") { surface.fillStyle(0x161516, .72); surface.rect(width * .93, 0, width * .07, height); return; }
  surface.fillStyle(0x1a1718, .24); surface.rect(0, 0, width * .025, height); surface.rect(width * .975, 0, width * .025, height);
}
