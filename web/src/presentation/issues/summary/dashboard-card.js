// @ts-check
// A titled card of the space summary; its children are the chart.
//   <dashboard-card title="Status overview" hint="…">…</dashboard-card>
import { Component, define, html } from '@ostack/core/reactive/index.js';

export class DashboardCard extends Component {
  static props = { title: '', hint: '' };

  setup() {
    this.classList.add('card', 'block');
    return html`<h2 class="section-title">${this.props.title}</h2>
      <p class="mb-4 text-sm text-subtle">${this.props.hint}</p>
      ${this.slot()}`;
  }
}
define('dashboard-card', DashboardCard);
