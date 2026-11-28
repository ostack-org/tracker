<script setup lang="ts">
// Remember something new, or edit a memory.
import { ref } from 'vue';
import { UiButton, UiField, UiModal } from '@/shared/ui';
import type { Space } from '@/domain/spaces';
import { draftOf, emptyDraft, memoryKinds, scopeLabels } from '@/domain/memory/memory';
import type { Memory, MemoryDraft, MemoryScope } from '@/domain/memory/types';

const props = defineProps<{
  memory?: Memory;
  spaces: Space[];
  busy: boolean;
  error: string;
}>();
const emit = defineEmits<{ close: []; submit: [draft: MemoryDraft] }>();
const form = ref<MemoryDraft>(props.memory ? draftOf(props.memory) : emptyDraft());
const scopes: MemoryScope[] = ['organization', 'space', 'user'];
</script>

<template>
  <UiModal :title="memory ? 'Edit memory' : 'Remember'" width="620px" @close="emit('close')">
    <form id="memory-form" class="space-y-4" @submit.prevent="emit('submit', form)">
      <UiField label="Title" required
        ><input
          v-model="form.title"
          class="input"
          required
          maxlength="120"
          autofocus
          placeholder="What was decided or learned"
      /></UiField>
      <UiField label="Memory" required help="A few sentences, with why. Never secrets.">
        <textarea v-model="form.body" class="input" rows="6" required maxlength="4000" />
      </UiField>
      <div class="flex flex-wrap gap-3">
        <UiField label="Kind">
          <select v-model="form.kind" class="input w-40">
            <option v-for="k in memoryKinds" :key="k" :value="k">{{ k }}</option>
          </select>
        </UiField>
        <template v-if="!memory">
          <UiField label="For">
            <select v-model="form.scope" class="input w-36">
              <option v-for="s in scopes" :key="s" :value="s">{{ scopeLabels[s] }}</option>
            </select>
          </UiField>
          <UiField v-if="form.scope === 'space'" label="Space">
            <select v-model="form.space" class="input w-48" required>
              <option v-for="s in spaces" :key="s.key" :value="s.key">{{ s.name }}</option>
            </select>
          </UiField>
        </template>
        <UiField
          v-if="memory?.scope !== 'issue'"
          label="Tier"
          help="Core memory starts every agent session."
        >
          <select v-model="form.tier" class="input w-36">
            <option value="archival">Searched</option>
            <option value="core">Core</option>
          </select>
        </UiField>
      </div>
      <UiField
        v-if="!memory"
        label="Sources"
        help="Work item keys it comes from, like PAY-12, and documents as doc:<id>."
      >
        <input v-model="form.sources" class="input" placeholder="PAY-12, PAY-15" />
      </UiField>
      <p v-if="error" class="text-sm text-danger" role="alert">{{ error }}</p>
    </form>
    <template #footer="{ close }">
      <UiButton variant="subtle" @click="close">Cancel</UiButton>
      <UiButton
        type="submit"
        variant="primary"
        form="memory-form"
        :disabled="busy || !form.title.trim() || !form.body.trim()"
        >{{ memory ? 'Save' : 'Remember' }}</UiButton
      >
    </template>
  </UiModal>
</template>
