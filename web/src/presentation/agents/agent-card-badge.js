// @ts-check
// A coding agent on a board card: its mark and a one-word status, compact
// enough to sit beside the assignee.
//   <agent-card-badge .run=${run}>
import { Component, computed, define, html } from '@ostack/core/reactive/index.js';
import { describeStatus } from '@/domain/agents/index.js';
import { agentKind } from '@ostack/ui/lib/agents.js';
import '@ostack/ui/index.js';
import './agent-status-pill.js';

export class AgentCardBadge extends Component {
  static props = { run: /** @type {import('@/domain/agents/run.js').AgentRun | null} */ (null) };

  setup() {
    this.classList.add('inline-flex', 'min-w-0', 'items-center', 'gap-1');
    const { run } = this.props;
    const title = computed(() => {
      const r = run();
      if (!r) return '';
      const note = r.note ? `: ${r.note}` : '';
      return `${agentKind(r.agent).name} · ${describeStatus(r).label}${note}`;
    });
    this.setAttribute('title', title.peek());
    return html`<ui-agent-mark agent=${() => run()?.agent ?? ''} size="16"></ui-agent-mark
      ><agent-status-pill .run=${run} short small></agent-status-pill>`;
  }
}
define('agent-card-badge', AgentCardBadge);
