import type { SceneActorSnapshot, SceneMotionMode, SceneScore, SceneSnapshot, VariantSelection } from "../../domain";
import { publicUrl } from "../../paths";
import { maximumPixelRatio } from "./runtimeHelpers";
import { PLATE_ALPHA, STAGE_COLOR, buildForegroundCanvas, contactTraces, interpolateActor, orderedActors, ropeColor, ropeKnotRadius, ropePoints, ropeThickness, sceneRect, spriteMirror, subjectShadow, surfaceRings, type ContactTrace } from "./renderGeometry";
import { createSubjectPainter, liftedCopy, subjectAnchor, type SubjectPainter } from "./subject";

export interface EncounterVisualAssets { backgroundUrl: string; poseSheetUrl?: string; ropeTextureUrl?: string; }

interface CanvasSimulationRendererOptions {
  canvas: HTMLCanvasElement;
  score: SceneScore;
  variant: VariantSelection;
  visuals: EncounterVisualAssets;
}

interface CanvasRendererState {
  options: CanvasSimulationRendererOptions;
  backdrop: HTMLImageElement;
  poses: HTMLImageElement;
  ropeTexture: HTMLImageElement;
  context: CanvasRenderingContext2D | null;
  painters: Map<string, SubjectPainter>;
  /** The brighter copy of the picture sheet, shared by all animals. */
  lifted?: HTMLCanvasElement | undefined;
  ropePattern: CanvasPattern | null;
  backdropCanvas: HTMLCanvasElement | undefined;
  backdropCanvasKey: string | undefined;
  foregroundCanvas: HTMLCanvasElement | undefined;
  size: { width: number; height: number };
  resizeObserver: ResizeObserver | undefined;
  lastFrame: { state: SceneSnapshot; sceneMotionMode: SceneMotionMode } | undefined;
}

const retryDelayMs = 2_000;

interface CanvasSimulationRenderer { render(state: SceneSnapshot, sceneMotionMode: SceneMotionMode): void; destroy(): void; }

export function createCanvasSimulationRenderer(options: CanvasSimulationRendererOptions): CanvasSimulationRenderer {
  const renderer = createRendererState(options);
  return {
    render: (state, sceneMotionMode) => {
      // Before its first frame the canvas has only just joined the page and has no size yet.
      if (!renderer.lastFrame) renderer.size = measureCanvasSize(options.canvas);
      renderFrame(renderer, state, sceneMotionMode);
    },
    destroy: () => { renderer.resizeObserver?.disconnect(); },
  };
}

function createRendererState(options: CanvasSimulationRendererOptions): CanvasRendererState {
  const { backgroundUrl, poseSheetUrl, ropeTextureUrl } = options.visuals;
  const backdrop = loadPicture(backgroundUrl), poses = loadPicture(poseSheetUrl), ropeTexture = loadPicture(ropeTextureUrl);
  const state: CanvasRendererState = {
    options,
    backdrop,
    poses,
    ropeTexture,
    context: options.canvas.getContext("2d"),
    painters: new Map(),
    ropePattern: null,
    backdropCanvas: undefined,
    backdropCanvasKey: undefined,
    foregroundCanvas: undefined,
    size: measureCanvasSize(options.canvas),
    resizeObserver: undefined,
    lastFrame: undefined,
  };
  // Assigning a size clears a canvas, so a paused scene is drawn again at once.
  const drawAgain = (): void => { if (state.lastFrame) renderFrame(state, state.lastFrame.state, state.lastFrame.sceneMotionMode); };
  state.resizeObserver = new ResizeObserver(() => { state.size = measureCanvasSize(options.canvas); drawAgain(); });
  state.resizeObserver.observe(options.canvas);
  // A paused scene also gets the pictures that arrive after its last frame.
  for (const picture of [backdrop, poses, ropeTexture]) picture.onload = drawAgain;
  return state;
}

