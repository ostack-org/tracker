// @ts-check
// The initiatives a project belongs to, edited as a checklist.
//   <initiatives-property org="acme" .project=${p} .editor=${e} ?editable=${…}>
import { Component, define, each, html, when } from '@ostack/core/reactive/index.js';
import { menuItem } from '@ostack/ui/index.js';
import { useInitiatives } from '@/application/projects/queries.js';
import { toggled } from '@/domain/projects/plan.js';
import '../marks/plan-icon.js';

class InitiativesProperty extends Component {
  static props = {
    org: '',
    project: /** @type {import('@/domain/projects/types.js').Project | null} */ (null),
    editor: /** @type {import('@/application/projects/usePlanEditor.js').PlanEditor | null} */ (null),
    editable: false,
  };

  setup() {
    this.classList.add('contents');
    const { org, project, editable } = this.props;
    const editor = /** @type {NonNullable<ReturnType<typeof this.props.editor.peek>>} */ (this.props.editor.peek());
    const initiatives = useInitiatives(org);
    const linked = () => project()?.initiatives ?? [];
    const isLinked = (/** @type {string} */ id) => linked().some((n) => n.id === id);
    const toggle = (/** @type {string} */ id) =>
      editor.save({ initiatives: toggled(linked().map((n) => n.id), id) });
    const none = html`<span class="text-subtle">None</span>`;

    return html`<ui-property label="Initiatives">
      ${when(
        editable,
        () => html`<ui-popover
          .width=${260}
          .trigger=${() => html`<button type="button" class="field-button flex-wrap" aria-label="Initiatives">
            ${each(linked, (n) => n.id, (n) => html`<span class="chip whitespace-nowrap"><plan-icon icon=${n.icon} color=${n.color} size="14"></plan-icon>${n.name}</span>`)}
            ${when(() => !linked().length, () => none)}
          </button>`}
          .content=${() => html`${each(
              () => initiatives.data() ?? [],
              (n) => n.id,
              (n) =>
                menuItem(
                  { selected: () => isLinked(n.id), check: true, onClick: () => toggle(n.id) },
                  html`<plan-icon icon=${n.icon} color=${n.color} size="18"></plan-icon><span class="flex-1 truncate">${n.name}</span>`,
                ),
            )}${when(() => !initiatives.data()?.length, () => html`<p class="px-3 py-1.5 text-subtlest">No initiatives yet</p>`)}`}
        ></ui-popover>`,
        () => html`<div class="flex flex-wrap gap-1 py-1.5">
          ${each(linked, (n) => n.id, (n) => html`<a href=${`/${org.peek()}/initiatives/${n.id}`} class="chip">${n.name}</a>`)}
          ${when(() => !linked().length, () => none)}
        </div>`,
      )}
    </ui-property>`;
  }
}
define('initiatives-property', InitiativesProperty);
