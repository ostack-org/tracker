// @ts-check
import { Component, computed, define, html } from '@ostack/core/reactive/index.js';
import { shareByAssignee } from '@/domain/issues/summary.js';
import '@ostack/ui/index.js';
import './dashboard-card.js';
import './share-bars.js';

class TeamWorkload extends Component {
  static props = { /** @type {import('@/domain/issues/types.js').Card[]} */ cards: [] };

  setup() {
    this.classList.add('contents');
    const workload = computed(() => shareByAssignee(this.props.cards()));
    const label = (/** @type {{ person: import('@ostack/ui/lib/person.js').Person | null }} */ row) =>
      html`<span class="flex min-w-0 items-center gap-2 text-text"
        ><ui-person-name .person=${row.person} empty-class=""></ui-person-name
      ></span>`;
    return html`<dashboard-card title="Team workload" hint="Monitor the capacity of your team.">
      <share-bars
        class="grid-cols-[minmax(0,180px)_1fr]"
        .rows=${workload}
        heading="Assignee"
        bar-heading="Work distribution"
        color="var(--brand-2)"
        .label=${label}
      ></share-bars>
    </dashboard-card>`;
  }
}
define('team-workload', TeamWorkload);
