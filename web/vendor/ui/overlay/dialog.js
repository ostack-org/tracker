// @ts-check
// What every modal shares: a native <dialog> shown when the element is added,
// closed with its leave transition, after which the element emits close and
// its owner removes it. Esc closes it; canClose may keep it open.

/** How long the leave transition runs (motion.css). */
const LEAVE_MS = 180;

/**
 * @param {import('@ostack/core/reactive/component.js').Component} host
 * @param {HTMLDialogElement} dialog
 * @param {() => boolean | Promise<boolean>} [canClose]
 * @returns {() => Promise<void>} close
 */
export function openDialog(host, dialog, canClose) {
  let closing = false;
  const close = async () => {
    if (closing || !dialog.open) return;
    if (canClose && !(await canClose())) return;
    closing = true;
    dialog.close();
  };
  dialog.addEventListener('cancel', (e) => {
    e.preventDefault();
    close();
  });
  // Also when the browser closes it on its own (a second Esc).
  dialog.addEventListener('close', () => {
    closing = true;
    setTimeout(() => host.emit('close'), LEAVE_MS);
  });
  // Shown once the element is in the document.
  queueMicrotask(() => dialog.isConnected && dialog.showModal());
  return close;
}