/** Loads a scene picture and tries once more if the first download fails. */
function loadPicture(url: string | undefined): HTMLImageElement {
  const image = new Image();
  if (!url) return image;
  const source = publicUrl(url);
  image.onerror = () => { image.onerror = null; setTimeout(() => { image.src = source; }, retryDelayMs); };
  image.src = source;
  return image;
}

function measureCanvasSize(canvas: HTMLCanvasElement): { width: number; height: number } {
  const ratio = Math.min(window.devicePixelRatio || 1, maximumPixelRatio);
  return { width: Math.max(1, Math.round(canvas.clientWidth * ratio)), height: Math.max(1, Math.round(canvas.clientHeight * ratio)) };
}

function renderFrame(renderer: CanvasRendererState, state: SceneSnapshot, sceneMotionMode: SceneMotionMode): void {
  const { canvas } = renderer.options;
  const { context } = renderer;
  renderer.lastFrame = { state, sceneMotionMode };
  if (!canvas.isConnected || !context) return;
  const stage = applyCanvasSize(renderer), { x, y, width, height } = sceneRect(stage.width, stage.height);
  beginFrame(context, stage.width, stage.height);
  context.save();
  context.beginPath();
  context.rect(x, y, width, height);
  context.clip();
  context.translate(x, y);
  drawBackdrop(renderer, context, width, height);
  const actors = orderedActors(state).map((actor) => interpolateActor(actor, state.interpolationAlpha));
  for (const actor of actors) drawShadow(renderer, context, actor, width, height);
  for (const actor of actors) drawActor(renderer, context, actor, width, height);
  for (const actor of actors) drawTraces(context, surfaceRings(actor, width, height, sceneMotionMode));
  drawRope(renderer, context, state, width, height);
  if (renderer.foregroundCanvas) context.drawImage(renderer.foregroundCanvas, 0, 0);
  drawContact(context, state, width, height, sceneMotionMode);
  context.restore();
}

function applyCanvasSize(renderer: CanvasRendererState): { width: number; height: number } {
  const { canvas } = renderer.options;
  const { width, height } = renderer.size;
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  }
  return { width, height };
}

function beginFrame(context: CanvasRenderingContext2D, width: number, height: number): void {
  context.setTransform(1, 0, 0, 1, 0, 0);
  context.fillStyle = STAGE_COLOR;
  context.fillRect(0, 0, width, height);
}

function drawBackdrop(renderer: CanvasRendererState, context: CanvasRenderingContext2D, width: number, height: number): void {
  const { backdrop } = renderer;
  if (!backdrop.complete || !backdrop.naturalWidth) return;
  const key = `${width}x${height}:${renderer.options.variant.figureGround}`;
  if (renderer.backdropCanvasKey !== key || !renderer.backdropCanvas) rebuildBackdropCanvas(renderer, width, height, key);
  if (renderer.backdropCanvas) context.drawImage(renderer.backdropCanvas, 0, 0);
}

function rebuildBackdropCanvas(renderer: CanvasRendererState, width: number, height: number, key: string): void {
  const { backdrop, options } = renderer;
  const offscreen = renderer.backdropCanvas ?? document.createElement("canvas");
  offscreen.width = width;
  offscreen.height = height;
  const offscreenContext = offscreen.getContext("2d");
  if (!offscreenContext) return;
  offscreenContext.globalAlpha = PLATE_ALPHA;
  offscreenContext.drawImage(backdrop, 0, 0, width, height);
  offscreenContext.globalAlpha = 1;
  renderer.backdropCanvas = offscreen;
  renderer.foregroundCanvas = options.score.occlusionZones.length ? buildForegroundCanvas(backdrop, options.score.occlusionZones, width, height, PLATE_ALPHA) : undefined;
  renderer.backdropCanvasKey = key;
}

