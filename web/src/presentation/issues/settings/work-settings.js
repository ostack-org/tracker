// @ts-check
// Organization settings, or one space's when `space` is given. Other contexts
// add sections before these through `.extra` and the `.section` render function.
//
//   <work-settings org="acme" space="PAY"
//     .extra=${[{ key: 'general', label: 'General' }]}
//     .section=${(key) => html`<space-general-section …>`}>
import { Component, computed, define, each, html, signal, when } from '@ostack/core/reactive/index.js';
import { useWorkSettings } from '@/application/issues/useWorkSettings.js';
import './config-list-section.js';
import './custom-fields-section.js';
import './layout-section.js';
import './workflows-section.js';

/** @typedef {{ key: string, label: string }} Section */

/** @type {Section[]} */
const own = [
  { key: 'fields', label: 'Fields and layout' },
  { key: 'types', label: 'Work types' },
  { key: 'statuses', label: 'Statuses' },
  { key: 'workflows', label: 'Workflows' },
  { key: 'priorities', label: 'Priorities' },
];

export class WorkSettings extends Component {
  static props = {
    org: '',
    space: '',
    /** @type {Section[]} */
    extra: [],
    /** @type {(key: string) => unknown} */
    section: () => null,
  };

  /**
   * Shared with the sections inside, which find it through this element.
   * @type {ReturnType<typeof useWorkSettings> | undefined}
   */
  settings;

  setup() {
    this.classList.add('block');
    const settings = (this.settings = useWorkSettings(
      () => this.props.org(),
      () => this.props.space() || undefined,
    ));
    const { canWrite, error } = settings;
    const { extra } = this.props;
    const space = () => this.props.space();
    const sections = computed(() => [...extra(), ...own]);
    const open = signal(extra.peek()[0]?.key ?? 'fields');
    const ownSection = computed(() => own.find((s) => s.key === open()));
    const scope = () => (space() ? 'space' : 'organization');

    const body = () => html`<p class="mb-5 rounded-lg bg-sunken px-4 py-3 text-sm text-subtle">
        ${() =>
          space()
            ? `This space uses the organization’s templates. What you add here applies only to ${space()}; template rows are shown for reference.`
            : 'These are the templates every space starts from. Spaces can add their own on top.'}
        ${() => (canWrite() ? '' : ` You can view these settings, but only ${scope()} admins can change them.`)}
      </p>
      ${when(error, () => html`<p class="mb-4 rounded-lg bg-danger-bg px-4 py-2.5 text-sm text-danger" role="alert">${error}</p>`)}
      ${() => {
        const k = open();
        if (k === 'fields') return html`<layout-section></layout-section><custom-fields-section></custom-fields-section>`;
        if (k === 'workflows') return html`<workflows-section></workflows-section>`;
        return html`<config-list-section .kind=${k} .heading=${ownSection.peek()?.label ?? ''}></config-list-section>`;
      }}`;

    return html`<div class="page mx-auto flex w-full max-w-5xl gap-8 max-md:flex-col">
      <aside class="w-52 shrink-0">
        ${when(() => !space(), () => html`<h1 class="page-title mb-4">Organization settings</h1>`)}
        <nav class="flex flex-col gap-0.5 max-md:flex-row max-md:overflow-x-auto" aria-label="Settings">
          ${each(
            sections,
            (s) => s.key,
            (s) => html`<button
              type="button"
              class=${() => `pill-tab text-left ${open() === s.key ? 'pill-active' : 'pill-idle'}`}
              aria-current=${() => (open() === s.key ? 'true' : null)}
              @click=${() => (open.set(s.key), error.set(''))}
            >
              ${s.label}
            </button>`,
          )}
        </nav>
      </aside>
      <div class="min-w-0 flex-1">
        ${() => (ownSection() ? body() : this.props.section()(open()))}
      </div>
    </div>`;
  }
}
define('work-settings', WorkSettings);
