// @ts-check
// The sticky column headings: months or quarters over weeks or months.
import { Component, define, each, html } from '@ostack/core/reactive/index.js';
import { LEFT, useTimelineContext } from './context.js';

class TimelineHeader extends Component {
  setup() {
    this.classList.add(...'sticky top-0 z-20 flex h-14 border-b border-border bg-surface'.split(' '));
    const { headings, width, x, today, px } = useTimelineContext(this).model;
    return html`<div class="sticky left-0 z-10 flex shrink-0 items-end border-r border-border bg-surface text-xs font-medium text-subtlest" style=${{ width: `${LEFT}px` }}>
        <div class="flex-1 px-3 pb-2">Work item</div>
        <div class="w-[132px] px-3 pb-2">Status</div>
      </div>
      <div class="relative" style=${() => ({ width: `${width()}px` })}>
        ${each(
          () => headings().top,
          (h) => `t${h.left}`,
          (h) => html`<div class="absolute top-0 h-7 truncate border-l border-border px-2 pt-1.5 text-xs font-semibold text-subtle" style=${{ left: `${h.left}px`, width: `${h.width}px` }}>${h.label}</div>`,
        )}
        ${each(
          () => headings().bottom,
          (h) => `b${h.left}`,
          (h) => html`<div class="absolute top-7 h-7 truncate border-l border-t border-border px-1.5 pt-1.5 text-micro text-subtlest" style=${{ left: `${h.left}px`, width: `${h.width}px` }}>${h.label}</div>`,
        )}
        <div class="absolute bottom-0 h-2 w-px bg-brand" style=${() => ({ left: `${x(today) + px() / 2}px` })}></div>
      </div>`;
  }
}
define('timeline-header', TimelineHeader);
