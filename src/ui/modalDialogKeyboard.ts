const focusableSelector = [
  'button:not(:disabled)',
  'input:not(:disabled)',
  'select:not(:disabled)',
  'textarea:not(:disabled)',
  'a[href]',
  'summary',
  '[tabindex]',
].map((selector) => `${selector}:not([tabindex="-1"])`).join(',');

export function focusModal(dialog: HTMLElement): void {
  const preferredFocus = dialog.querySelector<HTMLElement>('[data-autofocus]');
  const firstControl = dialog.querySelector<HTMLElement>(focusableSelector);
  (preferredFocus ?? firstControl ?? dialog).focus({ preventScroll: true });
}

export function createModalKeyDownHandler(dialog: HTMLElement, onClose: () => void): (event: KeyboardEvent) => void {
  return (event) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      onClose();
      return;
    }
    if (event.key !== 'Tab') return;
    const target = tabTarget(visibleControls(dialog), document.activeElement, event.shiftKey);
    if (target === undefined) return;
    event.preventDefault();
    (target ?? dialog).focus();
  };
}

/**
 * Where Tab must go to stay inside a dialog: undefined lets the browser move on, null means the
 * dialog itself. Focus that is on none of the controls (the dialog, or the page behind it) is
 * brought back in.
 */
export function tabTarget<T>(controls: readonly T[], active: unknown, backwards: boolean): T | null | undefined {
  const first = controls[0], last = controls.at(-1);
  if (first === undefined || last === undefined) return null;
  const position = controls.indexOf(active as T);
  if (backwards) return position <= 0 ? last : undefined;
  return position < 0 || position === controls.length - 1 ? first : undefined;
}

function visibleControls(dialog: HTMLElement): HTMLElement[] {
  return [...dialog.querySelectorAll<HTMLElement>(focusableSelector)]
    .filter((control) => control.getClientRects().length > 0);
}
