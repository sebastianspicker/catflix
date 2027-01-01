import type Phaser from "phaser";
import type { PhaserSimulationRendererOptions } from "./phaserRenderer";
import type { SceneSnapshot } from "../../domain";
import { maximumPixelRatio } from "./runtimeHelpers";

export interface PhaserSimulationBootstrap {
  render(state: SceneSnapshot): void;
  /** Stops updating and drawing; the last picture stays, and is redrawn once with the current state. */
  pause(): void;
  resume(): void;
  destroy(): void;
}

type PhaserBootstrapOptions = Omit<PhaserSimulationRendererOptions, "onReady" | "onFailure"> & {
  container: HTMLElement;
  onFrame(delta: number): void;
  /** The browser took the graphics context away after a successful start. */
  onContextLost(): void;
  signal: AbortSignal;
};

const abortedError = (): DOMException => new DOMException("Phaser startup was cancelled.", "AbortError");
const startupError = (reason: unknown): Error =>
  reason instanceof Error
    ? reason
    : new Error("Phaser simulation failed to start.", { cause: reason });

/** Loads Phaser after the Canvas host has started, and resolves once Phaser has drawn its first frame. */
export async function createPhaserSimulationBootstrap(options: PhaserBootstrapOptions): Promise<PhaserSimulationBootstrap> {
  const [phaserModule, rendererModule] = await Promise.all([import("phaser"), import("./phaserRenderer")]);
  if (options.signal.aborted) throw abortedError();

  return new Promise<PhaserSimulationBootstrap>((resolve, reject) => {
    const PhaserRuntime = phaserModule.default;
    let game: Phaser.Game | undefined;
    let settled = false;
    let destroyed = false;
    const fail = (reason: unknown): void => { destroy(); if (!settled) reject(startupError(reason)); settled = true; };
    const renderer = rendererModule.createPhaserSimulationRenderer({
      ...options,
      onReady: () => { game?.events.once(PhaserRuntime.Core.Events.POST_RENDER, () => { if (destroyed) return; settled = true; resolve(host); }); },
      onFailure: fail,
    });
    const stageSize = (): { width: number; height: number } => {
      const ratio = Math.min(window.devicePixelRatio || 1, maximumPixelRatio);
      return { width: Math.max(1, Math.round(options.container.clientWidth * ratio)), height: Math.max(1, Math.round(options.container.clientHeight * ratio)) };
    };
    // A paused game skips its steps, so one step is run by hand; onFrame does not advance a paused scene.
    const drawPausedFrame = (): void => {
      if (!game?.isPaused || !settled) return;
      renderer.render(options.initialState());
      game.isPaused = false;
      game.step(performance.now(), 0);
      game.isPaused = true;
    };
    const resizeObserver = new ResizeObserver(() => {
      if (!game?.isBooted) return;
      const { width, height } = stageSize();
      if (game.scale.width === width && game.scale.height === height) return;
      game.scale.resize(width, height);
      drawPausedFrame();
    });
    // Phaser reports a cancelled touch itself, as a release of that one paw. It misses a cancelled pen or mouse, and its ids differ from these.
    const onCancel = (event: PointerEvent): void => { if (event.pointerType !== "touch") options.pointers.releaseAll(); };
    const destroy = (): void => {
      if (destroyed) return;
      destroyed = true;
      options.signal.removeEventListener("abort", abort);
      resizeObserver.disconnect();
      game?.canvas?.removeEventListener("pointercancel", onCancel);
      game?.destroy(true);
      game = undefined;
      renderer.destroy();
    };
    const abort = (): void => { fail(abortedError()); };
    const host: PhaserSimulationBootstrap = {
      render: (state) => { renderer.render(state); },
      // Game.pause skips update and render each frame; loop.sleep would also stop the pending destroy from running.
      pause: () => { game?.pause(); drawPausedFrame(); },
      resume: () => game?.resume(),
      destroy,
    };

    options.signal.addEventListener("abort", abort, { once: true });
    try {
      game = new PhaserRuntime.Game({
        // The project's own Canvas renderer is the fallback; Phaser's cannot draw the rope.
        type: PhaserRuntime.WEBGL,
        parent: options.container,
        transparent: true,
        banner: false,
        audio: { noAudio: true },
        input: { activePointers: 5 },
        // Sized in device pixels like the Canvas renderer; the stylesheet stretches it to the stage.
        scale: { mode: PhaserRuntime.Scale.NONE, ...stageSize() },
        scene: { preload: renderer.preload, create: renderer.create, update: (_time: number, delta: number) => { options.onFrame(delta); } },
        callbacks: {
          postBoot: (booted) => {
            if (destroyed) return;
            booted.canvas.setAttribute("aria-hidden", "true");
            booted.canvas.addEventListener("webglcontextlost", () => { if (destroyed) return; if (settled) options.onContextLost(); else fail(new Error("The graphics context was lost during startup.")); });
            booted.canvas.addEventListener("pointercancel", onCancel);
            resizeObserver.observe(options.container);
          },
        },
      });
    } catch (reason) {
      fail(reason);
    }
  });
}
