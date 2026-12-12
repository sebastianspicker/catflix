import type Phaser from "phaser";
import type { SceneActorSnapshot, SceneMotionMode, SceneScore, SceneSnapshot, VariantSelection } from "../../domain";
import { publicUrl } from "../../paths";
import { birdWingColors, birdWingPolygon, buildForegroundCanvas, coverRect, drawOccluder, interpolateActor, mothWingHalves, orderedActors, poseAnchor, poseCrop, poseHalfTextureFrame, poseTextureFrame, quadraticPoints, ropeCurve, spriteUsesHorizontalFlip } from "./renderGeometry";
import type { EncounterVisualAssets } from "./canvasRenderer";

export interface PhaserSimulationRendererOptions {
  score: SceneScore;
  variant: VariantSelection;
  visuals: EncounterVisualAssets;
  acceptsTouch: boolean;
  onTouch(x: number, y: number): void;
  sceneMotionMode(): SceneMotionMode;
  initialState(): SceneSnapshot;
  onReady(): void;
}

interface PhaserSimulationRenderer {
  preload: Phaser.Types.Scenes.ScenePreloadCallback;
  create: Phaser.Types.Scenes.SceneCreateCallback;
  render(state: SceneSnapshot): void;
  destroy(): void;
}

interface PhaserRendererState {
  options: PhaserSimulationRendererOptions;
  activeScene?: Phaser.Scene | undefined;
  background?: Phaser.GameObjects.Image | undefined;
  foreground?: Phaser.GameObjects.Graphics | undefined;
  coverImage?: Phaser.GameObjects.Image | undefined;
  coverSize?: { width: number; height: number } | undefined;
  birdWing?: Phaser.GameObjects.Graphics | undefined;
  mothHalves: Map<string, readonly [Phaser.GameObjects.Image, Phaser.GameObjects.Image]>;
  redStringRope?: Phaser.GameObjects.Rope | undefined;
  actorImages: Map<string, Phaser.GameObjects.Image>;
  poseSheetSize?: { width: number; height: number } | undefined;
}

export function createPhaserSimulationRenderer(options: PhaserSimulationRendererOptions): PhaserSimulationRenderer {
  const renderer: PhaserRendererState = { options, actorImages: new Map(), mothHalves: new Map() };
  return {
    preload: function (): void { preloadAssets(renderer, this); },
    create: function (): void { initializeScene(renderer, this); },
    render: (state) => { renderFrame(renderer, state); },
    destroy: () => { destroyRenderer(renderer); },
  };
}

const plateAlpha = .78; // identical for both variants: "enhanced" lifts the subject, not the scene
const stageColor = "#040711"; // CSS .simulation-stage colour showing through the transparent canvas
const coverTextureKey = "catflix-cover";
const tintScreen = 4; // Phaser.TintModes.SCREEN (Phaser is only type-imported here)
const enhancedTint = 0x3a3a3a;

function preloadAssets(renderer: PhaserRendererState, scene: Phaser.Scene): void {
  const { options } = renderer;
  scene.load.image("catflix-background", publicUrl(options.visuals.backgroundUrl));
  scene.load.image("catflix-poses", publicUrl(options.visuals.poseSheetUrl));
  if (options.score.id === "red-string" && options.visuals.ropeTextureUrl) {
    scene.load.image("catflix-rope", publicUrl(options.visuals.ropeTextureUrl));
  }
}

function initializeScene(renderer: PhaserRendererState, scene: Phaser.Scene): void {
  renderer.activeScene = scene;
  renderer.background = scene.add.image(0, 0, "catflix-background").setOrigin(0.5);
  renderer.poseSheetSize = registerPoseFrames(scene);
  renderer.foreground = scene.add.graphics().setDepth(10);
  if (renderer.options.score.id === "balcony-birds") renderer.birdWing = scene.add.graphics();
  if (renderer.options.acceptsTouch) {
    scene.input.on("pointerdown", (pointer: Phaser.Input.Pointer) => {
      renderer.options.onTouch(
        pointer.x / Math.max(scene.scale.width, 1),
        pointer.y / Math.max(scene.scale.height, 1),
      );
    });
  }
  renderFrame(renderer, renderer.options.initialState());
  renderer.options.onReady();
}

function registerPoseFrames(scene: Phaser.Scene): { width: number; height: number } {
  const poseTexture = scene.textures.get("catflix-poses");
  const poseSheet = poseTexture.getSourceImage() as { width: number; height: number };
  for (let poseFrame = 0; poseFrame < 8; poseFrame += 1) {
    const crop = poseCrop(poseSheet.width, poseSheet.height, poseFrame);
    const frameName = poseTextureFrame(poseFrame);
    if (!poseTexture.has(frameName)) poseTexture.add(frameName, 0, crop.x, crop.y, crop.width, crop.height);
    for (const half of mothWingHalves(crop, 0, 0)) {
      const halfName = poseHalfTextureFrame(poseFrame, half.side);
      if (!poseTexture.has(halfName)) poseTexture.add(halfName, 0, half.src.x, half.src.y, half.src.width, half.src.height);
    }
  }
  return { width: poseSheet.width, height: poseSheet.height };
}

