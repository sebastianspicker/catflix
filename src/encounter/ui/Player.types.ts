import type { RefObject } from 'react';
import type { SceneMotionMode } from '../../domain';
import type { SessionPlan } from '../session';

export interface PlayerProps {
  plan: SessionPlan;
  onSceneMotionModeChange: (_mode: SceneMotionMode) => void;
  onExit: (_result: { elapsedMs: number; complete: boolean; touchTimestamps: number[]; soundEnabled: boolean; physicalPlaySuggested?: boolean }) => void;
}

export interface PlayerControlHandlers {
  onTogglePlay: () => void;
  onToggleSound: () => void;
  onToggleAmbience: () => void;
  onChangeMotion: () => void;
  onFinish: (physicalPlaySuggested: boolean) => void;
  onPauseAndObserve: () => void;
  onDismissReminder: () => void;
}

export interface PlayerControlsProps extends PlayerControlHandlers {
  playing: boolean;
  sound: boolean;
  soundAvailable: boolean;
  /** Sound was switched on but did not start, or the browser stopped it. */
  soundFailed: boolean;
  ambience: boolean;
  ambienceAvailable: boolean;
  sceneMotionMode: SceneMotionMode;
  /** Comparison runs keep the motion setting they started with, so both sides stay matched. */
  motionLocked: boolean;
  showContactReminder: boolean;
}

export interface PlayerRuntimeOptions extends PlayerProps {
  stageRef: RefObject<HTMLDivElement | null>;
}

export interface PlayerRuntime extends PlayerControlHandlers {
  elapsed: number;
  phase: string;
  playing: boolean;
  sound: boolean;
  soundAvailable: boolean;
  soundFailed: boolean;
  ambience: boolean;
  ambienceAvailable: boolean;
  sceneMotionMode: SceneMotionMode;
  showContactReminder: boolean;
}
