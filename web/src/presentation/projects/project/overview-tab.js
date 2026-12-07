// @ts-check
// A project's description, milestones and latest update.
// Emits fold ({ key, open }) and view-updates.
//   <overview-tab .project=${p} .editor=${e} ?can-write=${…} .folds=${…}>
import { Component, computed, define, html, when } from '@ostack/core/reactive/index.js';
import '../record/description-section.js';
import './latest-update.js';
import './milestones-section.js';

class OverviewTab extends Component {
  static props = {
    project: /** @type {import('@/domain/projects/types.js').Project | null} */ (null),
    editor: /** @type {import('@/application/projects/usePlanEditor.js').PlanEditor | null} */ (null),
    canWrite: false,
    /** Whether a section is open. @type {(key: string) => boolean} */
    isOpen: () => true,
  };

  setup() {
    this.classList.add('block');
    const { project, editor, canWrite, isOpen } = this.props;
    const open = (/** @type {string} */ k) => computed(() => isOpen()(k));
    /** @param {string} key */
    const fold = (key) => (/** @type {CustomEvent<boolean>} */ e) => this.emit('fold', { key, open: e.detail });

    return html`<description-section
        .editor=${editor}
        .canWrite=${canWrite}
        hint="Add a description… Goals, scope, links"
        .open=${open('description')}
        @update=${fold('description')}
      ></description-section>
      <milestones-section
        .milestones=${computed(() => project()?.milestones ?? [])}
        .editor=${editor}
        .canWrite=${canWrite}
        .open=${open('milestones')}
        @update=${fold('milestones')}
      ></milestones-section>
      ${when(
        () => !!project()?.latest_update,
        () => html`<latest-update .update=${computed(() => project()?.latest_update)} .open=${open('update')} @update=${fold('update')} @view-all=${() => this.emit('view-updates')}></latest-update>`,
      )}`;
  }
}
define('overview-tab', OverviewTab);
