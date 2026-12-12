import { useState, type ReactNode } from 'react';
import type { PlaybackMode, SceneMotionMode, SetupContext } from '../../domain';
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
// shortcut: in-memory only, so the room check lasts for this sitting and resets on reload, by design.
let sitting: { checkedAt: Date; mode: PlaybackMode; light: SetupContext['roomLightBand']; cat: ObservedCat } | undefined;

export function SafetyGate({ sceneTitle, sceneDescription, preview, durationMs, sceneMotionMode, onSceneMotionModeChange, onCancel, onContinue }: SafetyGateProps) {
  const [mode, setMode] = useState<PlaybackMode>(sitting?.mode ?? 'tablet-touch');
  const [ready, setReady] = useState(sitting !== undefined);
  const [light, setLight] = useState<SetupContext['roomLightBand']>(sitting?.light ?? 'dim');
  const [cat, setCat] = useState<ObservedCat>(sitting?.cat ?? 'not-recording');
  const dialogRef = useModalDialog<HTMLElement>(onCancel);
  const checkedAt = sitting?.checkedAt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  const begin = () => {
    if (!ready) return;
    sitting = { checkedAt: new Date(), mode, light, cat };
    onContinue(mode, { stableDevice: true, protectedCables: true, openExit: true, supervised: true, roomLightBand: light, viewingDistanceBand: mode === 'tablet-touch' ? 'near-screen' : 'room-display', ...(cat === 'not-recording' ? {} : { observedCat: cat }) });
  };

  return <div className="modal-backdrop" role="presentation"><section ref={dialogRef} className="safety-gate encounter-setup" role="dialog" aria-modal="true" aria-labelledby="safety-title" tabIndex={-1}>
    <button className="dialog-close" type="button" aria-label="Close preparation" onClick={onCancel}>×</button>
    <p className="section-index">Before {sceneTitle}</p><h2 id="safety-title">Set the room.</h2>
    <p className="setup-duration">One supervised encounter · {durationMs / 1000} seconds</p>
    <div className="setup-layout">
      <div className="setup-preview">
        {preview}
        <h3>{sceneTitle}</h3><p>{sceneDescription}</p><p>Finite · Muted start</p>
        <p className="setup-boundary">Let your cat approach or leave freely. Attention is not evidence of enjoyment or benefit.</p>
      </div>
      <div className="setup-form">
        <fieldset className="mode-choice"><legend>Playback mode</legend><label><input data-autofocus type="radio" name="mode" checked={mode === 'tablet-touch'} onChange={() => { setMode('tablet-touch'); }} /><span><strong>Tablet</strong>Target contacts only</span></label><label><input type="radio" name="mode" checked={mode === 'tv-passive'} onChange={() => { setMode('tv-passive'); }} /><span><strong>Television</strong>Passive viewing</span></label></fieldset>
        <div className="setup-bands"><label>Room light<select value={light} onChange={(event) => { setLight(event.target.value as SetupContext['roomLightBand']); }}><option value="dim">Dim</option><option value="moderate">Moderate</option><option value="bright">Bright</option></select></label><label>Notes about<select value={cat} onChange={(event) => { setCat(event.target.value as ObservedCat); }}><option value="not-recording">No cat</option><option>Arri</option><option>Ozzy</option><option>Mika</option></select></label></div>
        <fieldset className="scene-motion-choice"><legend>Scene motion</legend>{(['standard', 'low'] as const).map((value) => <label key={value}><input type="radio" name="scene-motion" checked={sceneMotionMode === value} onChange={() => { onSceneMotionModeChange(value); }} /><span>{value === 'low' ? 'Low' : 'Standard'}</span></label>)}</fieldset>
        <fieldset className="setup-checks"><legend>Before starting</legend><label><input type="checkbox" checked={ready} onChange={(event) => { setReady(event.target.checked); }} /><span><strong>The room is set, and I'll stay and supervise.</strong><br />Stable device, clear contact area · cables protected · clear exit{checkedAt ? <><br />Checked at {checkedAt}. Untick to check again.</> : null}</span></label></fieldset>
        <p className="setup-boundary">Pause or stop at any time. Stop if your cat leaves, searches persistently, or makes forceful contact.</p>
      </div>
    </div>
    <div className="modal-actions setup-actions"><button className="text-button" type="button" onClick={onCancel}>Back to scenes</button><p aria-live="polite">{ready ? 'Nothing starts until you choose Start.' : 'Tick the room check to start.'}</p><button className="primary-button" type="button" disabled={!ready} onClick={begin}>Start {durationMs / 1000}-second encounter</button></div>
  </section></div>;
}
