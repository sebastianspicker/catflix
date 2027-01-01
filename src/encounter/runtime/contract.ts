import type { PlaybackMode, SceneMotionMode, SceneScore, SceneSnapshot, VariantSelection } from "../../domain";
import type { EncounterAudioMetadata } from "../engine/sceneAudio";
import type { AudioPlaybackMetadata } from "./audio";
import type { EncounterVisualAssets } from "./canvasRenderer";

/** What a renderer reports about each paw or finger, in scene coordinates. */
export interface PointerInput {
  down(x: number, y: number, pointerId: number): void;
  move(x: number, y: number, pointerId: number): void;
  release(pointerId: number): void;
  releaseAll(): void;
}

export interface EncounterRuntimeOptions {
  container: HTMLElement;
  score: SceneScore;
  audio: EncounterAudioMetadata | undefined;
  audioPlayback: AudioPlaybackMetadata | undefined;
  visuals: EncounterVisualAssets;
  variant: VariantSelection;
  seed: number;
  playbackMode?: PlaybackMode;
  renderer?: "auto" | "canvas";
  /** Scene choreography is an explicit product setting, not an OS preference. */
  sceneMotionMode?: SceneMotionMode;
  onProgress?: (elapsedMs: number, durationMs: number, phase: SceneSnapshot["phase"]) => void;
  onComplete?: () => void;
  onTouch?: (timestamp: number) => void;
  onReminder?: (reminder: NonNullable<SceneSnapshot["reminder"]>) => void;
  onVisibilityPause?: () => void;
  /** Sound was asked for but cannot play, or the browser stopped it. */
  onSoundStopped?: () => void;
}

export interface EncounterRuntime {
  start(): void;
  pause(): void;
  resume(): void;
  stop(): void;
  destroy(): void;
  setSoundEnabled(enabled: boolean): void;
  /** The quiet background sound of some scenes; heard only while sound is on. */
  setAmbienceEnabled(enabled: boolean): void;
  setSceneMotionMode(mode: SceneMotionMode): void;
  dismissReminder(): void;
  snapshot(): SceneSnapshot;
}
