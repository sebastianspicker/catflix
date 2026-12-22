import { useLayoutEffect, useRef, useState } from 'react';
import type { PlayerControlHandlers } from './Player.types';
import { DOUBLE_TAP_MS } from './doubleTap';

type ContactReminderProps = Pick<PlayerControlHandlers, 'onFinish' | 'onPauseAndObserve' | 'onDismissReminder'>;

/**
 * Lies over the owner bar while it is shown. The scene keeps its size and place, so no button ever
 * appears where the cat is tapping.
 */
export const ContactReminder = ({ onFinish, onPauseAndObserve, onDismissReminder }: ContactReminderProps) => {
  const reminderRef = useRef<HTMLDivElement>(null);
  const [shownAt] = useState(() => performance.now());
  // The owner may be reaching for a control that was here a moment ago.
  const deliberately = (action: () => void) => () => { if (performance.now() - shownAt >= DOUBLE_TAP_MS) action(); };
  useLayoutEffect(() => {
    const reminder = reminderRef.current, rail = reminder?.parentElement, player = reminder?.closest('main');
    if (!rail?.contains(document.activeElement)) return;
    reminder?.focus({ preventScroll: true });
    return () => { player?.focus({ preventScroll: true }); };
  }, []);
  return <div ref={reminderRef} className="contact-reminder" tabIndex={-1} role="group" aria-label="Safety cap">
    <p role="status">Safety cap: after 3 contacts within 20 seconds, the scene rests for 10–12 seconds.</p>
    <div><button type="button" onClick={deliberately(onPauseAndObserve)}>Pause and observe</button><button type="button" onClick={deliberately(() => { onFinish(false); })}>End session</button><button type="button" onClick={deliberately(() => { onFinish(true); })}>End and offer play</button><button type="button" onClick={deliberately(onDismissReminder)}>Continue quietly</button></div>
  </div>;
};
