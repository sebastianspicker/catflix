import { ContactReminder } from './ContactReminder';
import type { PlayerControlsProps } from './Player.types';
import { Icon } from '../../ui/Icon';

/** The name stays the same in both states; screen readers get the state from aria-pressed. */
function Switch({ name, on, disabled = false, inert, title, onToggle }: { name: string; on: boolean; disabled?: boolean; inert: boolean; title?: string | undefined; onToggle: () => void }) {
  return <button type="button" aria-pressed={on} disabled={disabled} inert={inert} title={title} onClick={onToggle}><strong>{name}</strong><span aria-hidden="true">{on ? 'On' : 'Off'}</span></button>;
}

export const PlayerControls = (props: PlayerControlsProps) => {
  const { playing, sound, soundAvailable, soundFailed, ambience, ambienceAvailable, sceneMotionMode, motionLocked, showContactReminder, onTogglePlay, onToggleSound, onToggleAmbience, onChangeMotion, onFinish, onPauseAndObserve, onDismissReminder } = props;
  return <aside className="owner-rail" aria-label="Owner controls">
    {showContactReminder ? <ContactReminder onFinish={onFinish} onPauseAndObserve={onPauseAndObserve} onDismissReminder={onDismissReminder} /> : null}
    <div className="rail-status" inert={showContactReminder}><strong role="status">{playing ? 'Encounter running' : 'Encounter paused'}</strong><span role="status">{soundFailed ? 'Sound could not play. Try the switch again.' : 'Ends by itself · starts without sound'}</span></div>
    <button className="pause-control" type="button" inert={showContactReminder} onClick={onTogglePlay}><Icon name={playing ? 'pause' : 'play'} /><strong>{playing ? 'Pause' : 'Resume'}</strong></button>
    {soundAvailable ? <Switch name="Sound" on={sound} inert={showContactReminder} onToggle={onToggleSound} /> : <button type="button" disabled inert={showContactReminder}><strong>Sound unavailable</strong></button>}
    {ambienceAvailable ? <Switch name="Background sound" on={ambience} inert={showContactReminder} disabled={!sound} title={sound ? undefined : 'Turn sound on first'} onToggle={onToggleAmbience} /> : null}
    <Switch name="Low motion" on={sceneMotionMode === 'low'} inert={showContactReminder} disabled={motionLocked} title={motionLocked ? 'Fixed for this comparison run' : undefined} onToggle={onChangeMotion} />
    <button className="end-control" type="button" inert={showContactReminder} onClick={() => { onFinish(false); }}><strong>Stop encounter</strong></button>
  </aside>;
};
