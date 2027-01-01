import type Phaser from "phaser";
import type { SceneActorSnapshot, SceneMotionMode, SceneScore, SceneSnapshot, VariantSelection } from "../../domain";
import { publicUrl } from "../../paths";
import { ENHANCED_LIFT, PLATE_ALPHA, buildForegroundCanvas, contactTraces, interpolateActor, orderedActors, ropeColor, ropeKnotRadius, ropePoints, ropeThickness, scenePoint, sceneRect, spriteMirror, subjectShadow, surfaceRings, type ContactTrace } from "./renderGeometry";
import { koiBendAcross, liftedCopy, sheetCell, subjectAnchor, subjectParts, type AnimalScene, type Pose } from "./subject";
import type { EncounterVisualAssets } from "./canvasRenderer";
import type { PointerInput } from "./contract";

export interface PhaserSimulationRendererOptions {
  score: SceneScore;
  variant: VariantSelection;
  visuals: EncounterVisualAssets;
  acceptsTouch: boolean;
  pointers: PointerInput;
  sceneMotionMode(): SceneMotionMode;
  initialState(): SceneSnapshot;
  onReady(): void;
  onFailure(reason: Error): void;
}

interface PhaserSimulationRenderer {
  preload: Phaser.Types.Scenes.ScenePreloadCallback;
  create: Phaser.Types.Scenes.SceneCreateCallback;
  render(state: SceneSnapshot): void;
  destroy(): void;
}

/** One animal: its parts in a container measured in cell pixels, and one soft shadow below all animals. */
interface Subject { body: Phaser.GameObjects.Container; shadow: Phaser.GameObjects.Image; cellWidth: number; pose(pose: Pose): void; }

interface PhaserRendererState {
  options: PhaserSimulationRendererOptions;
  activeScene?: Phaser.Scene | undefined;
  background?: Phaser.GameObjects.Image | undefined;
  foreground?: Phaser.GameObjects.Graphics | undefined;
  /** Rings on the water lie above the fish and below the cover. */
  water?: Phaser.GameObjects.Graphics | undefined;
  coverImage?: Phaser.GameObjects.Image | undefined;
  coverSize?: { width: number; height: number } | undefined;
  redStringRope?: { rope: Phaser.GameObjects.Rope; thickness: number } | undefined;
  ropeShadow?: Phaser.GameObjects.Graphics | undefined;
  ropeKnot?: Phaser.GameObjects.Graphics | undefined;
  subjects: Map<string, Subject>;
}

export function createPhaserSimulationRenderer(options: PhaserSimulationRendererOptions): PhaserSimulationRenderer {
  const renderer: PhaserRendererState = { options, subjects: new Map() };
  return {
    preload: function (): void { preloadAssets(renderer, this); },
    create: function (): void {
      try { initializeScene(renderer, this); }
      catch (reason) { options.onFailure(reason instanceof Error ? reason : new Error("The Phaser scene could not be built.", { cause: reason })); }
    },
    render: (state) => { renderFrame(renderer, state); },
    destroy: () => { destroyRenderer(renderer); },
  };
}

const coverTextureKey = "catflix-cover";
const tintScreen = 4; // Phaser.TintModes.SCREEN (Phaser is only type-imported here)
const ropeTextureKey = "catflix-rope-sized";

function preloadAssets(renderer: PhaserRendererState, scene: Phaser.Scene): void {
  const { options } = renderer;
  scene.load.image("catflix-background", publicUrl(options.visuals.backgroundUrl));
  if (options.visuals.poseSheetUrl) scene.load.image("catflix-poses", publicUrl(options.visuals.poseSheetUrl));
  if (options.visuals.ropeTextureUrl) scene.load.image("catflix-rope", publicUrl(options.visuals.ropeTextureUrl));
}

