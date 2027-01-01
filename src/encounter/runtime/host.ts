import type { SceneMotionMode, SceneSnapshot, SimulationPreferences } from "../../domain";
import { createSceneSimulationEngine } from "../engine/sceneSimulation";
import { createSceneAudioPlayer } from "./audio";
import { createCanvasSimulationRenderer } from "./canvasRenderer";
import type { EncounterRuntime, EncounterRuntimeOptions, PointerInput } from "./contract";
import { createPhaserSimulationBootstrap, type PhaserSimulationBootstrap } from "./phaserBootstrap";
import { scenePoint } from "./renderGeometry";
import { cancelFrame, clampSimulationDelta, createFallbackCanvas, scheduleFrame } from "./runtimeHelpers";

type Simulation = ReturnType<typeof createSceneSimulationEngine>;
type AudioPlayer = ReturnType<typeof createSceneAudioPlayer>;

/** Browser-only owner of lifecycle, visibility, pointer translation, renderers, and media. */
export function createEncounterRuntime(options: EncounterRuntimeOptions): EncounterRuntime {
  return new EncounterRuntimeController(options);
}

class EncounterRuntimeController implements EncounterRuntime {
  private readonly preferences: Required<SimulationPreferences>;
  private readonly simulation: Simulation;
  private readonly canvas = createFallbackCanvas();
  private readonly canvasRenderer;
  private readonly audioPlayer: AudioPlayer;
  private phaser: PhaserSimulationBootstrap | undefined;
  private phaserAbort: AbortController | undefined;
  private running = false;
  private paused = false;
  private destroyed = false;
  private fallbackActive = false;
  private fallbackGeneration = 0;
  private completeNotified = false;
  private reminderId: string | undefined;
  private lastTime = 0;
  private frameId: number | undefined;
  private soundEnabled = false;
  private ambienceEnabled = false;
  private soundRequest = 0;
  private phaserAllowed: boolean;

  constructor(private readonly options: EncounterRuntimeOptions) {
    this.preferences = {
      sceneMotionMode: options.sceneMotionMode ?? "standard",
      playbackMode: options.playbackMode ?? "tablet-touch",
    };
    this.phaserAllowed = options.renderer !== "canvas";
    this.simulation = createSceneSimulationEngine(options.score, options.audio, options.variant, options.seed, this.preferences);
    this.canvasRenderer = createCanvasSimulationRenderer({
      canvas: this.canvas,
      score: options.score,
      variant: options.variant,
      visuals: options.visuals,
    });
    this.audioPlayer = createSceneAudioPlayer(options.audioPlayback, () => { if (!this.paused) this.reportSoundStopped(); });
    document.addEventListener("visibilitychange", this.onVisibilityChange);
    if (this.preferences.playbackMode === "tablet-touch") for (const [type, listener] of this.canvasListeners()) this.canvas.addEventListener(type, listener);
  }

  start(): void {
    if (this.running || this.destroyed) return;
    this.running = true;
    this.paused = false;
    if (this.phaser) this.phaser.resume();
    else {
      this.startFallback();
      this.startPhaserUpgrade();
    }
    // A scene that finished loading in a hidden tab waits for the owner like any hidden scene.
    this.onVisibilityChange();
  }

  pause(): void {
    if (this.paused) return;
    this.paused = true;
    this.simulation.releaseAll();
    this.suspendFallbackLoop();
    this.silence();
    this.phaser?.pause();
  }

  resume(): void {
    if (!this.running || !this.paused || this.simulation.snapshot().complete) return;
    this.paused = false;
    // Resume is an owner click; re-resume a context the browser suspended while hidden or paused.
    if (this.soundEnabled) this.enableSound();
    if (this.phaser) this.phaser.resume();
    else this.resumeFallbackLoop();
  }

  stop(): void {
    this.paused = true;
    this.running = false;
    this.simulation.releaseAll();
    this.stopFallback();
    this.phaserAbort?.abort();
    this.phaserAbort = undefined;
    this.silence();
    this.phaser?.pause();
  }