function renderFrame(renderer: PhaserRendererState, state: SceneSnapshot): void {
  const { activeScene, background, options } = renderer;
  if (!activeScene || !background) return;
  const width = activeScene.scale.width;
  const height = activeScene.scale.height;
  const cover = coverRect(background.width, background.height, width, height);
  background
    .setPosition(width / 2, height / 2)
    .setDisplaySize(cover.width, cover.height)
    .setAlpha(plateAlpha);
  syncCover(renderer, width, height);
  renderer.birdWing?.clear();
  for (const actor of orderedActors(state)) renderActor(renderer, interpolateActor(actor, state.interpolationAlpha), width, height);
  drawForeground(renderer, width, height, state);
}

/** Rebuilds the plate-copy cover (above actors, below overlays) whenever the stage size changes. */
function syncCover(renderer: PhaserRendererState, width: number, height: number): void {
  const { activeScene, background, coverSize, options } = renderer;
  if (!activeScene || !background || options.score.occlusionZones.length === 0) return;
  if (coverSize?.width === width && coverSize.height === height) return;
  const plate = activeScene.textures.get("catflix-background").getSourceImage() as HTMLImageElement;
  if (activeScene.textures.exists(coverTextureKey)) activeScene.textures.remove(coverTextureKey);
  activeScene.textures.addCanvas(coverTextureKey, buildForegroundCanvas(plate, options.score.occlusionZones, width, height, plateAlpha, stageColor));
  if (renderer.coverImage) renderer.coverImage.setTexture(coverTextureKey);
  else renderer.coverImage = activeScene.add.image(0, 0, coverTextureKey).setOrigin(0).setDepth(9);
  renderer.coverSize = { width, height };
}

function renderActor(renderer: PhaserRendererState, actor: SceneActorSnapshot, width: number, height: number): void {
  const { activeScene, options, poseSheetSize } = renderer;
  if (!activeScene) return;
  if (options.score.id === "red-string") {
    renderRope(renderer, actor, width, height);
    return;
  }
  const image = actorImage(renderer, actor);
  const poseSheet = poseSheetSize ?? activeScene.textures.get("catflix-poses").getSourceImage();
  const crop = poseCrop(poseSheet.width, poseSheet.height, actor.poseFrame);
  const anchor = poseAnchor(options.score.id, actor.poseFrame);
  const displayWidth = options.score.displayWidth * width * actor.scale;
  const halves = options.score.id === "paper-moth" && actor.wing !== 0 ? mothImages(renderer, actor) : undefined;
  const enhanced = options.variant.figureGround === "enhanced";
  if (halves) {
    const scaleX = displayWidth / crop.width * Math.abs(actor.scaleX);
    const cos = Math.cos(actor.angle);
    const sin = Math.sin(actor.angle);
    const pieces = mothWingHalves(crop, actor.wing, anchor.x);
    pieces.forEach((half, index) => {
      const halfImage = halves[index];
      if (!halfImage) return;
      // The inner edge sits on the body axis; rotate its offset with the actor like the canvas transform does.
      const offset = half.edge * displayWidth * Math.abs(actor.scaleX);
      halfImage.setFrame(poseHalfTextureFrame(actor.poseFrame, half.side))
        .setOrigin(half.side < 0 ? 1 : 0, anchor.y)
        .setPosition(actor.x * width + offset * cos, actor.y * height + offset * sin)
        .setScale(scaleX * half.scale, displayWidth / crop.width * actor.scaleY)
        .setRotation(actor.angle)
        .setVisible(actor.visible)
        .setAlpha(actor.alpha)
        .setDepth(actor.depth);
      applyLift(halfImage, enhanced);
    });
  } else renderer.mothHalves.get(actor.id)?.forEach((halfImage) => halfImage.setVisible(false));
  image.setFrame(poseTextureFrame(actor.poseFrame))
    .setOrigin(anchor.x, anchor.y)
    .setPosition(actor.x * width, actor.y * height)
    .setScale(displayWidth / crop.width * Math.abs(actor.scaleX), displayWidth / crop.width * actor.scaleY)
    .setRotation(actor.angle)
    .setFlipX(spriteUsesHorizontalFlip(options.score.id) && actor.facing < 0)
    .setVisible(actor.visible && !halves)
    .setAlpha(actor.alpha)
    .setDepth(actor.depth);
  applyLift(image, enhanced);
  if (options.score.id === "balcony-birds") drawBirdWing(renderer, actor, displayWidth, width, height, enhanced);
}

const applyLift = (image: Phaser.GameObjects.Image, enhanced: boolean): void => {
  if (enhanced) image.setTint(enhancedTint).setTintMode(tintScreen);
  else image.clearTint();
};

