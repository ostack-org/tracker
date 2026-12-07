// @ts-check
// An issue's agent and its status, as rows of the issue's details. Only the
// agent reports its status; people see it.
//   <agent-run-properties org="acme" issue-key="PAY-1">
import { Component, computed, define, html, when } from '@ostack/core/reactive/index.js';
import { useAgentRun } from '@/application/agents/index.js';
import { agentKind } from '@ostack/ui/lib/agents.js';
import { ago, dateTime } from '@/shared/lib/format.js';
import '@ostack/ui/index.js';
import './agent-status-pill.js';

export class AgentRunProperties extends Component {
  static props = { org: '', issueKey: '' };

  setup() {
    this.classList.add('contents');
    const { run } = useAgentRun(this.props.org, this.props.issueKey);
    const seen = computed(() => run()?.finished_at ?? run()?.seen_at ?? '');
    return html`${when(
      run,
      () => html`<ui-property label="Agent">
          <div class="flex min-w-0 items-center gap-2 py-1">
            <ui-agent-mark agent=${() => run()?.agent ?? ''} size="18"></ui-agent-mark>
            <span class="truncate">${() => (run() ? agentKind(/** @type {any} */ (run()).agent).name : '')}</span>
          </div>
        </ui-property>
        <ui-property label="Agent status">
          <div class="min-w-0 py-1">
            <div class="flex items-center gap-2">
              <agent-status-pill .run=${run}></agent-status-pill>
              <span class="text-xs text-subtlest" title=${() => dateTime(seen())}>${() => ago(seen())}</span>
            </div>
            ${when(
              () => run()?.note,
              () => html`<p class="mt-1.5 break-words text-compact leading-5 text-subtle">${() => run()?.note}</p>`,
            )}
          </div>
        </ui-property>`,
    )}`;
  }
}
define('agent-run-properties', AgentRunProperties);
