// @ts-check
// Above a timeline: expand or collapse everything, jump to today, and zoom.
// Emits today.
import { Component, computed, define, html } from '@ostack/core/reactive/index.js';
import { btn } from '@ostack/ui/index.js';
import { zooms } from '@/domain/projects/timelineScale.js';
import { useTimelineContext } from './context.js';

const options = zooms.map((z) => ({ key: z, label: z[0].toUpperCase() + z.slice(1) }));

class TimelineToolbar extends Component {
  setup() {
    this.classList.add('mb-3', 'flex', 'flex-wrap', 'items-center', 'gap-2');
    const { zoom, allOpen, toggleAll } = useTimelineContext(this).model;
    return html`<button type="button" class=${btn({ size: 'sm' })} @click=${toggleAll}>
        <ui-icon name=${() => (allOpen() ? 'chevrons-down-up' : 'chevrons-up-down')} size="14"></ui-icon>
        ${() => (allOpen() ? 'Collapse all' : 'Expand all')}
      </button>
      <button type="button" class=${btn({ size: 'sm' })} @click=${() => this.emit('today')}>Today</button>
      <ui-segmented class="ml-auto" label="Zoom" size="sm" .options=${options} .value=${zoom} @update=${(/** @type {CustomEvent} */ e) => zoom.set(e.detail)}></ui-segmented>`;
  }
}
define('timeline-toolbar', TimelineToolbar);
