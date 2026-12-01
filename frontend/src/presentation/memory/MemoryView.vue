<script setup lang="ts">
// What the team and its coding agents remember, to read, correct and forget.
import { Bot, Brain, ChevronDown, Plus, ShieldCheck } from 'lucide-vue-next';
import { computed, ref } from 'vue';
import { useSpaces } from '@/application/spaces';
import { canEditSpace } from '@/domain/spaces';
import { useMemories } from '@/application/memory/queries';
import { useMemoryEditor } from '@/application/memory/useMemoryEditor';
import { scopeLabels } from '@/domain/memory/memory';
import type { Memory, MemoryDraft, MemoryFilter, MemoryScope } from '@/domain/memory/types';
import {
  UiButton,
  UiErrorBanner,
  UiMenuItem,
  UiPopover,
  UiSearchInput,
  UiSegmented,
  UiWelcome,
  UiPageHeader,
  askToConfirm,
} from '@/shared/ui';
import MemoryDialog from './MemoryDialog.vue';
import MemoryRow from './MemoryRow.vue';

const props = defineProps<{ org: string }>();
const filter = ref<MemoryFilter>({ q: '', space: '', scope: '', tier: '', state: '' });
const memories = useMemories(() => props.org, filter);
const spaces = useSpaces(() => props.org);
const editor = useMemoryEditor(() => props.org);
const editing = ref<Memory | 'new' | null>(null);
const tiers = [
  { key: '' as const, label: 'All' },
  { key: 'core' as const, label: 'Core' },
  { key: 'archival' as const, label: 'Searched' },
];
const states = [
  { key: '' as const, label: 'Kept' },
  { key: 'candidate' as const, label: 'To review' },
];
const scopeOptions = computed(() => [
  { key: '', label: 'Everywhere' },
  ...(['organization', 'user'] as MemoryScope[]).map((s) => ({
    key: `scope:${s}`,
    label: scopeLabels[s],
  })),
  ...(spaces.data.value ?? []).map((s) => ({ key: `space:${s.key}`, label: s.name })),
]);
const where = computed({
  get: () =>
    filter.value.space
      ? `space:${filter.value.space}`
      : filter.value.scope
        ? `scope:${filter.value.scope}`
        : '',
  set: (v: string) => {
    const [kind, value = ''] = v.split(':');
    filter.value.space = kind === 'space' ? value : '';
    filter.value.scope = kind === 'scope' ? (value as MemoryScope) : '';
  },
});
const whereLabel = computed(() => scopeOptions.value.find((o) => o.key === where.value)?.label);

// Nothing kept yet and nothing narrowing the list: the page explains itself.
// Proposals stay one click away, since agents may propose before anyone keeps.
const empty = computed(() => {
  const f = filter.value;
  const unfiltered = !f.q && !f.space && !f.scope && !f.tier && !f.state;
  return unfiltered && memories.data.value?.length === 0;
});
const welcome = [
  { icon: Brain, text: 'Core memory starts every agent session; the rest is found by search' },
  { icon: Bot, text: 'Agents propose what they learn, and a member approves it' },
  { icon: ShieldCheck, text: 'It follows space visibility, and secrets are kept out' },
];

async function submit(d: MemoryDraft) {
  const target = editing.value;
  const ok = target === 'new' ? await editor.create(d) : target && (await editor.save(target, d));
  if (ok) editing.value = null;
}
async function forget(m: Memory) {
  if (m.state === 'candidate') editor.forget(m);
  else if (
    await askToConfirm({
      title: `Forget “${m.title}”?`,
      message: 'Agents will no longer recall it.',
      action: 'Forget',
      danger: true,
    })
  )
    editor.forget(m);
}
</script>

<template>
  <UiWelcome
    v-if="empty"
    eyebrow="Memory"
    title="What your team knows, remembered."
    description="Decisions, conventions and lessons your coding agents recall across sessions, so nobody explains the same thing twice."
    :points="welcome"
  >
    <UiButton variant="primary" size="lg" @click="editing = 'new'"
      ><Plus :size="18" /> Remember something</UiButton
    >
    <UiButton variant="subtle" size="lg" @click="filter.state = 'candidate'"
      >Review proposals</UiButton
    >
  </UiWelcome>
  <div v-else class="page flex h-full flex-col">
    <UiPageHeader title="Memory" class="mb-5">
      <template #actions>
        <UiButton variant="primary" @click="editing = 'new'"><Plus :size="16" /> Remember</UiButton>
      </template>
      <template #description>
        Decisions, conventions and lessons your coding agents recall across sessions. Core memory
        starts every session; the rest is found by search, together with your spaces' documents.
      </template>
    </UiPageHeader>
    <div class="mb-4 flex flex-wrap items-center gap-2">
      <UiSearchInput v-model="filter.q" label="Search memory" class="w-64" />
      <UiPopover :width="220">
        <template #trigger
          ><UiButton :class="where && 'bg-selected! text-selected-text!'"
            >For: {{ whereLabel }} <ChevronDown :size="16" /></UiButton
        ></template>
        <template #default="{ close }">
          <UiMenuItem
            v-for="o in scopeOptions"
            :key="o.key"
            :selected="where === o.key"
            @click="
              close();
              where = o.key;
            "
            >{{ o.label }}</UiMenuItem
          >
        </template>
      </UiPopover>
      <UiSegmented v-model="filter.state" :options="states" label="State" class="ml-auto" />
      <UiSegmented v-if="!filter.state" v-model="filter.tier" :options="tiers" label="Tier" />
    </div>
    <UiErrorBanner
      v-if="editor.error.value && !editing"
      class="mb-3"
      @dismiss="editor.error.value = ''"
      >{{ editor.error.value }}</UiErrorBanner
    >
    <p v-if="editor.notice.value" class="mb-3 text-sm text-subtle">{{ editor.notice.value }}</p>
    <p v-if="memories.isError.value" class="error-text" role="alert">
      {{ memories.error.value?.message }}
    </p>
    <ul v-else-if="memories.data.value?.length" class="overflow-y-auto">
      <MemoryRow
        v-for="m in memories.data.value"
        :key="m.id"
        :org="org"
        :memory="m"
        @edit="editing = m"
        @forget="forget(m)"
        @tier="(t) => editor.setTier(m, t)"
        @approve="editor.approve(m)"
      />
    </ul>
    <p v-else-if="!memories.isPending.value" class="empty">
      {{
        filter.state
          ? 'Nothing waits for review. Lessons agents propose wait here until someone approves them.'
          : filter.q || filter.scope || filter.space || filter.tier
            ? 'Nothing remembered matches.'
            : 'Nothing remembered yet. Agents keep decisions here with the remember tool, or add one yourself.'
      }}
    </p>
  </div>
  <MemoryDialog
    v-if="editing"
    :memory="editing === 'new' ? undefined : editing"
    :spaces="(spaces.data.value ?? []).filter(canEditSpace)"
    :busy="editor.busy.value"
    :error="editor.error.value"
    @close="
      editing = null;
      editor.error.value = '';
    "
    @submit="submit"
  />
</template>
