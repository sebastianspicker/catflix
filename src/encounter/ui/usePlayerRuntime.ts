import { useRef, useState } from 'react';
import type { ContentManifest } from '../../catalogue/model';
import type { SceneMotionMode, SceneSnapshot } from '../../domain';
import { isWebAudioSupported } from '../runtime';
import type { PlayerRuntime, PlayerRuntimeOptions } from './Player.types';
import { DOUBLE_TAP_MS } from './doubleTap';
import { type PlayerHost, usePlayerHostLifecycle } from './usePlayerHostLifecycle';

const hasSound = (manifest: ContentManifest, soundVariant: 'off' | 'on'): boolean =>
  soundVariant === 'on' && isWebAudioSupported() && manifest.audio?.provenance?.some((record) => record.eligible) === true;

export const usePlayerRuntime = ({ plan, stageRef, onSceneMotionModeChange, onExit }: PlayerRuntimeOptions): PlayerRuntime => {
  const { manifest, variants } = plan;
  const hostRef = useRef<PlayerHost | null>(null);
  const elapsedRef = useRef(0);
  const displayedSecondRef = useRef(0);
  const phaseRef = useRef<SceneSnapshot['phase']>('invitation');
  const touchesRef = useRef<number[]>([]);
  const soundRef = useRef(false);
  const [elapsed, setElapsed] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [sound, setSound] = useState(false);
  const [soundFailed, setSoundFailed] = useState(false);
  const [ambience, setAmbience] = useState(false);
  const [openedAt] = useState(() => performance.now());
  const [sceneMotionMode, setSceneMotionMode] = useState(plan.sceneMotionMode);
  const [showContactReminder, setShowContactReminder] = useState(false);
  const [phase, setPhase] = useState<SceneSnapshot['phase']>('invitation');
  const soundAvailable = hasSound(manifest, variants.sound);

  usePlayerHostLifecycle({ plan, stageRef, hostRef, elapsedRef, displayedSecondRef, phaseRef, touchesRef, soundRef, sceneMotionMode, sound, setElapsed, setPhase, setPlaying, setSound, setSoundFailed, setShowContactReminder, onExit });

  const onTogglePlay = () => {
    if (playing) hostRef.current?.pause(); else hostRef.current?.resume();
    setPlaying(!playing);
  };
  const onToggleSound = () => {
    const next = !sound;
    setSoundFailed(false);
    setSound(next);
    hostRef.current?.setSoundEnabled(next);
  };
  const onToggleAmbience = () => {
    hostRef.current?.setAmbienceEnabled(!ambience);
    setAmbience(!ambience);
  };
  const onChangeMotion = () => {
    const next: SceneMotionMode = sceneMotionMode === 'low' ? 'standard' : 'low';
    setSceneMotionMode(next);
    hostRef.current?.setSceneMotionMode(next);
    onSceneMotionModeChange(next);
  };
  const onFinish = (physicalPlaySuggested: boolean) => {
    // Stop sits where Start was a moment ago.
    if (performance.now() - openedAt < DOUBLE_TAP_MS) return;
    hostRef.current?.stop();
    onExit({ elapsedMs: elapsedRef.current, complete: false, touchTimestamps: touchesRef.current, soundEnabled: sound, physicalPlaySuggested });
  };
  const onDismissReminder = () => {
    hostRef.current?.dismissReminder();
    setShowContactReminder(false);
  };
  const onPauseAndObserve = () => {
    hostRef.current?.pause();
    setPlaying(false);
    onDismissReminder();
  };

  return { elapsed, phase, playing, sound, soundAvailable, soundFailed, ambience, ambienceAvailable: soundAvailable && manifest.audio?.ambience !== undefined, sceneMotionMode, showContactReminder, onTogglePlay, onToggleSound, onToggleAmbience, onChangeMotion, onFinish, onPauseAndObserve, onDismissReminder };
};
