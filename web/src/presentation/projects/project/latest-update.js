// @ts-check
// The newest status update, foldable. Emits update (open or closed) and view-all.
//   <latest-update .update=${u} ?open=${…}>
import { Component, computed, define, html, when } from '@ostack/core/reactive/index.js';
import { ago, dateTime } from '@/shared/lib/format.js';
import '../marks/health-badge.js';

class LatestUpdate extends Component {
  static props = { update: /** @type {import('@/domain/projects/types.js').Update | null} */ (null), open: true };

  setup() {
    this.classList.add('mb-6', 'block');
    const { update, open } = this.props;
    const u = () => /** @type {import('@/domain/projects/types.js').Update} */ (update());
    return html`<div class="mb-2 flex items-center gap-2">
        <ui-section-toggle .open=${open} @click=${() => this.emit('update', !open.peek())}>Latest update</ui-section-toggle>
        <health-badge .health=${computed(() => u().health)}></health-badge>
        <button type="button" class="link ml-auto text-sm" @click=${() => this.emit('view-all')}>View all</button>
      </div>
      ${when(
        open,
        () => html`<div class="card">
          <div class="mb-2 flex items-center gap-2 text-sm">
            <ui-avatar .person=${computed(() => u().author)} size="20"></ui-avatar><span class="text-text">${() => u().author?.display_name ?? 'Someone'}</span>
            <span class="text-subtlest" title=${() => dateTime(u().created_at)}>${() => ago(u().created_at)}</span>
          </div>
          ${when(() => !!u().body, () => html`<ui-markdown-editor .value=${computed(() => u().body)} .editable=${false}></ui-markdown-editor>`)}
        </div>`,
      )}`;
  }
}
define('latest-update', LatestUpdate);
