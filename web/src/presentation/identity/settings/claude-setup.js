// @ts-check
// Step-by-step instructions for connecting Claude Code, filled in with this
// server, organization and, right after creating one, the token itself.
import { Component, computed, define, html, signal } from '@ostack/core/reactive/index.js';
import { localCommands, projectConfig, remoteCommand, TOKEN_VAR, trackingHooks } from '@/domain/identity/agentSetup.js';
import { typed } from '@ostack/ui/index.js';

const methods = [
  { key: 'remote', label: 'Just me' },
  { key: 'project', label: 'Whole repo' },
  { key: 'local', label: 'tm CLI' },
];

class ClaudeSetup extends Component {
  static props = { org: '', /** @type {string | null} */ token: null };

  setup() {
    this.classList.add('block', 'space-y-4');
    const method = signal('remote');
    const space = signal('');
    const target = computed(() => ({
      origin: location.origin,
      org: this.props.org(),
      space: space(),
      token: this.props.token(),
    }));
    const exportLine = computed(() => `export ${TOKEN_VAR}=${this.props.token() ?? '<your token>'}`);
    const steps = 'list-decimal space-y-4 pl-5 text-sm text-text marker:text-subtlest';
    const code = (/** @type {string} */ s) => html`<code class="font-mono text-xs">${s}</code>`;

    const remote = () => html`<ol class=${steps}>
      <li class="space-y-2">
        <p>Add ostack tracker as an MCP server in Claude Code. Nothing to install.</p>
        <ui-code-block .code=${computed(() => remoteCommand(target()))} label="Terminal"></ui-code-block>
        ${() =>
          this.props.token()
            ? null
            : html`<p class="text-xs text-subtlest">
                Create a token above and the command fills it in, or run ${code(`export ${TOKEN_VAR}=<your token>`)}
                first.
              </p>`}
      </li>
      <li>
        <p>
          Start Claude Code and run ${code('/mcp')}: <strong>tasks</strong> should show as connected. Then ask it,
          for example, “what's assigned to me?”.
        </p>
      </li>
    </ol>`;

    const project = () => html`<ol class=${steps}>
      <li class="space-y-2">
        <p>
          Commit this as ${code('.mcp.json')} in the repository root. It holds no secret, so the whole team can
          share it.
        </p>
        <ui-code-block .code=${computed(() => projectConfig(target()))} label=".mcp.json"></ui-code-block>
      </li>
      <li class="space-y-2">
        <p>Each person creates their own token here and sets it in their shell profile:</p>
        <ui-code-block .code=${exportLine} label="~/.bashrc or ~/.zshrc"></ui-code-block>
      </li>
      <li>
        <p>
          Start Claude Code in the repository, approve the <strong>tasks</strong> server when asked, and check it
          with ${code('/mcp')}.
        </p>
      </li>
    </ol>`;

    const local = () => html`<ol class=${steps}>
      <li class="space-y-2">
        <p>
          Build the ${code('tm')} command line from the ostack tracker repository, sign it in with your token and
          register its MCP server.
        </p>
        <ui-code-block .code=${computed(() => localCommands(target()))} label="Terminal"></ui-code-block>
      </li>
      <li class="space-y-2">
        <p>
          Optional: track the agent's work automatically. Add these hooks to ${code('.claude/settings.json')};
          after ${code('tm start KEY')}, files Claude edits are listed in a comment on that issue when it stops.
        </p>
        <ui-code-block .code=${trackingHooks} label=".claude/settings.json"></ui-code-block>
      </li>
    </ol>`;

    /** @type {Record<string, () => unknown>} */
    const views = { remote, project, local };

    return html`<div class="flex flex-wrap items-end gap-4">
        <ui-segmented
          .options=${methods}
          .value=${method}
          label="How to connect"
          @update=${(/** @type {CustomEvent} */ e) => method.set(e.detail)}
        ></ui-segmented>
        <ui-field label="Default space (optional)" class="w-44">
          <input class="input uppercase" placeholder="e.g. PAY" maxlength="10" .value=${space} @input=${typed(space)} />
        </ui-field>
      </div>
      ${() => views[method()]()}`;
  }
}
define('claude-setup', ClaudeSetup);
