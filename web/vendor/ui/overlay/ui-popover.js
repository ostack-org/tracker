// @ts-check
// A menu or panel anchored to its trigger. The panel is a popover, so it sits
// in the top layer where tables and scrolling boxes don't clip it. A click on
// the trigger toggles it; a click outside or Esc closes it.
//
//   <ui-popover align="end" width="220">
//     <button slot="trigger" class="btn">Sort</button>
//     <button class="menu-item" data-close>Newest</button>
//   </ui-popover>
//
// The panel's content is the children, or a .content render function, which
// is called with close only while it is open (so what it loads waits until
// then). A .trigger render function receives the open signal, for a trigger
// that shows the state. A click on anything marked data-close closes it; so
// does calling close() on the element. Emits open and close.
import { Component, define, html, onCleanup, signal, when } from '@ostack/core/reactive/index.js';
import { anchor } from './anchor.js';

export class UiPopover extends Component {
  static props = {
    align: /** @type {'start' | 'end'} */ ('start'),
    /** A minimum width in pixels, or 'trigger' to match the trigger. */
    width: /** @type {number | string} */ (''),
    /** @type {((open: import('@ostack/core/reactive/signals.js').Signal<boolean>) => unknown) | null} */
    trigger: null,
    /** @type {((close: () => void) => unknown) | null} */
    content: null,
  };

  open = signal(false);
  /** @type {HTMLElement | null} */
  #panel = null;
  /** @type {HTMLElement | null} */
  #trigger = null;

  /** The button or link inside the trigger that a keyboard reaches. @returns {HTMLElement | null} */
  #control() {
    return /** @type {HTMLElement | null} */ (this.#trigger?.querySelector('button, [href], [tabindex]') ?? null);
  }

  /** What a keyboard can act on inside the panel. @returns {HTMLElement[]} */
  #items() {
    const sel = 'button:not(:disabled), a[href], input:not([type="hidden"]):not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex="0"]';
    return /** @type {HTMLElement[]} */ ([...(this.#panel?.querySelectorAll(sel) ?? [])]);
  }

  setup() {
    this.classList.add('inline-flex', 'max-w-full');
    const place = () => this.#place();
    /** @param {Event} e */
    const outside = (e) => {
      const t = /** @type {Node} */ (e.target);
      if (!this.#trigger?.contains(t) && !this.#panel?.contains(t)) this.close();
    };
    /** @param {KeyboardEvent} e */
    const escape = (e) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      e.preventDefault();
      this.close();
    };
    /** Arrow keys move through the panel's items; ArrowDown on the trigger opens it. @param {KeyboardEvent} e */
    const arrows = (e) => {
      const t = e.target instanceof HTMLElement ? e.target : null;
      // Fields keep their own arrow keys: a select picks, a textarea moves its caret,
      // and a text input only hands over on Up and Down.
      const field = t?.matches('select, textarea') || (t?.matches('input') && !(e.key === 'ArrowDown' || e.key === 'ArrowUp'));
      if (!this.open.peek()) {
        if (e.key === 'ArrowDown' && this.#trigger?.contains(/** @type {Node} */ (e.target))) {
          e.preventDefault();
          this.show();
        }
        return;
      }
      if (field) return;
      const items = this.#items();
      const at = items.indexOf(/** @type {HTMLElement} */ (document.activeElement));
      const to = { ArrowDown: at + 1, ArrowUp: at - 1, Home: 0, End: items.length - 1 }[e.key];
      if (to === undefined || !items.length) return;
      e.preventDefault();
      items[(to + items.length) % items.length].focus();
    };
    const stop = () => {
      document.removeEventListener('mousedown', outside, true);
      document.removeEventListener('keydown', escape, true);
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
    };
    this.addEventListener('keydown', arrows);
    this.addEventListener('open', (e) => {
      if (e.target !== this) return;
      document.addEventListener('mousedown', outside, true);
      document.addEventListener('keydown', escape, true);
      window.addEventListener('resize', place);
      window.addEventListener('scroll', place, true);
    });
    this.addEventListener('close', (e) => e.target === this && stop());
    onCleanup(stop);

    const trigger = this.props.trigger.peek();
    const content = this.props.content.peek();
    const close = () => this.close();
    return html`<span
        class="inline-flex max-w-full"
        ref=${(/** @type {HTMLElement} */ el) => {
          this.#trigger = el;
          // Tell assistive technology the trigger opens something, and whether it is open.
          queueMicrotask(() => {
            // The click belongs on the button itself, not on a wrapper a keyboard cannot reach.
            const control = this.#control();
            control?.addEventListener('click', () => this.toggle());
            control?.setAttribute('aria-haspopup', 'true');
            control?.setAttribute('aria-expanded', 'false');
          });
        }}
>${trigger ? trigger(this.open) : this.slot('trigger')}</span
      ><div
        popover="manual"
        class="menu"
        ref=${(/** @type {HTMLElement} */ el) => (this.#panel = el)}
        @click=${(/** @type {Event} */ e) => {
          e.stopPropagation();
          if (e.target instanceof Element && e.target.closest('[data-close]')) this.close();
        }}
      >
        ${content ? when(this.open, () => content(close)) : this.slot()}
      </div>`;
  }

  show() {
    if (this.open.peek() || !this.#panel) return;
    this.open.set(true);
    this.#panel.showPopover();
    this.#control()?.setAttribute('aria-expanded', 'true');
    this.emit('open');
    this.#place();
    requestAnimationFrame(() => {
      this.#place();
      // A keyboard user starts inside the panel, unless something there already took focus.
      if (!this.#panel?.contains(document.activeElement)) this.#items()[0]?.focus();
    });
  }

  close() {
    if (!this.open.peek()) return;
    const hadFocus = !!this.#panel?.contains(document.activeElement);
    this.open.set(false);
    this.#panel?.hidePopover();
    this.#control()?.setAttribute('aria-expanded', 'false');
    // Focus returns to the trigger, so a keyboard user is not dropped at the top of the page.
    if (hadFocus) this.#control()?.focus();
    this.emit('close');
  }

  toggle() {
    if (this.open.peek()) this.close();
    else this.show();
  }

  #place() {
    const panel = this.#panel;
    if (!panel || !this.#trigger || !this.open.peek()) return;
    const w = this.props.width.peek();
    const p = anchor(
      this.#trigger.getBoundingClientRect(),
      { width: panel.offsetWidth, height: panel.offsetHeight },
      { align: this.props.align.peek(), width: w === 'trigger' ? w : Number(w) || undefined },
      { width: window.innerWidth, height: window.innerHeight },
    );
    Object.assign(panel.style, {
      top: `${p.top}px`,
      left: `${p.left}px`,
      minWidth: `${p.minWidth}px`,
      maxHeight: `${p.maxHeight}px`,
    });
  }
}
define('ui-popover', UiPopover);
