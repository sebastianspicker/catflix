import { useEffect, useRef } from 'react';
import { createModalKeyDownHandler, focusModal } from './modalDialogKeyboard';

export function useModalDialog<T extends HTMLElement>(onClose: () => void, isOpen = true) {
  const dialogRef = useRef<T>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    if (!isOpen) return;
    const dialog = dialogRef.current;
    if (!dialog) return;

    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const previousOverflow = document.documentElement.style.overflow;
    document.documentElement.style.overflow = 'hidden';
    const release = disablePageBehind(dialog);

    focusModal(dialog);
    const handleKeyDown = createModalKeyDownHandler(dialog, () => { closeRef.current(); });

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.documentElement.style.overflow = previousOverflow;
      release();
      returnFocus(previousFocus);
    };
  }, [isOpen]);

  return dialogRef;
}

/** Everything beside the dialog, up to the page root, takes neither focus nor clicks while it is open. */
function disablePageBehind(dialog: HTMLElement): () => void {
  const disabled: HTMLElement[] = [];
  for (let element: HTMLElement | null = dialog; element && element !== document.body; element = element.parentElement) {
    for (const sibling of element.parentElement?.children ?? []) {
      // An alert about unsaved data stays usable above any dialog.
      if (sibling === element || !(sibling instanceof HTMLElement) || sibling.inert || sibling.getAttribute('role') === 'alert') continue;
      sibling.inert = true;
      disabled.push(sibling);
    }
  }
  return () => { disabled.forEach((element) => { element.inert = false; }); };
}

/** Back to the control that opened the dialog, or to the page's main part if that is gone. */
export function returnFocus(previous: HTMLElement | null): void {
  if (previous?.isConnected && previous !== document.body) { previous.focus({ preventScroll: true }); return; }
  // The next screen or dialog may still be mounting and will then take the focus itself.
  setTimeout(() => {
    if (document.activeElement !== document.body) return;
    const main = document.querySelector<HTMLElement>('main');
    if (!main) return;
    main.tabIndex = -1;
    main.focus({ preventScroll: true });
  }, 0);
}
