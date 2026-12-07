// @ts-check
// One initiative, laid out like a work item: its projects as a list or on a
// timeline, updates, and a Details panel on the right.
import { Component, computed, define, html, signal, when } from '@ostack/core/reactive/index.js';
import { navigate } from '@ostack/core/router/index.js';
import { askToConfirm } from '@ostack/ui/index.js';
import { useCollapse } from '@/shared/composables/collapse.js';
import { errorMessage } from '@/shared/domain/errors.js';
import { useOrgRole } from '@/application/identity/index.js';
import { useInitiative } from '@/application/projects/queries.js';
import { usePlanEditor } from '@/application/projects/usePlanEditor.js';
import { percent } from '@/domain/projects/plan.js';
import { useQueryTab } from '../use-query-tab.js';
import '../plan-form-dialog.js';
import '../record/date-property.js';
import '../record/description-section.js';
import '../record/icon-property.js';
import '../record/person-property.js';
import '../record/plan-header.js';
import '../record/plan-sidebar.js';
import '../record/summary-property.js';
import '../record/updates-feed.js';
import './projects-tab.js';

class InitiativeView extends Component {
  static props = { org: '', id: '' };

  setup() {
    this.classList.add('block', 'h-full');
    const { org, id } = this.props;
    const initiative = useInitiative(org, id);
    const n = computed(() => initiative.data());
    const { canWrite } = useOrgRole(org);
    const editor = usePlanEditor('initiatives', () => org(), () => id(), () => n());
    const { tab, set: setTab } = useQueryTab(['projects', 'updates']);
    const tabs = computed(() => [
      { key: 'projects', label: 'Projects', icon: 'box', count: n()?.projects?.length ?? 0 },
      { key: 'updates', label: 'Updates', icon: 'message-square' },
    ]);
    const view = signal('timeline');
    const sections = useCollapse({ description: true });
    const panels = useCollapse({ details: true, progress: true });
    const panelState = computed(() => ({ details: panels.open('details'), progress: panels.open('progress') }));
    const creating = signal(false);
    const record = () => /** @type {import('@/domain/projects/types.js').Initiative} */ (n());
    /** @param {string} key */
    const saves = (key) => (/** @type {CustomEvent} */ e) => editor.save({ [key]: e.detail });

    async function remove() {
      const sure = await askToConfirm({ title: `Delete the initiative “${n.peek()?.name}”?`, message: 'Its projects stay.', action: 'Delete', danger: true });
      if (!sure) return;
      await editor.remove();
      navigate(`/${org.peek()}/initiatives`, { replace: true });
    }

    return html`${when(
      initiative.error,
      () => html`<div class="p-10 text-center text-subtle">${() => errorMessage(initiative.error())}</div>`,
      () =>
        when(
          n,
          () => html`<ui-detail-layout>
            <plan-header .parent=${computed(() => ({ label: 'Initiatives', to: `/${org()}/initiatives` }))} .record=${n} label="Initiative name" .editor=${editor} .canWrite=${canWrite}></plan-header>
            <description-section
              class="mt-4"
              .editor=${editor}
              .canWrite=${canWrite}
              hint="Add a description… Why this matters and how you will know it worked"
              .open=${computed(() => sections.open('description'))}
              @update=${(/** @type {CustomEvent} */ e) => sections.set('description', e.detail)}
            ></description-section>
            <ui-tabs class="mb-4" .tabs=${tabs} .value=${tab} @update=${(/** @type {CustomEvent} */ e) => setTab(e.detail)}></ui-tabs>
            ${when(editor.error, () => html`<p class="mb-3 error-text" role="alert">${editor.error}</p>`)}
            ${() =>
              tab() === 'projects'
                ? html`<projects-tab
                    org=${org.peek()}
                    .initiative=${n}
                    .editor=${editor}
                    .canWrite=${canWrite}
                    .view=${view}
                    @view=${(/** @type {CustomEvent} */ e) => view.set(e.detail)}
                    @create=${() => creating.set(true)}
                  ></projects-tab>`
                : html`<updates-feed org=${org.peek()} kind="initiatives" id=${id.peek()} .canWrite=${canWrite}></updates-feed>`}
            <div slot="aside">
              <plan-sidebar
                .open=${panelState}
                .record=${n}
                kind="initiative"
                .canWrite=${canWrite}
                @status=${(/** @type {CustomEvent} */ e) => editor.save({ status: e.detail })}
                @update=${() => setTab('updates')}
                @remove=${remove}
                @fold=${(/** @type {CustomEvent} */ e) => panels.set(e.detail.key, e.detail.open)}
              >
                <ui-property-list slot="details">
                  <person-property label="Owner" org=${org.peek()} .person=${computed(() => record().owner)} .editable=${canWrite} @pick=${saves('owner_id')}></person-property>
                  <date-property label="Target date" .value=${computed(() => record().target_date)} .editable=${canWrite} @change=${saves('target_date')}></date-property>
                  <summary-property .editor=${editor} .editable=${canWrite}></summary-property>
                  <icon-property icon=${() => record().icon} color=${() => record().color} .editable=${canWrite} @change=${(/** @type {CustomEvent} */ e) => editor.save(e.detail)}></icon-property>
                </ui-property-list>
                <span slot="progress"
                  >${() => record().progress.done} of ${() => record().progress.total} work items done across ${() => record().project_count} ${() => (record().project_count === 1 ? 'project' : 'projects')} · ${() => percent(record().progress)}%</span
                >
              </plan-sidebar>
            </div>
            <div slot="dialogs">
              ${when(creating, () => html`<plan-form-dialog org=${org.peek()} kind="project" initiative=${id.peek()} @close=${() => creating.set(false)}></plan-form-dialog>`)}
            </div>
          </ui-detail-layout>`,
        ),
    )}`;
  }
}
define('initiative-view', InitiativeView);
