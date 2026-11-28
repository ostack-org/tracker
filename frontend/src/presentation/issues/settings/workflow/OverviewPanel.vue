<script setup lang="ts">
// With nothing selected: the whole workflow as an outline, each status with
// the moves out of it, plus where work starts and what blocks saving.
import { ArrowRight, Play, Zap } from 'lucide-vue-next';
import { computed } from 'vue';
import { UiField, boldTone, type Tone } from '@/shared/ui';
import type { WorkflowEditor } from '@/application/issues/useWorkflowEditor';

const props = defineProps<{
  editor: WorkflowEditor;
  statuses: { id: string; name: string }[];
  nameOf: (id: string) => string;
  toneOf: (id: string) => Tone;
  readonly: boolean;
}>();
const d = computed(() => props.editor.draft);
const lost = computed(() => new Set(props.editor.lost.value));
/** Statuses from where work starts onwards, then the rest in their order. */
const outline = computed(() => {
  const start = d.value.initial_status;
  const ordered = [start, ...d.value.statuses.filter((s) => s !== start)];
  return ordered
    .filter((s) => d.value.statuses.includes(s))
    .map((id) => ({
      id,
      moves: d.value.transitions.flatMap((t, i) => (t.from.includes(id) ? [{ t, i }] : [])),
    }));
});
const anywhere = computed(() =>
  d.value.transitions.flatMap((t, i) => (t.from.length === 0 ? [{ t, i }] : [])),
);
</script>

<template>
  <div class="space-y-5 p-4">
    <UiField label="New work items start in">
      <select v-model="d.initial_status" class="input" :disabled="readonly">
        <option v-for="s in statuses" :key="s.id" :value="s.id">{{ s.name }}</option>
      </select>
    </UiField>

    <p v-if="lost.size" class="rounded-md bg-danger-bg px-3 py-2 text-sm text-danger">
      Nothing leads to {{ [...lost].map(nameOf).join(', ') }}. Add a transition into each before
      saving.
    </p>

    <section>
      <h3 class="mb-1 px-2 text-xs font-semibold text-subtle">How work moves</h3>
      <ul class="space-y-0.5">
        <li v-for="s in outline" :key="s.id">
          <button
            type="button"
            class="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-hover"
            @click="editor.select({ kind: 'status', id: s.id })"
          >
            <span
              class="size-2 shrink-0 rounded-full"
              :style="{ background: boldTone(toneOf(s.id)).background }"
            />
            <span class="min-w-0 flex-1 truncate font-medium text-text">{{ nameOf(s.id) }}</span>
            <Play
              v-if="s.id === d.initial_status"
              :size="12"
              class="shrink-0 fill-current text-brand"
              aria-label="Start"
            />
            <span v-if="lost.has(s.id)" class="shrink-0 text-xs text-danger">unreachable</span>
          </button>
          <ul class="ml-[13px] border-l border-border pl-2">
            <li v-for="{ t, i } in s.moves" :key="i">
              <button
                type="button"
                class="flex w-full items-center gap-1.5 rounded-md px-2 py-1 text-left text-xs text-subtle hover:bg-hover hover:text-text"
                @click="editor.selectTransition(i)"
              >
                <ArrowRight :size="12" class="shrink-0" />
                <span class="min-w-0 truncate">{{ nameOf(t.to) }}</span>
                <span class="ml-auto min-w-0 truncate text-subtlest">{{ t.name }}</span>
              </button>
            </li>
            <li v-if="!s.moves.length" class="px-2 py-1 text-xs text-subtlest">No way out</li>
          </ul>
        </li>
      </ul>
    </section>

    <section v-if="anywhere.length">
      <h3 class="mb-1 px-2 text-xs font-semibold text-subtle">From any status</h3>
      <ul class="space-y-0.5">
        <li v-for="{ t, i } in anywhere" :key="i">
          <button
            type="button"
            class="flex w-full items-center gap-1.5 rounded-md px-2 py-1 text-left text-xs text-subtle hover:bg-hover hover:text-text"
            @click="editor.selectTransition(i)"
          >
            <Zap :size="12" class="shrink-0" />
            <span class="min-w-0 truncate">{{ nameOf(t.to) }}</span>
            <span class="ml-auto min-w-0 truncate text-subtlest">{{ t.name }}</span>
          </button>
        </li>
      </ul>
    </section>

    <p v-if="!readonly" class="px-2 text-xs leading-relaxed text-subtlest">
      Drag between statuses to connect them, drag a status to move it, and click anything to edit
      it. The layout is saved with the workflow.
    </p>
  </div>
</template>
