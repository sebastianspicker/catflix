import { useEffect, useState } from 'react';
import { LocalDataCapacityError } from '../../local-data/localDataCapacity';
import { observationBehaviors, observationTextMaxLength } from '../../local-data/records';
import type { ObservationBehavior, ObservationDraft } from '../../local-data/types';
import { playHandoffLabel } from '../../ui/playHandoff';
import { useModalDialog } from '../../ui/useModalDialog';

interface RefereeNotesProps { sceneTitle: string; observedCat?: 'Arri' | 'Ozzy' | 'Mika' | undefined; touchTimestamps: number[]; completed: boolean; physicalPlaySuggested: boolean; offerRealToy: boolean; onClose: () => void; onSave: (_draft: ObservationDraft) => Promise<void>; }

export function RefereeNotes({ sceneTitle, observedCat, touchTimestamps, completed, physicalPlaySuggested, offerRealToy, onClose, onSave }: RefereeNotesProps) {
  const [selected, setSelected] = useState<ObservationBehavior[]>([]);
  const [rawNote, setRawNote] = useState('');
  const [endReason, setEndReason] = useState<ObservationDraft['endReason']>(completed ? 'completed' : 'owner-ended');
  const [safetyEvent, setSafetyEvent] = useState('');
  const [physicalPlayHandoff, setPhysicalPlayHandoff] = useState<ObservationDraft['physicalPlayHandoff']>(physicalPlaySuggested ? 'offered' : 'not-recorded');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [confirmingDiscard, setConfirmingDiscard] = useState(false);
  const dialogRef = useModalDialog<HTMLElement>(() => {
    if (pending) return;
    if (confirmingDiscard) keepEditing();
    else setConfirmingDiscard(true);
  });
  // Until it is saved or discarded, the browser asks before a reload or a closed tab drops the form.
  useEffect(() => {
    const askFirst = (event: BeforeUnloadEvent) => { event.preventDefault(); };
    window.addEventListener('beforeunload', askFirst);
    return () => { window.removeEventListener('beforeunload', askFirst); };
  }, []);
  const keepEditing = () => { setConfirmingDiscard(false); dialogRef.current?.focus({ preventScroll: true }); };
  const toggle = (behavior: ObservationBehavior) => { setSelected((current) => current.includes(behavior) ? current.filter((item) => item !== behavior) : [...current, behavior]); };
  return <div className="modal-backdrop" role="presentation"><section ref={dialogRef} className="dialog" role="dialog" aria-modal="true" aria-labelledby="notes-title" tabIndex={-1}>
    <header className="dialog-head"><button className="dialog-close" type="button" aria-label="Close notes" disabled={pending} onClick={() => { setConfirmingDiscard(true); }}>×</button><h2 id="notes-title">What did you observe?</h2><p>Referee’s note on {sceneTitle}</p></header><p className="plain-language">{observedCat ? `Observed cat: ${observedCat}.` : 'No cat selected.'} Record visible behavior only. No preference, mood, welfare, or engagement score is calculated.</p>
    {offerRealToy && endReason !== 'cat-left' && endReason !== 'safety-stop' ? <p className="receipt-status touch-summary">The scene has nothing to hold. Offer a real toy or a treat now, and let the cat decide.</p> : null}
    <div className="observation-fields"><label>End reason<select disabled={pending} value={endReason} onChange={(event) => { setEndReason(event.target.value as ObservationDraft['endReason']); }}><option value="completed">Encounter completed</option><option value="owner-ended">Owner ended</option><option value="cat-left">Cat left</option><option value="safety-stop">Safety stop</option></select></label><label>Real play afterwards<select disabled={pending} value={physicalPlayHandoff} onChange={(event) => { setPhysicalPlayHandoff(event.target.value as ObservationDraft['physicalPlayHandoff']); }}>{(['not-recorded', 'offered', 'ignored', 'voluntarily-joined'] as const).map((value) => <option value={value} key={value}>{playHandoffLabel(value)}</option>)}</select></label><label>Optional safety event<input disabled={pending} maxLength={observationTextMaxLength} value={safetyEvent} onChange={(event) => { setSafetyEvent(event.target.value); }} /></label></div>{safetyEvent.length >= observationTextMaxLength ? <p className="touch-summary" role="status">The safety event has reached the {observationTextMaxLength.toLocaleString('en-US')}-character limit.</p> : null}
    <fieldset className="behavior-list" disabled={pending}><legend>Choose only what you saw</legend>{observationBehaviors.map((behavior) => <label key={behavior}><input type="checkbox" checked={selected.includes(behavior)} onChange={() => { toggle(behavior); }} /><span>{behavior}</span></label>)}</fieldset><label className="raw-note">Your note<textarea disabled={pending} maxLength={observationTextMaxLength} value={rawNote} onChange={(event) => { setRawNote(event.target.value); }} placeholder="What did you observe? “Did nothing” and “walked away” count too." /></label>{rawNote.length >= observationTextMaxLength ? <p className="touch-summary" role="status">This note has reached the {observationTextMaxLength.toLocaleString('en-US')}-character limit.</p> : null}<p className="touch-summary">Touches the scene answered: {touchTimestamps.length}. Touches during a calm pause or in the finale, and taps elsewhere, are not counted.</p>{error ? <p className="import-status" role="alert">{error}</p> : null}{confirmingDiscard ? <span className="delete-confirm" role="group" aria-label="Confirm discarding this observation"><span>This session will not be recorded, and it cannot be recorded later.</span><button autoFocus type="button" onClick={keepEditing}>Keep editing</button><button type="button" onClick={onClose}>Discard observation</button></span> : <div className="modal-actions"><button className="text-button" type="button" disabled={pending} onClick={() => { setConfirmingDiscard(true); }}>Finish without saving</button><button className="primary-button" type="button" disabled={pending} onClick={() => { setPending(true); setError(''); void onSave({ endReason, vocabulary: selected, ...(safetyEvent ? { safetyEvent } : {}), physicalPlayHandoff, rawNote }).catch((reason: unknown) => { setError(reason instanceof LocalDataCapacityError ? `${reason.message} Your draft remains here; shorten the note or keep a copy before closing it to manage local records.` : 'Observation was not saved. Your review remains open so you can try again.'); setPending(false); }); }}>{pending ? 'Saving…' : 'Save observation'}</button></div>}
  </section></div>;
}