function initializeScene(renderer: PhaserRendererState, scene: Phaser.Scene): void {
  // Phaser draws a bright green placeholder for a picture that did not load.
  const missing = ["catflix-background", renderer.options.score.id === "red-string" ? "catflix-rope" : "catflix-poses"].filter((key) => !scene.textures.exists(key));
  if (missing.length > 0) throw new Error(`Scene pictures did not load: ${missing.join(", ")}`);
  renderer.activeScene = scene;
  renderer.background = scene.add.image(0, 0, "catflix-background").setOrigin(0.5);
  renderer.foreground = scene.add.graphics().setDepth(10);
  renderer.water = scene.add.graphics().setDepth(8);
  if (renderer.options.acceptsTouch) {
    const { pointers } = renderer.options, pointOf = (pointer: Phaser.Input.Pointer) => scenePoint(scene.scale.width, scene.scale.height, pointer.x, pointer.y);
    scene.input.on("pointerdown", (pointer: Phaser.Input.Pointer) => { const { x, y } = pointOf(pointer); pointers.down(x, y, pointer.id); });
    scene.input.on("pointermove", (pointer: Phaser.Input.Pointer) => { const { x, y } = pointOf(pointer); pointers.move(x, y, pointer.id); });
    // A cancelled touch arrives as "pointerup" too; a mouse that leaves the canvas only as "gameout".
    for (const type of ["pointerup", "pointerupoutside"]) scene.input.on(type, (pointer: Phaser.Input.Pointer) => { pointers.release(pointer.id); });
    scene.input.on("gameout", () => { if (scene.input.mousePointer) pointers.release(scene.input.mousePointer.id); });
  }
  renderFrame(renderer, renderer.options.initialState());
  renderer.options.onReady();
}

function renderFrame(renderer: PhaserRendererState, state: SceneSnapshot): void {
  const { activeScene, background } = renderer;
  if (!activeScene || !background) return;
  const stageWidth = activeScene.scale.width, stageHeight = activeScene.scale.height;
  const { x, y, width, height } = sceneRect(stageWidth, stageHeight);
  // World coordinates start at the scene's corner; the camera shows and clips to the part on the stage.
  const left = Math.max(0, x), top = Math.max(0, y);
  activeScene.cameras.main.setViewport(left, top, Math.min(stageWidth, width), Math.min(stageHeight, height)).setScroll(left - x, top - y);
  background
    .setPosition(width / 2, height / 2)
    .setDisplaySize(width, height)
    .setAlpha(PLATE_ALPHA);
  syncCover(renderer, width, height);
  renderer.water?.clear();
  for (const actor of orderedActors(state)) {
    renderActor(renderer, interpolateActor(actor, state.interpolationAlpha), width, height);
    if (renderer.water) drawTraces(renderer.water, surfaceRings(actor, width, height, renderer.options.sceneMotionMode()));
  }
  drawForeground(renderer, width, height, state);
}

/** Rebuilds the plate-copy cover (above actors, below overlays) whenever the stage size changes. */
function syncCover(renderer: PhaserRendererState, width: number, height: number): void {
  const { activeScene, background, coverSize, options } = renderer;
  if (!activeScene || !background || options.score.occlusionZones.length === 0) return;
  if (coverSize?.width === width && coverSize.height === height) return;
  const plate = activeScene.textures.get("catflix-background").getSourceImage() as HTMLImageElement;
  if (activeScene.textures.exists(coverTextureKey)) activeScene.textures.remove(coverTextureKey);
  activeScene.textures.addCanvas(coverTextureKey, buildForegroundCanvas(plate, options.score.occlusionZones, width, height, PLATE_ALPHA));
  if (renderer.coverImage) renderer.coverImage.setTexture(coverTextureKey);
  else renderer.coverImage = activeScene.add.image(0, 0, coverTextureKey).setOrigin(0).setDepth(9);
  renderer.coverSize = { width, height };
}

function renderActor(renderer: PhaserRendererState, actor: SceneActorSnapshot, width: number, height: number): void {
  const { score } = renderer.options;
  if (score.id === "red-string") { renderRope(renderer, actor, width, height); return; }
  const subject = subjectFor(renderer, actor.id);
  if (!subject) return;
  subject.pose(actor);
  const displayWidth = score.displayWidth * width * actor.scale, size = displayWidth / subject.cellWidth;
  subject.body
    .setPosition(actor.x * width, actor.y * height)
    .setScale(size * actor.scaleX * spriteMirror(score.id, actor.facing), size * actor.scaleY)
    .setRotation(actor.angle)
    .setVisible(actor.visible)
    .setAlpha(actor.alpha)
    .setDepth(actor.depth);
  const shadow = subjectShadow(score.id, actor, displayWidth, width, height);
  subject.shadow.setVisible(actor.visible && shadow !== undefined);
  if (shadow) subject.shadow.setPosition(shadow.x, shadow.y).setDisplaySize(shadow.radiusX * 2, shadow.radiusY * 2).setAlpha(shadow.alpha);
}

