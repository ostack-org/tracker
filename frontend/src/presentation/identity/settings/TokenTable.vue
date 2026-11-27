<script setup lang="ts">
// Your API tokens: what each may do, when it was last used, and revoke.
import { isExpired, type ApiToken } from '@/domain/identity';
import { UiButton, UiLozenge } from '@/shared/ui';
import { ago, shortDate } from '@/shared/lib/format';

defineProps<{ tokens: ApiToken[]; busy: boolean }>();
const emit = defineEmits<{ revoke: [token: ApiToken] }>();
</script>

<template>
  <div class="overflow-x-auto">
    <table class="w-full text-sm">
      <thead>
        <tr>
          <th class="table-head">Name</th>
          <th class="table-head">Scopes</th>
          <th class="table-head">Last used</th>
          <th class="table-head">Expires</th>
          <th class="table-head w-0"><span class="sr-only">Actions</span></th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="t in tokens" :key="t.id" class="border-b border-border">
          <td class="px-2 py-2 font-medium text-text">{{ t.name }}</td>
          <td class="px-2 py-2">
            <div class="flex flex-wrap gap-1">
              <span v-for="s in t.scopes" :key="s" class="chip font-mono">{{ s }}</span>
            </div>
          </td>
          <td class="px-2 py-2 whitespace-nowrap text-subtle">
            {{ t.last_used_at ? ago(t.last_used_at) : 'Never' }}
          </td>
          <td class="px-2 py-2 whitespace-nowrap text-subtle">
            <UiLozenge v-if="isExpired(t)" tone="danger">Expired</UiLozenge>
            <template v-else>{{ t.expires_at ? shortDate(t.expires_at) : 'Never' }}</template>
          </td>
          <td class="px-2 py-2 text-right">
            <UiButton variant="subtle" size="sm" :disabled="busy" @click="emit('revoke', t)">
              Revoke
            </UiButton>
          </td>
        </tr>
      </tbody>
    </table>
  </div>
</template>
