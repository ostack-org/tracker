// @ts-check
// The page a section shows before it has anything in it: what it is for, a few
// points about it and the actions to start (the children), beside the
// northern lights.
import { Component, define, html } from '@ostack/core/reactive/index.js';
import '../brand/ui-ambient.js';
import { featureList } from './feature-list.js';

export class UiWelcome extends Component {
  static props = {
    /** Small label above the title, usually the section's name. */
    eyebrow: '',
    title: '',
    description: '',
    /** @type {import('./feature.js').Feature[]} */
    points: [],
  };

  setup() {
    this.classList.add('flex', 'h-full', 'min-h-full');
    return html`<section class="flex flex-1 items-center overflow-y-auto px-12 py-16 max-md:px-6 lg:px-20">
        <div class="welcome-body">
          <p class="eyebrow mb-3 text-link">${this.props.eyebrow}</p>
          <h1 class="display-title">${this.props.title}</h1>
          <p class="mt-4 text-lead leading-relaxed text-pretty text-subtle">${this.props.description}</p>
          ${() => (this.props.points().length ? featureList(this.props.points(), { class: 'mt-6' }) : null)}
          ${this.hasSlot() ? html`<div class="mt-8 flex flex-wrap items-center gap-3">${this.slot()}</div>` : null}
        </div>
      </section>
      <ui-ambient class="welcome-aside shrink-0 border-l border-border max-md:hidden"></ui-ambient>`;
  }
}
define('ui-welcome', UiWelcome);
