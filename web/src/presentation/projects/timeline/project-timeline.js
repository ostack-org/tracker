// @ts-check
// A Gantt timeline of projects. Expanding a project loads its work items and
// nests them as in the space hierarchy: epics, then stories and tasks, then
// sub-tasks. Only projects have dates: drag a bar to move it, drag an edge to
// change one date, click an empty project row to give it dates.
//   <project-timeline org="acme" .projects=${list} .open=${ids} .editable=${true}>
import { Component, computed, define, each, effect, html, when } from '@ostack/core/reactive/index.js';
import { navigate } from '@ostack/core/router/index.js';
import { useIssueLink } from '@/shared/composables/issueLink.js';
import { errorMessage } from '@/shared/domain/errors.js';
import { useTimeline } from '@/application/projects/useTimeline.js';
import { useTimelineDates } from '@/application/projects/useTimelineDates.js';
import { LEFT } from './context.js';
import { timelineRow } from './timeline-rows.js';
import { useBarDrag } from './use-bar-drag.js';
import './timeline-grid.js';
import './timeline-header.js';
import './timeline-toolbar.js';

class ProjectTimeline extends Component {
  static props = {
    org: '',
    projects: /** @type {import('@/domain/projects/types.js').Project[]} */ ([]),
    editable: true,
    open: /** @type {string[] | undefined} */ (undefined),
  };

  /** @type {import('./context.js').TimelineContext | undefined} */
  context;

  setup() {
    this.classList.add('flex', 'min-h-0', 'flex-col');
    const { org, projects, editable, open } = this.props;
    const { openIssue } = useIssueLink();
    const dates = useTimelineDates(() => org());
    const model = useTimeline(() => org(), () => projects(), () => open(), () => dates.pending());
    const { zoom, rows, width, x, today, px } = model;
    /** @param {import('@/domain/projects/timelineRows.js').Row} row */
    const openRow = (row) => {
      if (row.kind === 'project') navigate(`/${org.peek()}/projects/${row.project.id}`);
      else openIssue(/** @type {any} */ (row.item).key);
    };
    const bars = useBarDrag({ editable: () => editable(), px: () => px(), open: openRow, dates });
    const ctx = { model, dates, bars, editable: () => editable(), openRow };
    this.context = ctx;

    /** @type {HTMLElement | undefined} */
    let scroller;
    /** @param {boolean} [smooth] */
    function scrollToToday(smooth = false) {
      const el = scroller;
      if (el) el.scrollTo({ left: Math.max(0, x(today) - (el.clientWidth - LEFT) / 3), behavior: smooth ? 'smooth' : 'auto' });
    }
    queueMicrotask(() => requestAnimationFrame(() => scrollToToday()));
    let first = true;
    effect(() => {
      zoom();
      if (first) return void (first = false);
      requestAnimationFrame(() => scrollToToday());
    });

    // Rows are keyed by id and read their data through a getter, so a bar being
    // dragged is updated in place instead of being rebuilt under the pointer.
    const byId = computed(() => new Map(rows().map((r) => [r.id, r])));
    const ids = computed(() => rows().map((r) => r.id));
    const first0 = new Map(rows.peek().map((r) => [r.id, r]));

    return html`<timeline-toolbar @today=${() => scrollToToday(true)}></timeline-toolbar>
      ${when(dates.error, () => html`<p class="mb-2 error-text" role="alert">${dates.error}</p>`)}
      <div
        ref=${(/** @type {HTMLElement} */ el) => (scroller = el)}
        class=${() => `timeline relative min-h-0 flex-1 overflow-auto rounded-lg border border-border bg-surface ${ctx.bars.drag() ? 'select-none' : ''}`}
      >
        <div class="relative" style=${() => ({ width: `${LEFT + width()}px` })}>
          <timeline-header></timeline-header>
          <timeline-grid></timeline-grid>
          ${each(
            ids,
            (id) => id,
            (id) => {
              let last = /** @type {import('@/domain/projects/timelineRows.js').Row} */ (byId.peek().get(id) ?? first0.get(id));
              const row = () => (last = byId().get(id) ?? last);
              return timelineRow(row, ctx);
            },
          )}
          ${when(() => !projects().length, () => html`<div class="empty sticky left-0" style=${{ width: `${LEFT}px` }}>No projects yet.</div>`)}
        </div>
      </div>`;
  }
}
define('project-timeline', ProjectTimeline);