function subjectFor(renderer: PhaserRendererState, actorId: string): Subject | undefined {
  const existing = renderer.subjects.get(actorId), scene = renderer.activeScene, { score, variant } = renderer.options;
  if (existing || !scene || score.id === "red-string") return existing;
  const { key, cell } = partFrames(scene, variant.figureGround === "enhanced"), shadow = scene.add.image(0, 0, shadowTexture(scene)).setDepth(1);
  const subject = { shadow, cellWidth: cell.width, ...(score.id === "koi-pool" ? koiBody(scene, key, cell) : jointedBody(scene, key, cell, score.id)) };
  renderer.subjects.set(actorId, subject);
  return subject;
}

/** The sheet goes to the graphics chip once; its cells become frames, so a moving animal needs no new picture. */
function partFrames(scene: Phaser.Scene, enhanced: boolean): { key: string; cell: { width: number; height: number } } {
  const sheet = scene.textures.get("catflix-poses").getSourceImage() as HTMLImageElement, cell = sheetCell(sheet), key = enhanced ? "catflix-poses-lifted" : "catflix-poses";
  if (!scene.textures.exists(key)) scene.textures.addCanvas(key, liftedCopy(sheet));
  const texture = scene.textures.get(key);
  for (let index = 0; index < 8; index += 1) if (!texture.has(String(index))) texture.add(String(index), 0, index % 4 * cell.width, Math.floor(index / 4) * cell.height, cell.width, cell.height);
  return { key, cell };
}

function jointedBody(scene: Phaser.Scene, key: string, cell: { width: number; height: number }, sceneId: Exclude<AnimalScene, "koi-pool">): Pick<Subject, "body" | "pose"> {
  const anchor = subjectAnchor(sceneId), images = new Map(subjectParts(sceneId, { wing: 0, gait: 0, effort: 0, gesture: 0, roll: 0 }).map(({ cell: index, pivot }) => [index, scene.add.image(0, 0, key, String(index)).setOrigin(pivot.x, pivot.y)] as const));
  const body = scene.add.container(0, 0, [...images.values()]);
  return {
    body,
    // A beetle on its back shows its parts in another order.
    pose: (pose) => { subjectParts(sceneId, pose).forEach(({ cell: index, pivot, angle, scaleX, at = pivot, shade = 0 }, order) => {
      const image = images.get(index)!, level = Math.round(255 * (1 - shade));
      image.setPosition((at.x - anchor.x) * cell.width, (at.y - anchor.y) * cell.height).setRotation(angle).setScale(scaleX, 1);
      if (shade > 0) image.setTint(level * 0x010101); else image.clearTint();
      body.moveTo(image, order);
    }); },
  };
}

const KOI_SEGMENTS = 32;
function koiBody(scene: Phaser.Scene, key: string, cell: { width: number; height: number }): Pick<Subject, "body" | "pose"> {
  const anchor = subjectAnchor("koi-pool");
  const spine = (pose: Pose): { x: number; y: number }[] => Array.from({ length: KOI_SEGMENTS + 1 }, (_, index) => ({ x: (index / KOI_SEGMENTS - anchor.x) * cell.width, y: (.5 - anchor.y) * cell.height + koiBendAcross(index / KOI_SEGMENTS, pose) * cell.width }));
  const rope = scene.add.rope(0, 0, key, "0", spine({ wing: 0, gait: 0, effort: 0, gesture: 0, roll: 0 }), true);
  return { body: scene.add.container(0, 0, [rope]), pose: (pose) => { rope.setPoints(spine(pose)); } };
}

