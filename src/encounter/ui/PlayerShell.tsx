import { useEffect, useRef, type RefObject } from "react";
import type { SessionPlan } from "../session";
import type { PlayerRuntime } from "./Player.types";
import { PlayerControls } from "./PlayerControls";

const timecode = (milliseconds: number) => `${String(Math.floor(milliseconds / 60_000)).padStart(2, "0")}:${String(Math.floor(milliseconds / 1000) % 60).padStart(2, "0")}`;

interface PlayerShellProps extends PlayerRuntime {
  plan: SessionPlan;
  stageRef: RefObject<HTMLDivElement | null>;
}

export function PlayerShell(props: PlayerShellProps) {
  const { plan, stageRef, elapsed, phase, sceneMotionMode, ...runtime } = props;
  const { manifest, variants, playbackMode, setup } = plan;
  const playerRef = useRef<HTMLElement>(null);
  // The button that started the scene is gone, so keyboard focus moves to the player as a whole.
  useEffect(() => { playerRef.current?.focus({ preventScroll: true }); }, []);
  return <main ref={playerRef} tabIndex={-1} className="player-shell encounter-player" aria-labelledby="player-title" data-playback-mode={playbackMode}>
    <header className="player-topbar"><span>CATFLIX / FINITE ENCOUNTER</span><h1 id="player-title">{manifest.catalogue.displayTitle}</h1><span className="encounter-time"><strong>{timecode(manifest.finiteDurationMs - Math.floor(elapsed / 1000) * 1000)} remaining</strong><small>{timecode(elapsed)} / {timecode(manifest.finiteDurationMs)}</small></span></header>
    <div className="session-context" role="group" aria-label="Owner session context"><span>{playbackMode === "tablet-touch" ? "Tablet / touch-reactive" : "Television / passive"}</span><span>{setup.observedCat ? `Observation: ${setup.observedCat}` : "Not recording a cat"}</span><span>{setup.roomLightBand} light · {setup.viewingDistanceBand.replace("-", " ")}</span><span>Phase: {phase}</span></div>
    <div className="stage-wrap" data-scene={manifest.id}><div className="simulation-stage" role="img" data-scene-motion={sceneMotionMode} data-playback-mode={playbackMode} data-figure-ground={variants.figureGround} ref={stageRef} aria-label={`${manifest.catalogue.displayTitle} ${playbackMode === "tablet-touch" ? "target-touch encounter" : "passive encounter"}`} /></div>
    <PlayerControls {...runtime} sceneMotionMode={sceneMotionMode} motionLocked={plan.comparison !== undefined} />
  </main>;
}
