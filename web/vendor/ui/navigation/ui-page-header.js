// @ts-check
// The top of a page: the way back up when there is one, the title (or the
// children, for an icon and an editable name) and the page's actions
// (slot="actions"). slot="description" says what the page is for. The page
// sets the space below.
import { Component, define, html, when } from '@ostack/core/reactive/index.js';

export class UiPageHeader extends Component {
  static props = {
    title: '',
    /** @type {{ label: string, to: string } | null} */
    parent: null,
  };

  setup() {
    this.classList.add('block');
    return html`<header>
      ${when(
        this.props.parent,
        () => html`<nav class="mb-1 flex items-center gap-2 text-sm text-subtle" aria-label="Breadcrumb">
          <a href=${() => this.props.parent()?.to} class="hover:underline">${() => this.props.parent()?.label}</a
          ><span>/</span>
        </nav>`,
      )}
      <div class="flex min-h-8 items-center gap-2">
        ${this.hasSlot() ? this.slot() : html`<h1 class="page-title">${this.props.title}</h1>`}
        ${this.hasSlot('actions')
          ? html`<div class="ml-auto flex items-center gap-2">${this.slot('actions')}</div>`
          : null}
      </div>
      ${this.hasSlot('description')
        ? html`<p class="mt-1 max-w-2xl text-sm text-subtle">${this.slot('description')}</p>`
        : null}
    </header>`;
  }
}
define('ui-page-header', UiPageHeader);
