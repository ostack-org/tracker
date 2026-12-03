// @ts-check
// A whole row opens its item when clicked, but the row is not the control: its
// title is a real link, which a keyboard, a screen reader and "open in a new
// tab" all use. This one listener, on the document, lets a click on the rest of
// a row (marked data-row) follow that link, so no row carries a click handler a
// keyboard cannot reach.
//
//   <tr data-row> … <a class="row-link" href="…">Title</a> … </tr>

const interactive = 'a, button, input, select, textarea, label, summary, [role="button"], [role="menuitem"], [tabindex], ui-popover, status-select';

document.addEventListener('click', (e) => {
  if (e.defaultPrevented || e.button !== 0 || !(e.target instanceof Element)) return;
  const row = e.target.closest('[data-row]');
  if (!row) return;
  const inner = e.target.closest(interactive);
  if (inner && row.contains(inner) && inner !== row) return;
  // A popover's panel sits in the top layer but stays in the row's tree.
  if (e.target.closest('[popover]')) return;
  /** @type {HTMLElement | null} */ (row.querySelector('a.row-link'))?.click();
});
