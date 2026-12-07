// @ts-check
import { Component, computed, define, html } from '@ostack/core/reactive/index.js';
import { shareByType } from '@/domain/issues/summary.js';
import '../marks/type-icon.js';
import './dashboard-card.js';
import './share-bars.js';

class TypesOfWork extends Component {
  static props = { /** @type {import('@/domain/issues/types.js').Card[]} */ cards: [] };

  setup() {
    this.classList.add('contents');
    const types = computed(() => shareByType(this.props.cards()));
    const label = (/** @type {{ key: string }} */ row) =>
      html`<span class="flex items-center gap-2 text-text"><type-icon type=${row.key}></type-icon> ${row.key}</span>`;
    return html`<dashboard-card title="Types of work" hint="Get a breakdown of work items by their types.">
      <share-bars
        class="grid-cols-[minmax(0,140px)_1fr]"
        .rows=${types}
        heading="Type"
        bar-heading="Distribution"
        color="var(--brand)"
        .label=${label}
      ></share-bars>
    </dashboard-card>`;
  }
}
define('types-of-work', TypesOfWork);