  destroy(): void {
    this.destroyed = true;
    this.stop();
    this.audioPlayer.destroy();
    this.phaser?.destroy();
    this.phaser = undefined;
    this.canvasRenderer.destroy();
    this.canvas.remove();
    for (const [type, listener] of this.canvasListeners()) this.canvas.removeEventListener(type, listener);
    document.removeEventListener("visibilitychange", this.onVisibilityChange);
  }

  setSoundEnabled(enabled: boolean): void {
    this.soundEnabled = enabled;
    // Enabling must happen synchronously in this call so iOS/Safari accepts the owner's gesture.
    if (enabled) this.enableSound();
    else this.silence();
  }

  setAmbienceEnabled(enabled: boolean): void {
    this.ambienceEnabled = enabled;
  }

  private enableSound(): void {
    const request = ++this.soundRequest;
    void this.audioPlayer.enable().then((playing) => {
      // Only the latest request counts: an earlier one may have timed out while this one succeeds.
      if (!playing && request === this.soundRequest && this.soundEnabled && !this.destroyed) this.reportSoundStopped();
    });
  }

  private reportSoundStopped(): void {
    this.soundEnabled = false;
    this.silence();
    this.options.onSoundStopped?.();
  }

  setSceneMotionMode(mode: SceneMotionMode): void {
    this.preferences.sceneMotionMode = mode;
  }

  dismissReminder(): void {
    this.reminderId = undefined;
    this.simulation.dismissReminder();
  }

  snapshot(): SceneSnapshot {
    return this.simulation.snapshot();
  }

  private accepts(): boolean { return this.running && !this.paused && !this.destroyed && this.preferences.playbackMode !== "tv-passive"; }

  /** Both renderers report their pointers here, in scene coordinates. */
  private readonly pointers: PointerInput = {
    down: (x, y, pointerId) => {
      if (!this.accepts() || !this.simulation.touch({ x, y }, pointerId).accepted) return;
      this.options.onTouch?.(this.simulation.snapshot().elapsedMs);
    },
    move: (x, y, pointerId) => { if (this.accepts()) this.simulation.move({ x, y }, pointerId); },
    release: (pointerId) => { this.simulation.release(pointerId); },
    releaseAll: () => { this.simulation.releaseAll(); },
  };

  private scenePointOf(event: PointerEvent): { x: number; y: number } {
    const bounds = this.canvas.getBoundingClientRect();
    return scenePoint(bounds.width, bounds.height, event.clientX - bounds.left, event.clientY - bounds.top);
  }

  private readonly onPointerDown = (event: PointerEvent): void => {
    const { x, y } = this.scenePointOf(event);
    this.pointers.down(x, y, event.pointerId);
  };

  private readonly onPointerMove = (event: PointerEvent): void => {
    const { x, y } = this.scenePointOf(event);
    this.pointers.move(x, y, event.pointerId);
  };

  private readonly onPointerEnd = (event: PointerEvent): void => { this.pointers.release(event.pointerId); };

  private canvasListeners(): [string, EventListener][] {
    const ends = ["pointerup", "pointercancel", "pointerleave", "lostpointercapture"].map((type): [string, EventListener] => [type, this.onPointerEnd as EventListener]);
    return [["pointerdown", this.onPointerDown as EventListener], ["pointermove", this.onPointerMove as EventListener], ...ends];
  }

  private advance(delta: number): SceneSnapshot {
    const state = this.simulation.advance(clampSimulationDelta(delta));
    this.canvasRenderer.render(state, this.preferences.sceneMotionMode);
    this.audioPlayer.play(state.soundEvents, this.soundEnabled && !state.complete, this.ambienceEnabled);
    this.notifyCallbacks(state);
    return state;
  }

  private notifyCallbacks(state: SceneSnapshot): void {
    if (state.reminder && state.reminder.id !== this.reminderId) {
      this.reminderId = state.reminder.id;
      this.options.onReminder?.(state.reminder);
    }
    this.options.onProgress?.(state.elapsedMs, state.durationMs, state.phase);
    if (!state.complete || this.completeNotified) return;
    this.completeNotified = true;
    this.pause();
    this.options.onComplete?.();
  }

