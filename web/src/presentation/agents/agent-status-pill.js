// @ts-check
// An agent run's status as a small rounded pill with a dot, tinted by how much
// it asks of people: working pulses, waiting stands out, failure reads as danger.
//   <agent-status-pill .run=${run} short small>
import { Component, computed, define, html } from '@ostack/core/reactive/index.js';
import { describeStatus } from '@/domain/agents/index.js';

class AgentStatusPill extends Component {
  static props = {
    run: /** @type {import('@/domain/agents/run.js').AgentRun | null} */ (null),
    short: false,
    small: false,
  };

  setup() {
    const { run, short, small } = this.props;
    const status = computed(() => (run() ? describeStatus(/** @type {any} */ (run())) : null));
    this.classList.add('contents');
    return html`<span class=${() => `agent-pill ${small() ? 'agent-pill-sm' : ''}`} data-look=${() => status()?.look ?? 'quiet'}
      ><span class="agent-dot"></span>${() => (short() ? status()?.short : status()?.label)}</span
    >`;
  }
}
define('agent-status-pill', AgentStatusPill);
