// @ts-check
// A block of code or a command, with a button that copies it.
import { Component, define, html, when } from '../../reactive/index.js';
import { useCopyText } from '../../composables/clipboard.js';
import '../icons/ui-icon.js';

export class UiCodeBlock extends Component {
  static props = { code: '', label: '' };

  setup() {
    this.classList.add('relative', 'block', 'rounded-lg', 'border', 'border-border', 'bg-sunken');
    const { copied, copy } = useCopyText();
    const said = () => (copied() ? 'Copied' : 'Copy');
    return html`${when(
        this.props.label,
        () => html`<div class="border-b border-border px-3 py-1.5 text-xs text-subtlest">${this.props.label}</div>`,
      )}<pre class="overflow-x-auto px-3 py-2.5 pr-12 font-mono text-xs leading-5 text-text"><code>${this.props
        .code}</code></pre>
      <button
        type="button"
        class="btn btn-subtle btn-icon btn-compact absolute right-1.5 bottom-1.5"
        aria-label=${said}
        title=${said}
        @click=${() => copy(this.props.code.peek())}
      >
        ${() =>
          copied()
            ? html`<ui-icon name="check" size="15" class="text-done-text"></ui-icon>`
            : html`<ui-icon name="copy" size="15"></ui-icon>`}
      </button>`;
  }
}
define('ui-code-block', UiCodeBlock);
