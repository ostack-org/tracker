// @ts-check
// Breadcrumb, mark and the name edited in place.
//   <plan-header .parent=${{label, to}} .record=${r} label="Project name" .editor=${e} ?can-write=${…}>
import { Component, computed, define, html } from '@ostack/core/reactive/index.js';
import '../marks/plan-icon.js';

class PlanHeader extends Component {
  static props = {
    parent: /** @type {{ label: string, to: string } | null} */ (null),
    record: /** @type {{ name: string, icon: string, color: string } | null} */ (null),
    label: '',
    editor: /** @type {import('@/application/projects/usePlanEditor.js').PlanEditor | null} */ (null),
    canWrite: false,
  };

  setup() {
    this.classList.add('block');
    const { name, saveName } = /** @type {NonNullable<ReturnType<typeof this.props.editor.peek>>} */ (this.props.editor.peek());
    const { parent, record, label, canWrite } = this.props;
    return html`<ui-page-header .parent=${parent}>
      <plan-icon icon=${() => record()?.icon} color=${() => record()?.color} size="24"></plan-icon>
      <ui-editable-title
        .value=${name}
        .original=${computed(() => record()?.name ?? '')}
        .label=${label}
        .readonly=${computed(() => !canWrite())}
        .maxlength=${100}
        @update=${(/** @type {CustomEvent<string>} */ e) => name.set(e.detail)}
        @commit=${saveName}
      ></ui-editable-title>
    </ui-page-header>`;
  }
}
define('plan-header', PlanHeader);
