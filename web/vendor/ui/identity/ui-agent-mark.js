// @ts-check
// A coding agent's mark, in place of a person's avatar: Claude's logo
// (public/claude-color.svg) for Claude Code, a bot for the others.
import { Component, define, html } from '@ostack/core/reactive/index.js';
import { agentKind } from '../lib/agents.js';
import '../icons/ui-icon.js';

export class UiAgentMark extends Component {
  static props = { agent: '', size: 20 };

  setup() {
    this.classList.add('inline-flex', 'shrink-0');
    return html`${() => {
      const agent = this.props.agent();
      const size = this.props.size();
      const { name } = agentKind(agent);
      return agent === 'claude_code'
        ? html`<img
            src="/claude-color.svg"
            alt=${name}
            title=${name}
            width=${size}
            height=${size}
            class="shrink-0 select-none"
            draggable="false"
          />`
        : html`<ui-icon name="bot" size=${size} class="text-agent" role="img" aria-label=${name}></ui-icon>`;
    }}`;
  }
}
define('ui-agent-mark', UiAgentMark);
