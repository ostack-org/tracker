// @ts-check
// The parent (usually an epic) as a small tinted tag.
//   <parent-chip .parent=${{ key, title }}>
import { Component, attrs, define, html, when } from '@ostack/core/reactive/index.js';
import { colorFor } from '@ostack/ui/lib/colors.js';

export class ParentChip extends Component {
  static props = { /** @type {{ key: string, title: string } | null} */ parent: null };

  setup() {
    this.classList.add(...'inline-flex h-5 max-w-full items-center gap-1.5 rounded-full px-2 text-xs font-medium'.split(' '));
    const p = this.props.parent;
    const color = () => colorFor(p()?.key ?? '');
    attrs(this, {
      style: () => ({ background: `color-mix(in srgb, ${color()} 16%, transparent)`, color: color() }),
      title: () => (p() ? `${p()?.key} ${p()?.title}` : null),
    });
    return html`${when(
      p,
      () => html`<span class="size-1.5 shrink-0 rounded-full" style=${() => ({ background: color() })}></span
        ><span class="truncate">${() => p()?.title}</span>`,
    )}`;
  }
}
define('parent-chip', ParentChip);
