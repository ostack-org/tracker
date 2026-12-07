// @ts-check
// Work types, statuses and priorities share one list and row editor.
//   <config-list-section kind="types" heading="Work types">
import { Component, computed, define, each, html, signal, when } from '@ostack/core/reactive/index.js';
import { btn } from '@ostack/ui/index.js';
import { byLevel } from '@/domain/issues/hierarchy.js';
import { useSettings } from './context.js';
import './add-row-form.js';
import './config-row.js';

class ConfigListSection extends Component {
  static props = {
    kind: /** @type {import('@/domain/issues/types.js').ConfigKind} */ ('types'),
    heading: '',
  };

  setup() {
    const { config, canWrite, space } = useSettings(this);
    const { kind } = this.props;
    const rows = computed(
      () =>
        ({
          types: byLevel(config.data()?.issue_types ?? []),
          statuses: config.data()?.statuses ?? [],
          priorities: config.data()?.priorities ?? [],
        })[kind()],
    );
    const adding = signal(/** @type {string | null} */ (null));
    const renaming = signal('');
    const blurb = () =>
      kind() === 'types'
        ? 'The kinds of work items. Level decides what can be a parent of what.'
        : kind() === 'statuses'
          ? `New statuses join the default workflow and land on the boards of ${space() ? 'this space' : 'every space'}; adjust board columns in each board’s settings. A status in use can’t be deleted.`
          : 'How urgent a work item is, from highest to lowest.';

    return html`<section>
      <div class="mb-1 flex items-center gap-2">
        <h2 class="section-title">${this.props.heading}</h2>
        ${when(
          canWrite,
          () => html`<button type="button" class=${`${btn({ variant: 'primary', size: 'sm' })} ml-auto`} @click=${() => adding.set(kind.peek())}>
            <ui-icon name="plus" size="14"></ui-icon> Add
          </button>`,
        )}
      </div>
      <p class="mb-3 text-sm text-subtle">${blurb}</p>
      ${when(adding, () => html`<add-row-form kind=${() => adding()} @close=${() => adding.set(null)}></add-row-form>`)}
      <div class="overflow-hidden rounded-lg border border-border rows">
        ${each(
          rows,
          (r) => r.id,
          (r) => html`<config-row
            kind=${kind}
            .row=${r}
            .renaming=${computed(() => renaming() === r.id)}
            @rename=${() => renaming.set(r.id)}
            @done=${() => renaming.set('')}
          ></config-row>`,
        )}
      </div>
    </section>`;
  }
}
define('config-list-section', ConfigListSection);
