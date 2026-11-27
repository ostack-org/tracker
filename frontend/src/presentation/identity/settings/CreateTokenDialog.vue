<script setup lang="ts">
// Name a new API token, pick what it may do and how long it lasts.
import { computed, reactive } from 'vue';
import {
  agentScopes,
  tokenLifetimes,
  tokenProblem,
  tokenScopes,
  type NewApiToken,
} from '@/domain/identity';
import { UiButton, UiField, UiModal } from '@/shared/ui';

defineProps<{ busy: boolean; error: string }>();
const emit = defineEmits<{ create: [token: NewApiToken]; close: [] }>();

const draft = reactive<NewApiToken>({
  name: 'Claude Code',
  scopes: [...agentScopes],
  expires_in_days: 90,
});
const problem = computed(() => tokenProblem(draft));
</script>

<template>
  <UiModal title="Create API token" width="520px" @close="emit('close')">
    <form id="create-token" class="space-y-4" @submit.prevent="emit('create', { ...draft })">
      <UiField label="Name" required>
        <input
          v-model="draft.name"
          class="input"
          maxlength="100"
          placeholder="e.g. Laptop, CI, Claude Code"
          autofocus
        />
      </UiField>
      <UiField label="Scopes" as="div">
        <div class="space-y-1">
          <label
            v-for="s in tokenScopes"
            :key="s.value"
            class="flex cursor-pointer items-start gap-2.5 rounded-md px-2 py-1.5 hover:bg-hover"
          >
            <input v-model="draft.scopes" type="checkbox" :value="s.value" class="mt-0.5" />
            <span class="min-w-0">
              <span class="block text-sm text-text">{{ s.label }}</span>
              <span class="block text-xs text-subtlest">
                <code class="font-mono">{{ s.value }}</code> · {{ s.help }}
              </span>
            </span>
          </label>
        </div>
      </UiField>
      <UiField label="Expires after">
        <select v-model.number="draft.expires_in_days" class="input">
          <option v-for="l in tokenLifetimes" :key="l.days" :value="l.days">{{ l.label }}</option>
        </select>
      </UiField>
      <p v-if="error" class="text-sm text-danger">{{ error }}</p>
    </form>
    <template #footer="{ close }">
      <span v-if="problem" class="mr-auto text-xs text-subtlest">{{ problem }}</span>
      <UiButton variant="subtle" @click="close">Cancel</UiButton>
      <UiButton variant="primary" type="submit" form="create-token" :disabled="!!problem || busy">
        Create token
      </UiButton>
    </template>
  </UiModal>
</template>