  private readonly phaserFrame = (delta: number): void => {
    if (!this.running || this.paused || !this.phaser) return;
    const state = this.advance(delta);
    if (this.running && !this.paused && this.phaser) this.phaser.render(state);
  };

  private readonly fallbackFrame = (now: number, generation: number): void => {
    if (!this.running || !this.fallbackActive || generation !== this.fallbackGeneration) return;
    this.frameId = undefined;
    if (this.paused) return;
    this.advance(clampSimulationDelta(now - this.lastTime));
    if (!this.running || this.paused || !this.fallbackActive || generation !== this.fallbackGeneration) return;
    this.lastTime = now;
    this.frameId = scheduleFrame((nextNow) => { this.fallbackFrame(nextNow, generation); });
  };

  private startFallback(): void {
    if (!this.canvas.isConnected) this.options.container.appendChild(this.canvas);
    this.canvasRenderer.render(this.simulation.snapshot(), this.preferences.sceneMotionMode);
    this.fallbackActive = true;
    this.resumeFallbackLoop();
  }

  private stopFallback(): void {
    this.fallbackActive = false;
    this.suspendFallbackLoop();
  }

  private suspendFallbackLoop(): void {
    this.fallbackGeneration += 1;
    if (this.frameId === undefined) return;
    cancelFrame(this.frameId);
    this.frameId = undefined;
  }

  private resumeFallbackLoop(): void {
    if (!this.running || this.paused || !this.fallbackActive || this.frameId !== undefined) return;
    const generation = ++this.fallbackGeneration;
    this.lastTime = performance.now();
    this.frameId = scheduleFrame((now) => { this.fallbackFrame(now, generation); });
  }

  private startPhaserUpgrade(): void {
    if (!this.canStartPhaserUpgrade()) return;
    const abort = new AbortController();
    this.phaserAbort = abort;
    void createPhaserSimulationBootstrap({
      container: this.options.container,
      variant: this.options.variant,
      score: this.options.score,
      visuals: this.options.visuals,
      acceptsTouch: this.preferences.playbackMode === "tablet-touch",
      pointers: this.pointers,
      sceneMotionMode: () => this.preferences.sceneMotionMode,
      initialState: () => this.simulation.snapshot(),
      onFrame: this.phaserFrame,
      onContextLost: this.returnToCanvas,
      signal: abort.signal,
    }).then((loadedPhaser) => {
      this.completePhaserUpgrade(loadedPhaser, abort);
    }).catch(() => {
      if (this.phaserAbort === abort) this.phaserAbort = undefined;
    });
  }

  private canStartPhaserUpgrade(): boolean {
    return this.phaserAllowed
      && this.phaser === undefined
      && this.phaserAbort === undefined
      && !this.destroyed;
  }

  private completePhaserUpgrade(loadedPhaser: PhaserSimulationBootstrap, abort: AbortController): void {
    if (this.phaserAbort === abort) this.phaserAbort = undefined;
    if (abort.signal.aborted || !this.running || this.destroyed) {
      loadedPhaser.destroy();
      return;
    }
    // Phaser has drawn its first frame by now, so the stage is never empty in between.
    this.phaser = loadedPhaser;
    // The paws that were down on the old canvas will not be reported by the new one.
    this.simulation.releaseAll();
    this.stopFallback();
    this.canvas.remove();
    if (this.paused) this.phaser.pause();
  }

  /** The scene goes on in the Canvas renderer, from the same state, and stays there for this session. */
  private readonly returnToCanvas = (): void => {
    if (this.destroyed || !this.phaser) return;
    this.phaserAllowed = false;
    this.simulation.releaseAll();
    this.phaser.destroy();
    this.phaser = undefined;
    // The scene is already running, so it does not fade in again.
    this.canvas.className = "";
    this.startFallback();
  };

  private silence(): void {
    this.audioPlayer.silence();
  }

  private readonly onVisibilityChange = (): void => {
    if (!document.hidden) return;
    this.pause();
    this.options.onVisibilityPause?.();
  };
}