function mothImages(renderer: PhaserRendererState, actor: SceneActorSnapshot): readonly [Phaser.GameObjects.Image, Phaser.GameObjects.Image] {
  const existing = renderer.mothHalves.get(actor.id);
  if (existing) return existing;
  const scene = renderer.activeScene;
  if (!scene) throw new Error("Cannot create an actor image before the Phaser scene is ready.");
  const pair = [scene.add.image(0, 0, "catflix-poses", poseHalfTextureFrame(actor.poseFrame, -1)), scene.add.image(0, 0, "catflix-poses", poseHalfTextureFrame(actor.poseFrame, 1))] as const;
  renderer.mothHalves.set(actor.id, pair);
  return pair;
}

function drawBirdWing(renderer: PhaserRendererState, actor: SceneActorSnapshot, displayWidth: number, width: number, height: number, enhanced: boolean): void {
  const { birdWing } = renderer;
  if (!birdWing || !actor.visible || actor.wing === 0) return;
  const colors = birdWingColors(enhanced);
  const polygon = birdWingPolygon(actor, displayWidth, width, height);
  birdWing.setDepth(actor.depth + .01).setAlpha(actor.alpha);
  birdWing.fillStyle(Number.parseInt(colors.fill.slice(1), 16)).fillPoints(polygon.fill as Phaser.Math.Vector2[], true);
  birdWing.fillStyle(Number.parseInt(colors.edge.slice(1), 16)).fillPoints(polygon.edge as Phaser.Math.Vector2[], true);
}

function actorImage(renderer: PhaserRendererState, actor: SceneActorSnapshot): Phaser.GameObjects.Image {
  const existing = renderer.actorImages.get(actor.id);
  if (existing) return existing;
  const image = renderer.activeScene?.add.image(0, 0, "catflix-poses", poseTextureFrame(actor.poseFrame));
  if (!image) throw new Error("Cannot create an actor image before the Phaser scene is ready.");
  renderer.actorImages.set(actor.id, image);
  return image;
}

function renderRope(renderer: PhaserRendererState, actor: SceneActorSnapshot, width: number, height: number): void {
  const { activeScene, options } = renderer;
  if (!activeScene) return;
  const curve = ropeCurve(actor, width, height, options.sceneMotionMode());
  // The y scale thins the rope but also scales its point positions, so undo it on the points.
  const thickness = Math.max(0.16, width / 1_900);
  const points = quadraticPoints(curve.start, curve.control, curve.end).map((point) => ({ x: point.x, y: point.y / thickness }));
  if (!renderer.redStringRope) renderer.redStringRope = activeScene.add.rope(0, 0, "catflix-rope", undefined, points, true);
  else renderer.redStringRope.setPoints(points);
  renderer.redStringRope
    .setVisible(actor.visible)
    .setAlpha(actor.alpha)
    .setDepth(actor.depth)
    .setScale(1, thickness);
  // Rope has per-vertex colours instead of Tint; natural keeps the default white.
  if (options.variant.figureGround === "enhanced") renderer.redStringRope.setColors(enhancedTint).setTintMode(tintScreen);
}

function drawForeground(renderer: PhaserRendererState, width: number, height: number, state: SceneSnapshot): void {
  const { foreground } = renderer;
  if (!foreground) return;
  foreground.clear().setDepth(10);
  drawSignature(foreground, width, height, state);
  drawOccluder(renderer.options.score.id, {
    fillStyle: (color, alpha) => foreground.fillStyle(color, alpha),
    rect: (x, y, rectWidth, rectHeight) => foreground.fillRect(x, y, rectWidth, rectHeight),
    ellipse: (x, y, radiusX, radiusY) => foreground.fillEllipse(x, y, radiusX, radiusY),
  }, width, height);
}

function drawSignature(foreground: Phaser.GameObjects.Graphics, width: number, height: number, state: SceneSnapshot): void {
  const signature = state.signatureEffect;
  if (!signature) return;
  const x = signature.x * width;
  const y = signature.y * height;
  if (signature.kind === "reflected-ring") {
    foreground.lineStyle(Math.max(2, width * 0.002), 0xe6d5a3, signature.alpha).strokeEllipse(x, y, width * 0.15, height * 0.07);
  } else if (signature.kind === "perch-lights") {
    foreground.fillStyle(0xf2c98f, signature.alpha);
    for (const offset of [-0.08, 0, 0.08]) foreground.fillCircle(x + width * offset, y + height * 0.1, Math.max(2, width * 0.003));
  } else if (signature.kind === "folded-shadow") {
    foreground.fillStyle(0x17141a, signature.alpha).fillTriangle(x - width * 0.08, y + height * 0.08, x + width * 0.07, y + height * 0.04, x + width * 0.02, y + height * 0.13);
  } else if (signature.kind === "fern-shadow") {
    foreground.fillStyle(0x102016, signature.alpha).fillEllipse(x, y + height * 0.04, width * 0.2, height * 0.08);
  }
}

function destroyRenderer(renderer: PhaserRendererState): void {
  renderer.activeScene = undefined;
  renderer.background = undefined;
  renderer.foreground = undefined;
  renderer.coverImage = undefined;
  renderer.coverSize = undefined;
  renderer.birdWing = undefined;
  renderer.mothHalves.clear();
  renderer.redStringRope = undefined;
  renderer.actorImages.clear();
  renderer.poseSheetSize = undefined;
}
