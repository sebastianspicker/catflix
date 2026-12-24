import { useState, type ReactNode } from 'react';
import type { PlaybackMode, SceneMotionMode, SetupContext } from '../../domain';
import { publicUrl } from '../../paths';
import { useModalDialog } from '../../ui/useModalDialog';

interface SafetyGateProps {
  sceneTitle: string;
  sceneDescription: string;
  preview: ReactNode;
  durationMs: number;
  sceneMotionMode: SceneMotionMode;
  onSceneMotionModeChange: (_mode: SceneMotionMode) => void;
  onCancel: () => void;
  onContinue: (_mode: PlaybackMode, _setup: SetupContext) => void;
}

type ObservedCat = SetupContext['observedCat'] | 'not-recording';
// Both are kept in memory only, so they last for this sitting and reset on reload, by design.
let choices: { mode: PlaybackMode; light: SetupContext['roomLightBand']; cat: ObservedCat } = { mode: 'tablet-touch', light: 'dim', cat: 'not-recording' };
/** When the owner ticked the room check. Unticking withdraws it for every later scene, too. */
let roomCheckedAt: Date | undefined;

/** A room check counts for the day it was made. */
export const checkStillCounts = (checkedAt: Date | undefined, now = new Date()): checkedAt is Date => checkedAt?.toDateString() === now.toDateString();

export function SafetyGate({ sceneTitle, sceneDescription, preview, durationMs, sceneMotionMode, onSceneMotionModeChange, onCancel, onContinue }: SafetyGateProps) {
  const [mode, setMode] = useState(choices.mode);
  const [checkedAt, setCheckedAt] = useState(checkStillCounts(roomCheckedAt) ? roomCheckedAt : undefined);
  const [light, setLight] = useState(choices.light);
  const [cat, setCat] = useState(choices.cat);
  const dialogRef = useModalDialog<HTMLElement>(onCancel);
  const ready = checkedAt !== undefined;
  const setRoomCheck = (checked: boolean) => {
    roomCheckedAt = checked ? new Date() : undefined;
    setCheckedAt(roomCheckedAt);
  };
  const begin = () => {
    if (!ready) return;
    // The dialog may have been open overnight.
    if (!checkStillCounts(checkedAt)) { setRoomCheck(false); return; }
    choices = { mode, light, cat };
    onContinue(mode, { stableDevice: true, protectedCables: true, openExit: true, supervised: true, roomLightBand: light, viewingDistanceBand: mode === 'tablet-touch' ? 'near-screen' : 'room-display', ...(cat === 'not-recording' ? {} : { observedCat: cat }) });
  };

  return <div className="modal-backdrop" role="presentation"><section ref={dialogRef} className="dialog encounter-setup" role="dialog" aria-modal="true" aria-labelledby="safety-title" tabIndex={-1}>
    <header className="dialog-head">
      <button className="dialog-close" type="button" aria-label="Close preparation" onClick={onCancel}>×</button>
      <h2 id="safety-title">Set the room.</h2>
      <p>Before {sceneTitle}</p><p>One supervised encounter · {durationMs / 1000} seconds</p>
    </header>
    <div className="setup-layout">
      <div className="setup-preview">
        {preview}
        <h3>{sceneTitle}</h3><p>{sceneDescription}</p><p>Ends by itself. Starts without sound.</p>
        <p className="setup-voluntary">Let your cat approach or leave freely. Attention is not evidence of enjoyment or benefit.</p>
      </div>
      <div className="setup-form">
        <fieldset className="mode-choice"><legend>Playback mode</legend>{([['tablet-touch', 'Tablet', 'Reacts to touch'], ['tv-passive', 'Television', 'No touch, watch only']] as const).map(([value, name, detail]) => <label key={value}><input {...(choices.mode === value ? { 'data-autofocus': true } : {})} type="radio" name="mode" checked={mode === value} onChange={() => { setMode(value); }} /><span><strong>{name}</strong>{detail}</span></label>)}</fieldset>
        <div className="setup-bands"><label>Room light<select value={light} onChange={(event) => { setLight(event.target.value as SetupContext['roomLightBand']); }}><option value="dim">Dim</option><option value="moderate">Moderate</option><option value="bright">Bright</option></select></label><label>Notes about<select value={cat} onChange={(event) => { setCat(event.target.value as ObservedCat); }}><option value="not-recording">No cat</option><option>Arri</option><option>Ozzy</option><option>Mika</option></select></label></div>
        <fieldset className="scene-motion-choice"><legend>Scene motion</legend>{(['standard', 'low'] as const).map((value) => <label key={value}><input type="radio" name="scene-motion" checked={sceneMotionMode === value} onChange={() => { onSceneMotionModeChange(value); }} /><span>{value === 'low' ? 'Low' : 'Standard'}</span></label>)}</fieldset>
        <fieldset className="setup-checks"><legend>Before starting</legend><label><input type="checkbox" checked={ready} onChange={(event) => { setRoomCheck(event.target.checked); }} /><span><strong>The room is set, and I'll stay and supervise.</strong><br />Stable device, clear contact area, nothing sharp or breakable in reach · cables protected · clear exit{checkedAt ? <><br />Checked at {checkedAt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}. Untick to check again.</> : null}</span></label></fieldset>
      </div>
      <div className="setup-boundary">
        <p>Pause or stop at any time. Stop if your cat leaves, searches persistently, or makes forceful contact.</p>
        <p>Stop at once if your cat startles, freezes, hides, cries out, turns aggressive, loses balance, or runs into the screen.</p>
        <p>Kittens, old cats, and cats with health or anxiety problems need simpler, quieter scenes and closer supervision. Ask a veterinarian about any new or worrying behavior. <a href={publicUrl('/research#safe-setup-and-when-to-stop')} target="_blank" rel="noreferrer">All stop signs</a></p>
      </div>
    </div>
    <div className="modal-actions setup-actions"><button className="text-button" type="button" onClick={onCancel}>Back to scenes</button><p aria-live="polite">{ready ? 'Nothing starts until you choose Start.' : 'Tick the room check to start.'}</p><button className="primary-button" type="button" disabled={!ready} onClick={begin}>Start {durationMs / 1000}-second encounter</button></div>
  </section></div>;
}