function drawShadow(renderer: CanvasRendererState, context: CanvasRenderingContext2D, actor: SceneActorSnapshot, width: number, height: number): void {
  const { score } = renderer.options, shadow = actor.visible ? subjectShadow(score.id, actor, score.displayWidth * width * actor.scale, width, height) : undefined;
  if (!shadow) return;
  context.save();
  context.translate(shadow.x, shadow.y);
  context.scale(shadow.radiusX, shadow.radiusY);
  const soft = context.createRadialGradient(0, 0, .25, 0, 0, 1);
  soft.addColorStop(0, `rgba(2, 4, 12, ${shadow.alpha})`);
  soft.addColorStop(1, "rgba(2, 4, 12, 0)");
  context.fillStyle = soft;
  context.fillRect(-1, -1, 2, 2);
  context.restore();
}

function drawActor(renderer: CanvasRendererState, context: CanvasRenderingContext2D, actor: SceneActorSnapshot, width: number, height: number): void {
  const { options, poses } = renderer, { id } = options.score;
  if (!actor.visible || !poses.complete || !poses.naturalWidth || id === "red-string") return;
  let painter = renderer.painters.get(actor.id);
  if (!painter) {
    painter = createSubjectPainter(options.variant.figureGround === "enhanced" ? renderer.lifted ??= liftedCopy(poses) : poses, id);
    renderer.painters.set(actor.id, painter);
  }
  painter.paint(actor);
  const { canvas } = painter, anchor = subjectAnchor(id), displayWidth = options.score.displayWidth * width * actor.scale, displayHeight = displayWidth * canvas.height / canvas.width;
  context.save();
  context.globalAlpha = actor.alpha;
  context.translate(actor.x * width, actor.y * height);
  context.rotate(actor.angle);
  context.scale(actor.scaleX * spriteMirror(id, actor.facing), actor.scaleY);
  context.drawImage(canvas, -displayWidth * anchor.x, -displayHeight * anchor.y, displayWidth, displayHeight);
  context.restore();
}

function drawRope(renderer: CanvasRendererState, context: CanvasRenderingContext2D, state: SceneSnapshot, width: number, height: number): void {
  const actor = renderer.options.score.id === "red-string" ? state.actors.at(0) : undefined;
  if (!actor?.visible) return;
  const points = ropePoints(interpolateActor(actor, state.interpolationAlpha), width, height), thickness = ropeThickness(width), enhanced = renderer.options.variant.figureGround === "enhanced";
  if (!renderer.ropePattern && renderer.ropeTexture.complete && renderer.ropeTexture.naturalWidth) renderer.ropePattern = context.createPattern(enhanced ? liftedCopy(renderer.ropeTexture) : renderer.ropeTexture, "repeat");
  const trace = (offset: number): void => { context.beginPath(); points.forEach((point, index) => { if (index === 0) context.moveTo(point.x + offset, point.y + offset); else context.lineTo(point.x + offset, point.y + offset); }); context.stroke(); };
  context.save();
  context.globalAlpha = actor.alpha;
  context.lineCap = "round";
  context.lineJoin = "round";
  context.lineWidth = thickness;
  context.strokeStyle = "rgba(2, 4, 12, .4)";
  trace(thickness * .5);
  context.strokeStyle = renderer.ropePattern ?? ropeColor(enhanced);
  trace(0);
  const end = points.at(-1)!;
  context.fillStyle = ropeColor(enhanced);
  context.beginPath();
  context.arc(end.x, end.y, ropeKnotRadius(width), 0, Math.PI * 2);
  context.fill();
  context.restore();
}

function drawContact(context: CanvasRenderingContext2D, state: SceneSnapshot, width: number, height: number, sceneMotionMode: SceneMotionMode): void {
  if (state.contactMark) drawTraces(context, contactTraces(state.sceneId, state.contactMark, width, height, sceneMotionMode));
}

function drawTraces(context: CanvasRenderingContext2D, traces: readonly ContactTrace[]): void {
  for (const { x, y, radiusX, radiusY, alpha, color, line } of traces) {
    context.save();
    context.globalAlpha = alpha;
    context.beginPath();
    context.ellipse(x, y, radiusX, radiusY, 0, 0, Math.PI * 2);
    if (line) { context.lineWidth = line; context.strokeStyle = color; context.stroke(); }
    else { context.fillStyle = color; context.fill(); }
    context.restore();
  }
}
