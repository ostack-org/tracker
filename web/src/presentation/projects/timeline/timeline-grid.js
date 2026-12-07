// @ts-check
// Grid lines and today, behind the rows.
import { Component, attrs, define, each, html } from '@ostack/core/reactive/index.js';
import { LEFT, useTimelineContext } from './context.js';

class TimelineGrid extends Component {
  setup() {
    this.classList.add('pointer-events-none', 'absolute', 'bottom-0', 'top-14');
    const { headings, width, x, today, px } = useTimelineContext(this).model;
    // The lines span the days, to the right of the frozen columns.
    attrs(this, { style: () => ({ left: `${LEFT}px`, width: `${width()}px` }) });
    return html`${each(
        () => headings().bottom,
        (h) => `g${h.left}`,
        (h) => html`<div class="absolute inset-y-0 border-l border-border opacity-50" style=${{ left: `${h.left}px` }}></div>`,
      )}
      <div class="absolute inset-y-0 z-[5] w-0.5 -translate-x-1/2 bg-brand" title="Today" style=${() => ({ left: `${x(today) + px() / 2}px` })}></div>`;
  }
}
define('timeline-grid', TimelineGrid);
