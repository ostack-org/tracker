<script setup lang="ts">
// Step-by-step instructions for connecting Claude Code, filled in with this
// server, organization and, right after creating one, the token itself.
import { computed, ref } from 'vue';
import {
  localCommands,
  projectConfig,
  remoteCommand,
  TOKEN_VAR,
  trackingHooks,
  type AgentTarget,
} from '@/domain/identity/agentSetup';
import { UiCodeBlock, UiField, UiSegmented } from '@/shared/ui';

const props = defineProps<{ org: string; token: string | null }>();

type Method = 'remote' | 'project' | 'local';
const method = ref<Method>('remote');
const methods = [
  { key: 'remote' as const, label: 'Just me' },
  { key: 'project' as const, label: 'Whole repo' },
  { key: 'local' as const, label: 'tm CLI' },
];
const space = ref('');
const target = computed<AgentTarget>(() => ({
  origin: location.origin,
  org: props.org,
  space: space.value,
  token: props.token,
}));
const exportLine = computed(() => `export ${TOKEN_VAR}=${props.token ?? '<your token>'}`);
</script>

<template>
  <div class="space-y-4">
    <div class="flex flex-wrap items-end gap-4">
      <UiSegmented v-model="method" :options="methods" label="How to connect" />
      <UiField label="Default space (optional)" class="w-44">
        <input v-model="space" class="input uppercase" placeholder="e.g. PAY" maxlength="10" />
      </UiField>
    </div>

    <ol v-if="method === 'remote'" class="steps">
      <li>
        <p>Add ostack tracker as an MCP server in Claude Code. Nothing to install.</p>
        <UiCodeBlock :code="remoteCommand(target)" label="Terminal" />
        <p v-if="!token" class="hint">
          Create a token above and the command fills it in, or run
          <code>export {{ TOKEN_VAR }}=&lt;your token&gt;</code> first.
        </p>
      </li>
      <li>
        <p>
          Start Claude Code and run <code>/mcp</code>: <strong>tasks</strong> should show as
          connected. Then ask it, for example, “what's assigned to me?”.
        </p>
      </li>
    </ol>

    <ol v-else-if="method === 'project'" class="steps">
      <li>
        <p>
          Commit this as <code>.mcp.json</code> in the repository root. It holds no secret, so the
          whole team can share it.
        </p>
        <UiCodeBlock :code="projectConfig(target)" label=".mcp.json" />
      </li>
      <li>
        <p>Each person creates their own token here and sets it in their shell profile:</p>
        <UiCodeBlock :code="exportLine" label="~/.bashrc or ~/.zshrc" />
      </li>
      <li>
        <p>
          Start Claude Code in the repository, approve the <strong>tasks</strong> server when asked,
          and check it with <code>/mcp</code>.
        </p>
      </li>
    </ol>

    <ol v-else class="steps">
      <li>
        <p>
          Build the <code>tm</code> command line from the ostack tracker repository, sign it in with
          your token and register its MCP server.
        </p>
        <UiCodeBlock :code="localCommands(target)" label="Terminal" />
      </li>
      <li>
        <p>
          Optional: track the agent's work automatically. Add these hooks to
          <code>.claude/settings.json</code>; after <code>tm start KEY</code>, files Claude edits
          are listed in a comment on that issue when it stops.
        </p>
        <UiCodeBlock :code="trackingHooks" label=".claude/settings.json" />
      </li>
    </ol>
  </div>
</template>

<style scoped>
@reference '../../../shared/ui/styles/index.css';

.steps {
  @apply list-decimal space-y-4 pl-5 text-sm text-text marker:text-subtlest;
}
.steps li > * + * {
  @apply mt-2;
}
.steps code {
  @apply font-mono text-xs;
}
.hint {
  @apply text-xs text-subtlest;
}
</style>