function shadowTexture(scene: Phaser.Scene): string {
  const key = "catflix-shadow", side = 128;
  if (scene.textures.exists(key)) return key;
  const canvas = document.createElement("canvas"), context = canvas.getContext("2d");
  canvas.width = canvas.height = side;
  if (context) {
    const soft = context.createRadialGradient(side / 2, side / 2, side / 8, side / 2, side / 2, side / 2);
    soft.addColorStop(0, "rgba(2, 4, 12, 1)");
    soft.addColorStop(1, "rgba(2, 4, 12, 0)");
    context.fillStyle = soft;
    context.fillRect(0, 0, side, side);
  }
  scene.textures.addCanvas(key, canvas);
  return key;
}

const colorNumber = (color: string): number => Number.parseInt(color.slice(1), 16);

function renderRope(renderer: PhaserRendererState, actor: SceneActorSnapshot, width: number, height: number): void {
  const { activeScene, options } = renderer;
  if (!activeScene) return;
  const points = ropePoints(actor, width, height), thickness = ropeThickness(width), enhanced = options.variant.figureGround === "enhanced", end = points.at(-1)!;
  if (renderer.redStringRope?.thickness !== thickness) {
    renderer.redStringRope?.rope.destroy();
    renderer.redStringRope = { rope: activeScene.add.rope(0, 0, sizedRopeTexture(activeScene, thickness), undefined, points, true), thickness };
  }
  const { rope } = renderer.redStringRope;
  rope.setPoints(points).setVisible(actor.visible).setAlpha(actor.alpha).setDepth(actor.depth);
  // Rope has per-vertex colours instead of Tint; natural keeps the default white.
  if (enhanced) rope.setColors(ENHANCED_LIFT).setTintMode(tintScreen);
  renderer.ropeShadow ??= activeScene.add.graphics().setDepth(1);
  renderer.ropeShadow.clear().setVisible(actor.visible).lineStyle(thickness, 0x02040c, .4).strokePoints(points.map(({ x, y }) => ({ x: x + thickness * .5, y: y + thickness * .5 })) as Phaser.Math.Vector2[]);
  // The knot is what a cat follows, so it lies on top of the string.
  renderer.ropeKnot ??= activeScene.add.graphics();
  renderer.ropeKnot.clear().setVisible(actor.visible).setAlpha(actor.alpha).setDepth(actor.depth + .1).fillStyle(colorNumber(ropeColor(enhanced))).fillCircle(end.x, end.y, ropeKnotRadius(width));
}

/** A rope is as thick as its picture is high, so the tile is redrawn at the wanted thickness. */
function sizedRopeTexture(scene: Phaser.Scene, thickness: number): string {
  const tile = scene.textures.get("catflix-rope").getSourceImage() as HTMLImageElement;
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(tile.width * thickness / tile.height));
  canvas.height = thickness;
  canvas.getContext("2d")?.drawImage(tile, 0, 0, canvas.width, canvas.height);
  if (scene.textures.exists(ropeTextureKey)) scene.textures.remove(ropeTextureKey);
  scene.textures.addCanvas(ropeTextureKey, canvas);
  return ropeTextureKey;
}

function drawForeground(renderer: PhaserRendererState, width: number, height: number, state: SceneSnapshot): void {
  const { foreground, options } = renderer;
  if (!foreground) return;
  foreground.clear();
  if (state.contactMark) drawTraces(foreground, contactTraces(state.sceneId, state.contactMark, width, height, options.sceneMotionMode()));
}

function drawTraces(graphics: Phaser.GameObjects.Graphics, traces: readonly ContactTrace[]): void {
  for (const { x, y, radiusX, radiusY, alpha, color, line } of traces) {
    if (line) graphics.lineStyle(line, colorNumber(color), alpha).strokeEllipse(x, y, radiusX * 2, radiusY * 2, 48);
    else graphics.fillStyle(colorNumber(color), alpha).fillEllipse(x, y, radiusX * 2, radiusY * 2);
  }
}

function destroyRenderer(renderer: PhaserRendererState): void {
  renderer.activeScene = undefined;
  renderer.background = undefined;
  renderer.foreground = undefined;
  renderer.water = undefined;
  renderer.coverImage = undefined;
  renderer.coverSize = undefined;
  renderer.redStringRope = undefined;
  renderer.ropeShadow = undefined;
  renderer.ropeKnot = undefined;
  renderer.subjects.clear();
}
