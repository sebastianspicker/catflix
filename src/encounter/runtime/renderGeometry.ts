import { SCENE_ASPECT, VISIBLE_SHARE, type Point, type SceneActorSnapshot, type SceneId, type SceneMotionMode, type SceneScore, type SceneSnapshot } from "../../domain";

/** Horizontal mirroring of a side-view picture: birds are painted facing right, the koi facing left. */
export const spriteMirror = (sceneId: SceneId, facing: -1 | 1): -1 | 1 => sceneId === "balcony-birds" ? facing : sceneId === "koi-pool" && facing > 0 ? -1 : 1;
export const orderedActors = (state: SceneSnapshot): SceneActorSnapshot[] => [...state.actors].sort((left, right) => left.depth - right.depth);

const teleportDistance = 0.12;

/**
 * Blends an actor's transform toward its most recent fixed step using the clock's leftover
 * fraction, so 60Hz simulation steps read smoothly on faster displays and jittery rAF cadences.
 * Position, angle (shortest arc) and scale are blended; limbs and alpha are not. The blend
 * is skipped for an invisible actor or one whose position jumped further than a plausible single
 * step, so teleports and reappearances snap instead of sliding.
 */
export function interpolateActor(actor: SceneActorSnapshot, alpha: number): SceneActorSnapshot {
  if (alpha <= 0 || !actor.visible) return actor;
  const { previous } = actor;
  if (Math.hypot(actor.x - previous.x, actor.y - previous.y) > teleportDistance) return actor;
  const y = previous.y + (actor.y - previous.y) * alpha;
  return {
    ...actor,
    x: previous.x + (actor.x - previous.x) * alpha,
    y,
    // The ground below a bird does not move while the bird does.
    lift: actor.lift + actor.y - y,
    angle: previous.angle + shortestAngleDelta(previous.angle, actor.angle) * alpha,
    scale: previous.scale + (actor.scale - previous.scale) * alpha,
  };
}

function shortestAngleDelta(from: number, to: number): number {
  const twoPi = Math.PI * 2;
  return ((to - from + Math.PI) % twoPi + twoPi) % twoPi - Math.PI;
}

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

/** The string from its tail to the pulled end: a slack curve with a slow wave running along it. */
export function ropePoints(actor: SceneActorSnapshot, width: number, height: number, sceneMotionMode: SceneMotionMode): Point[] {
  const deformation = sceneMotionMode === "low" ? .25 : 1;
  const end = { x: actor.x * width, y: actor.y * height };
  const start = { x: Math.max(0, end.x - width * .32), y: Math.min(height, end.y + height * (.08 + actor.stateProgress * .08) * deformation) };
  const control = { x: (start.x + end.x) / 2, y: end.y + height * (.12 + actor.stateProgress * .12) * deformation };
  return Array.from({ length: 33 }, (_, index) => {
    const t = index / 32, inverse = 1 - t;
    const wave = Math.sin((t * 1.5 - actor.gait) * Math.PI * 2) * Math.sin(t * Math.PI) * height * .022 * actor.effort * deformation;
    return { x: inverse * inverse * start.x + 2 * inverse * t * control.x + t * t * end.x, y: inverse * inverse * start.y + 2 * inverse * t * control.y + t * t * end.y + wave };
  });
}
/** The knot at the pulled end, the part a cat can follow and touch. */
export const ROPE_COLOR = "#d0504f";
export const ropeKnotRadius = (sceneWidth: number): number => ropeThickness(sceneWidth) * .95;

export interface Rect { x: number; y: number; width: number; height: number }

/** "Enhanced" lifts an animal by a screen blend with this grey; both renderers use the same formula. */
export const ENHANCED_LIFT = 0x3a3a3a;
const lifted = (color: string): string => `#${[1, 3, 5].map((at) => { const value = Number.parseInt(color.slice(at, at + 2), 16), lift = ENHANCED_LIFT & 0xff; return Math.round(value + lift - value * lift / 255).toString(16).padStart(2, "0"); }).join("")}`;
export const ropeColor = (enhanced: boolean): string => enhanced ? lifted(ROPE_COLOR) : ROPE_COLOR;

/** A soft shadow gives an animal its place in the scene. Sizes are shares of the animal's drawn width. */
export interface SoftShadow { x: number; y: number; radiusX: number; radiusY: number; alpha: number }
export function subjectShadow(sceneId: SceneId, actor: SceneActorSnapshot, displayWidth: number, width: number, height: number): SoftShadow | undefined {
  const x = actor.x * width, y = actor.y * height;
  if (sceneId === "balcony-birds") { const near = 1 - Math.min(1, actor.lift / .3); return { x, y: (actor.y + actor.lift) * height + displayWidth * .2, radiusX: displayWidth * (.2 + .1 * near), radiusY: displayWidth * .045, alpha: .2 + .4 * near }; }
  if (sceneId === "beetle-under-the-fern") return { x: x + displayWidth * .04, y: y + displayWidth * .07, radiusX: displayWidth * .36, radiusY: displayWidth * .36, alpha: .5 };
  if (sceneId === "koi-pool") return { x: x + displayWidth * .05, y: y + displayWidth * .2, radiusX: displayWidth * .42, radiusY: displayWidth * .13, alpha: .38 };
  return undefined;
}

/** The trace of a contact, made of what the scene is made of: rings on water, small feathers, crumbs of leaf, wing dust. The string shows it itself. */
export interface ContactTrace { x: number; y: number; radiusX: number; radiusY: number; alpha: number; color: string; line?: number }
const flecks: Partial<Record<SceneId, { color: string; count: number; size: number; reach: number; rise: number; fall: number }>> = {
  "balcony-birds": { color: "#f3ddb0", count: 5, size: .0065, reach: .11, rise: .05, fall: .09 },
  "paper-moth": { color: "#c9b8ff", count: 7, size: .004, reach: .1, rise: .01, fall: .07 },
  "beetle-under-the-fern": { color: "#8fae7c", count: 6, size: .0055, reach: .095, rise: .04, fall: .04 },
};
export function contactTraces(sceneId: SceneId, mark: Point & { progress: number }, width: number, height: number, sceneMotionMode: SceneMotionMode): ContactTrace[] {
  const x = mark.x * width, y = mark.y * height, travel = sceneMotionMode === "low" ? .5 : 1 - (1 - mark.progress) ** 3, spread = .35 + .65 * travel, fade = 1 - mark.progress;
  if (sceneId === "koi-pool") return [0, .28].map((delay) => { const grown = Math.max(0, travel - delay); return { x, y, radiusX: width * (.012 + .085 * grown), radiusY: width * (.006 + .042 * grown), alpha: grown > 0 ? fade * .55 : 0, color: "#cfe6f2", line: Math.max(2, width * .0022) }; });
  const kind = flecks[sceneId];
  if (!kind) return [];
  return Array.from({ length: kind.count }, (_, index) => {
    const angle = (index / kind.count + .07 * (index % 3)) * Math.PI * 2, reach = kind.reach * (.6 + .4 * (index * .37 % 1));
    return { x: x + Math.cos(angle) * reach * spread * width, y: y + (Math.sin(angle) * reach * spread - kind.rise * Math.sin(mark.progress * Math.PI) + kind.fall * mark.progress ** 2) * height, radiusX: width * kind.size, radiusY: width * kind.size * .5, alpha: fade * .8, color: kind.color };
  });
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
