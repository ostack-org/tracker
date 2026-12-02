// @ts-check
// The side column, as on a work item: status and actions, then the details and
// progress panels the page fills in (slot="details", slot="progress").
// Emits status, update (post an update), remove and fold ({ key, open }).
//   <plan-sidebar .record=${r} kind="project" ?can-write=${…} .open=${{ details: true, progress: true }}>
import { Component, computed, define, html, when } from '@/shared/reactive/index.js';
import { btn, menuItem } from '@/shared/ui/index.js';
import { useCopyLink } from '@/shared/composables/clipboard.js';
import { ago, dateTime } from '@/shared/lib/format.js';
import '../marks/health-badge.js';
import '../marks/plan-progress.js';
import '../marks/plan-status.js';

class PlanSidebar extends Component {
  static props = {
    record: /** @type {{ status: string, health: import('@/domain/projects/types.js').Health | null, progress: import('@/domain/projects/types.js').Progress, created_at: string, updated_at: string, can_delete: boolean } | null} */ (null),
    kind: /** @type {'project' | 'initiative'} */ ('project'),
    canWrite: false,
    open: { details: true, progress: true },
  };

  setup() {
    this.classList.add('block');
    const { record, kind, canWrite, open } = this.props;
    const r = () => /** @type {NonNullable<ReturnType<typeof record>>} */ (record());
    const { copied, copy } = useCopyLink();
    /** @param {'details' | 'progress'} k */
    const fold = (k) => (/** @type {CustomEvent<boolean>} */ e) => this.emit('fold', { key: k, open: e.detail });

    return html`<div class="mb-4 flex items-center gap-2">
        <plan-status status=${() => r().status} kind=${kind} variant="button" .editable=${canWrite} @change=${(/** @type {CustomEvent} */ e) => this.emit('status', e.detail)}></plan-status>
        <health-badge .health=${computed(() => r().health)}></health-badge>
        <button type="button" class=${`${btn({ variant: 'subtle', icon: true })} ml-auto`} title=${() => (copied() ? 'Link copied' : 'Copy link')} aria-label="Copy link" @click=${copy}>
          <ui-icon name="link2" size="16"></ui-icon>
        </button>
        <ui-popover
          align="end"
          .width=${200}
          .trigger=${() => html`<button type="button" class=${btn({ variant: 'subtle', icon: true })} aria-label="More actions"><ui-icon name="ellipsis" size="16"></ui-icon></button>`}
          .content=${(/** @type {() => void} */ close) => html`${canWrite() ? menuItem({ onClick: () => (close(), this.emit('update')) }, 'Post an update') : ''}${menuItem(
              { onClick: () => (close(), copy()) },
              html`<ui-icon name="link2" size="16"></ui-icon> Copy link`,
            )}${r().can_delete ? menuItem({ danger: true, onClick: () => (close(), this.emit('remove')) }, html`<ui-icon name="trash2" size="16"></ui-icon> Delete`) : ''}`}
        ></ui-popover>
      </div>

      <ui-panel title="Details" .open=${computed(() => open().details)} @update=${fold('details')}><div>${this.slot('details')}</div></ui-panel>
      <ui-panel title="Progress" .open=${computed(() => open().progress)} @update=${fold('progress')}>
        <div class="px-4 py-3">
          <plan-progress .progress=${computed(() => r().progress)}></plan-progress>
          <p class="mt-2 text-xs text-subtle">${this.slot('progress')}</p>
        </div>
      </ui-panel>

      <div class="space-y-1 px-1 text-xs text-subtlest">
        <p title=${() => dateTime(r().created_at)}>Created ${() => ago(r().created_at)}</p>
        <p title=${() => dateTime(r().updated_at)}>Updated ${() => ago(r().updated_at)}</p>
      </div>`;
  }
}
define('plan-sidebar', PlanSidebar);
