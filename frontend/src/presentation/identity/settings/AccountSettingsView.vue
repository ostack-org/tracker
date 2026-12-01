<script setup lang="ts">
// Your settings in this organization: API tokens for the command line and
// agents, and how to connect Claude Code with one.
import { KeyRound, Plus } from 'lucide-vue-next';
import { ref } from 'vue';
import { useApiTokens, useSession } from '@/application/identity';
import type { ApiToken, NewApiToken } from '@/domain/identity';
import { UiAvatar, UiButton, UiCodeBlock, askToConfirm } from '@/shared/ui';
import ClaudeSetup from './ClaudeSetup.vue';
import CreateTokenDialog from './CreateTokenDialog.vue';
import TokenTable from './TokenTable.vue';

const props = defineProps<{ org: string }>();
const session = useSession();
const { list, tokens, create, revoke, created, error } = useApiTokens(() => props.org);
const creating = ref(false);

function submit(t: NewApiToken) {
  create.mutate(t, { onSuccess: () => (creating.value = false) });
}
async function confirmRevoke(t: ApiToken) {
  if (
    await askToConfirm({
      title: `Revoke “${t.name}”?`,
      message: 'Anything using it stops working right away.',
      action: 'Revoke',
      danger: true,
    })
  ) {
    revoke.mutate(t.id);
  }
}
</script>

<template>
  <div class="page mx-auto w-full max-w-3xl space-y-8">
    <header class="flex items-center gap-4">
      <UiAvatar :person="session.person" :size="48" />
      <div class="min-w-0">
        <h1 class="page-title truncate">
          {{ session.me?.user.display_name }}
        </h1>
        <p class="truncate text-sm text-subtle">{{ session.me?.user.email }}</p>
      </div>
    </header>

    <section class="space-y-3">
      <div class="flex items-center gap-3">
        <div>
          <h2 class="section-title">API tokens</h2>
          <p class="text-sm text-subtle">
            Let the <code class="font-mono text-xs">tm</code> command line and coding agents act as
            you in <strong>{{ org }}</strong>, limited to the scopes you pick.
          </p>
        </div>
        <UiButton variant="primary" class="ml-auto shrink-0" @click="creating = true">
          <Plus :size="16" /> Create token
        </UiButton>
      </div>

      <div v-if="created" class="space-y-2 rounded-lg border border-brand bg-surface p-4">
        <p class="flex items-center gap-2 text-sm font-semibold text-text">
          <KeyRound :size="16" /> “{{ created.name }}” is ready
        </p>
        <p class="text-sm text-subtle">
          Copy it now: it won't be shown again. The instructions below already include it.
        </p>
        <UiCodeBlock :code="created.token" />
        <UiButton size="sm" variant="subtle" @click="created = null">I've saved it</UiButton>
      </div>

      <p v-if="error && !creating" class="error-text" role="alert">{{ error }}</p>
      <p v-if="list.isPending.value" class="text-sm text-subtlest">Loading…</p>
      <p v-else-if="list.isError.value" class="error-text" role="alert">
        {{ list.error.value?.message }}
      </p>
      <p v-else-if="!tokens.length" class="text-sm text-subtlest">
        No tokens yet. Create one to connect Claude Code.
      </p>
      <TokenTable v-else :tokens="tokens" :busy="revoke.isPending.value" @revoke="confirmRevoke" />
    </section>

    <section class="space-y-3">
      <div>
        <h2 class="section-title">Connect Claude Code</h2>
        <p class="text-sm text-subtle">
          Claude Code can then find, create, plan and move your work items through ostack tracker's
          MCP server, with exactly the access your token has.
        </p>
      </div>
      <ClaudeSetup :org="org" :token="created?.token ?? null" />
    </section>

    <CreateTokenDialog
      v-if="creating"
      :busy="create.isPending.value"
      :error="error"
      @create="submit"
      @close="creating = false"
    />
  </div>
</template>
