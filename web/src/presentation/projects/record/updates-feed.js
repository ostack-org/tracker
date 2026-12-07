// @ts-check
// Status updates. The latest sets the project's or initiative's health.
//   <updates-feed org="acme" kind="projects" id="…" ?can-write=${…}>
import { Component, define, each, html, when } from '@ostack/core/reactive/index.js';
import { askToConfirm, btn } from '@ostack/ui/index.js';
import { ago, dateTime } from '@/shared/lib/format.js';
import { useUpdateFeed } from '@/application/projects/useUpdateFeed.js';
import '../marks/health-badge.js';
import './update-composer.js';

class UpdatesFeed extends Component {
  static props = { org: '', kind: /** @type {import('@/domain/projects/types.js').PlanKind} */ ('projects'), id: '', canWrite: false };

  setup() {
    this.classList.add('block');
    const { org, kind, id, canWrite } = this.props;
    const feed = useUpdateFeed(() => org(), kind.peek(), () => id());
    /** @param {string} update */
    async function remove(update) {
      if (await askToConfirm({ title: 'Delete this update?', action: 'Delete', danger: true })) feed.remove(update);
    }
    /** @param {import('@/domain/projects/types.js').Update} u */
    const item = (u) => html`<li class="card group">
      <div class="mb-2 flex items-center gap-2 text-sm">
        <health-badge .health=${u.health}></health-badge>
        <span class="text-subtlest">·</span>
        <ui-avatar .person=${u.author} size="20"></ui-avatar><span class="text-text">${u.author?.display_name ?? 'Someone'}</span>
        <span class="text-subtlest" title=${dateTime(u.created_at)}>${ago(u.created_at)}</span>
        ${u.can_delete
          ? html`<button type="button" class=${`${btn({ variant: 'subtle', size: 'sm', icon: true })} ml-auto text-subtle opacity-0 focus:opacity-100 group-hover:opacity-100`} aria-label="Delete update" @click=${() => remove(u.id)}>
              <ui-icon name="trash2" size="14"></ui-icon>
            </button>`
          : ''}
      </div>
      ${u.body ? html`<ui-markdown-editor .value=${u.body} .editable=${false}></ui-markdown-editor>` : ''}
    </li>`;

    return html`${when(canWrite, () => html`<update-composer .feed=${feed}></update-composer>`)}
      ${when(() => !!feed.updates.data() && !feed.updates.data()?.length, () => html`<p class="empty">No updates yet.</p>`)}
      <ol class="space-y-4">${each(() => feed.updates.data() ?? [], (u) => u.id, item)}</ol>`;
  }
}
define('updates-feed', UpdatesFeed);
