// @ts-check
// A path no route matches.
import { Component, define, html } from '@ostack/core/reactive/index.js';
import { btn } from '@ostack/ui/index.js';

class NotFoundPage extends Component {
  setup() {
    this.classList.add('flex', 'min-h-full', 'items-center', 'justify-center', 'p-6');
    return html`<div class="max-w-sm text-center">
      <h1 class="page-title mb-2">Page not found</h1>
      <p class="mb-5 text-sm text-subtle">Nothing lives at this address. It may have moved, or the link is mistyped.</p>
      <a href="/" class=${btn({ variant: 'primary' })}>Go home</a>
    </div>`;
  }
}
define('not-found-page', NotFoundPage);
