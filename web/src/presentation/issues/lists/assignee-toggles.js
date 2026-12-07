// @ts-check
// Overlapping avatars that filter by who the work is assigned to. Emits toggle
// with the person's id, or "none" for unassigned.
//   <assignee-toggles .people=${…} .unassigned=${true} .picked=${[]} @toggle=${…}>
import { Component, computed, define, each, html } from '@ostack/core/reactive/index.js';

export class AssigneeToggles extends Component {
  static props = {
    /** @type {import('@ostack/ui/lib/person.js').Person[]} */
    people: [],
    unassigned: false,
    /** @type {string[]} */
    picked: [],
  };

  setup() {
    this.classList.add('flex', 'items-center', 'pl-1');
    const { people, unassigned, picked } = this.props;
    const choices = computed(() => [
      ...people()
        .slice(0, 6)
        .map((p) => ({ id: p.id, title: p.display_name, person: /** @type {import('@ostack/ui/lib/person.js').Person | null} */ (p) })),
      ...(unassigned() ? [{ id: 'none', title: 'Unassigned', person: null }] : []),
    ]);

    return html`${each(
      choices,
      (c) => c.id,
      (c) =>
        html`<button
          type="button"
          class=${() =>
            `-ml-1 cursor-pointer rounded-full bg-surface transition first:ml-0 hover:z-10 hover:-translate-y-0.5 ${
              picked().includes(c.id) ? 'z-10 ring-2 ring-brand' : 'ring-2 ring-surface'
            }`}
          title=${c.title}
          aria-pressed=${() => String(picked().includes(c.id))}
          @click=${() => this.emit('toggle', c.id)}
        >
          <ui-avatar .person=${c.person} size="30"></ui-avatar>
        </button>`,
    )}`;
  }
}
define('assignee-toggles', AssigneeToggles);
