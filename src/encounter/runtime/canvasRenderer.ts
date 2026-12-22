import type { SceneActorSnapshot, SceneMotionMode, SceneScore, SceneSnapshot, VariantSelection } from "../../domain";
import { publicUrl } from "../../paths";
import { maximumPixelRatio } from "./runtimeHelpers";
import { ENHANCED_LIFT, PLATE_ALPHA, STAGE_COLOR, birdWingColors, birdWingPolygon, buildForegroundCanvas, interpolateActor, mothWingHalves, orderedActors, poseAnchor, poseCrop, ropeCurve, ropeThickness, sceneRect, spriteMirror } from "./renderGeometry";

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
  liftedPoses: HTMLCanvasElement | undefined;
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
    liftedPoses: undefined,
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

/** A copy of a picture sheet with the "enhanced" lift, prepared once instead of filtering every frame. */
function liftedCopy(source: HTMLImageElement): HTMLCanvasElement {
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
  for (const actor of orderedActors(state)) drawActor(renderer, context, interpolateActor(actor, state.interpolationAlpha), width, height);
  drawRope(renderer, context, state, width, height, sceneMotionMode);
  if (renderer.foregroundCanvas) context.drawImage(renderer.foregroundCanvas, 0, 0);
  drawSignature(context, state, width, height);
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

function drawActor(renderer: CanvasRendererState, context: CanvasRenderingContext2D, actor: SceneActorSnapshot, width: number, height: number): void {
  const { options, poses } = renderer;
  if (!actor.visible || !poses.complete || !poses.naturalWidth || options.score.id === "red-string") return;
  if (options.variant.figureGround === "enhanced") renderer.liftedPoses ??= liftedCopy(poses);
  const sheet = renderer.liftedPoses ?? poses;
  const crop = poseCrop(poses.naturalWidth, poses.naturalHeight, actor.poseFrame);
  const displayWidth = options.score.displayWidth * width * actor.scale;
  const displayHeight = displayWidth * crop.height / crop.width;
  const anchor = poseAnchor(options.score.id, actor.poseFrame);
  context.save();
  context.globalAlpha = actor.alpha;
  context.translate(actor.x * width, actor.y * height);
  context.rotate(actor.angle);
  context.scale(actor.scaleX * spriteMirror(options.score.id, actor.facing), actor.scaleY);
  if (options.score.id === "paper-moth" && actor.wing !== 0) {
    for (const half of mothWingHalves(crop, actor.wing, anchor.x)) {
      const halfWidth = half.widthFraction * displayWidth * half.scale;
      context.drawImage(sheet, half.src.x, half.src.y, half.src.width, half.src.height, half.edge * displayWidth - (half.side < 0 ? halfWidth : 0), -displayHeight * anchor.y, halfWidth, displayHeight);
    }
  } else context.drawImage(sheet, crop.x, crop.y, crop.width, crop.height, -displayWidth * anchor.x, -displayHeight * anchor.y, displayWidth, displayHeight);
  context.restore();
  if (options.score.id === "balcony-birds" && actor.wing !== 0) drawBirdWing(context, actor, displayWidth, width, height, options.variant.figureGround === "enhanced");
}

function drawBirdWing(context: CanvasRenderingContext2D, actor: SceneActorSnapshot, displayWidth: number, width: number, height: number, enhanced: boolean): void {
  const colors = birdWingColors(enhanced);
  const polygon = birdWingPolygon(actor, displayWidth, width, height);
  context.save();
  context.globalAlpha = actor.alpha;
  for (const [points, color] of [[polygon.fill, colors.fill], [polygon.edge, colors.edge]] as const) {
    context.fillStyle = color;
    context.beginPath();
    points.forEach((point, index) => { if (index === 0) context.moveTo(point.x, point.y); else context.lineTo(point.x, point.y); });
    context.closePath();
    context.fill();
  }
  context.restore();
}

function drawRope(renderer: CanvasRendererState, context: CanvasRenderingContext2D, state: SceneSnapshot, width: number, height: number, sceneMotionMode: SceneMotionMode): void {
  const actor = renderer.options.score.id === "red-string" ? state.actors.at(0) : undefined;
  if (!actor?.visible) return;
  const curve = ropeCurve(interpolateActor(actor, state.interpolationAlpha), width, height, sceneMotionMode);
  if (!renderer.ropePattern && renderer.ropeTexture.complete && renderer.ropeTexture.naturalWidth) renderer.ropePattern = context.createPattern(renderer.options.variant.figureGround === "enhanced" ? liftedCopy(renderer.ropeTexture) : renderer.ropeTexture, "repeat");
  context.save();
  context.globalAlpha = actor.alpha;
  context.lineCap = "round";
  context.strokeStyle = renderer.ropePattern ?? "#d0504f";
  context.lineWidth = ropeThickness(width);
  context.beginPath();
  context.moveTo(curve.start.x, curve.start.y);
  context.quadraticCurveTo(curve.control.x, curve.control.y, curve.end.x, curve.end.y);
  context.stroke();
  context.restore();
}

function drawSignature(context: CanvasRenderingContext2D, state: SceneSnapshot, width: number, height: number): void {
  const signature = state.signatureEffect;
  if (!signature || signature.kind === "slack-curve") return;
  const x = signature.x * width;
  const y = signature.y * height;
  context.save();
  context.globalAlpha = signature.alpha;
  if (signature.kind === "reflected-ring") drawReflectedRing(context, x, y, width, height);
  if (signature.kind === "perch-lights") drawPerchLights(context, x, y, width, height);
  if (signature.kind === "folded-shadow") drawFoldedShadow(context, x, y, width, height);
  if (signature.kind === "fern-shadow") drawFernShadow(context, x, y, width, height);
  context.restore();
}

function drawReflectedRing(context: CanvasRenderingContext2D, x: number, y: number, width: number, height: number): void {
  context.strokeStyle = "#e6d5a3";
  context.lineWidth = Math.max(2, width * 0.002);
  context.beginPath();
  context.ellipse(x, y, width * 0.075, height * 0.035, 0, 0, Math.PI * 2);
  context.stroke();
}

function drawPerchLights(context: CanvasRenderingContext2D, x: number, y: number, width: number, height: number): void {
  context.fillStyle = "#f2c98f";
  for (const offset of [-0.08, 0, 0.08]) {
    context.beginPath();
    context.arc(x + width * offset, y + height * 0.1, Math.max(2, width * 0.003), 0, Math.PI * 2);
    context.fill();
  }
}

function drawFoldedShadow(context: CanvasRenderingContext2D, x: number, y: number, width: number, height: number): void {
  context.fillStyle = "#17141a";
  context.beginPath();
  context.moveTo(x - width * 0.08, y + height * 0.08);
  context.lineTo(x + width * 0.07, y + height * 0.04);
  context.lineTo(x + width * 0.02, y + height * 0.13);
  context.closePath();
  context.fill();
}

function drawFernShadow(context: CanvasRenderingContext2D, x: number, y: number, width: number, height: number): void {
  context.fillStyle = "#102016";
  context.beginPath();
  context.ellipse(x, y + height * 0.04, width * 0.1, height * 0.04, 0, 0, Math.PI * 2);
  context.fill();
}
