// @ts-check
// A row in a menu: a button, or a link when given href. selected highlights it;
// check also marks it with a tick. Values may be signals or getters.
//
//   ${menuItem({ selected: () => sort() === 'new', check: true, onClick: … }, 'Newest')}
import { html } from '@ostack/core/reactive/index.js';
import '../icons/ui-icon.js';

/**
 * @typedef {boolean | (() => boolean)} Flag
 * @param {{ selected?: Flag, check?: boolean, danger?: boolean, href?: string, close?: boolean, onClick?: (e: MouseEvent) => void }} options
 *   close marks it data-close, so it closes the popover it is in
 * @param {unknown} content
 */
export function menuItem({ selected, check, danger, href, close, onClick }, content) {
  const on = typeof selected === 'function' ? selected : () => selected;
  const cls = danger ? 'menu-item text-danger' : 'menu-item';
  const aria = selected === undefined ? null : () => String(!!on());
  const tick = check ? () => (on() ? html`<ui-icon name="check" size="16"></ui-icon>` : null) : null;
  return href
    ? html`<a href=${href} class=${cls} aria-selected=${aria} ?data-close=${!!close} @click=${onClick ?? null}
        >${content}${tick}</a
      >`
    : html`<button type="button" class=${cls} aria-selected=${aria} ?data-close=${!!close} @click=${onClick ?? null}>
        ${content}${tick}
      </button>`;
}
