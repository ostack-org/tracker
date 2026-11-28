<script setup lang="ts">
// The selected status: where work items start, whether every status may move
// into it, and the transitions in and out of it.
import { ArrowRight, Play, Zap } from 'lucide-vue-next';
import { computed } from 'vue';
import { UiButton, softTone, type Tone } from '@/shared/ui';
import { categoryLabels } from '@/domain/issues/status';
import type { Category } from '@/domain/issues/types';
import type { WorkflowEditor } from '@/application/issues/useWorkflowEditor';

const props = defineProps<{
  editor: WorkflowEditor;
  id: string;
  category: Category | undefined;
  nameOf: (id: string) => string;
  tone: Tone;
  readonly: boolean;
}>();
const d = computed(() => props.editor.draft);
const initial = computed(() => d.value.initial_status === props.id);
const openFromAny = computed({
  get: () => props.editor.isOpenFromAny(props.id),
  set: (v: boolean) => props.editor.setOpenFromAny(props.id, v),
});
const incoming = computed(() =>
  d.value.transitions.flatMap((t, i) => (t.to === props.id ? [{ t, i }] : [])),
);
const outgoing = computed(() =>
  d.value.transitions.flatMap((t, i) =>
    t.to !== props.id && (t.from.length === 0 || t.from.includes(props.id)) ? [{ t, i }] : [],
  ),
);
const sources = (from: string[]) => (from.length ? from.map(props.nameOf).join(', ') : 'Any');
</script>

<template>
  <div class="flex h-full flex-col">
    <div class="min-h-0 flex-1 space-y-5 overflow-y-auto p-5">
      <div>
        <h2 class="text-lg font-semibold text-text">Status</h2>
        <p class="text-sm text-subtle">Where work items stand. Rename it in Statuses.</p>
      </div>
      <div class="flex items-center gap-2">
        <span class="lozenge uppercase" :style="softTone(tone)">{{ nameOf(id) }}</span>
        <span v-if="category" class="text-xs text-subtlest">{{ categoryLabels[category] }}</span>
      </div>

      <div class="space-y-3">
        <div class="flex items-center gap-2 text-sm">
          <Play :size="14" class="text-subtle" />
          <span v-if="initial" class="text-text">New work items start here</span>
          <template v-else>
            <span class="text-subtle">Work items start elsewhere</span>
            <UiButton
              v-if="!readonly"
              size="sm"
              variant="subtle"
              class="ml-auto"
              @click="editor.setInitial(id)"
              >Start here</UiButton
            >
          </template>
        </div>
        <label class="flex items-start gap-2 text-sm">
          <input
            v-model="openFromAny"
            type="checkbox"
            class="mt-0.5 size-4 accent-[var(--brand)]"
            :disabled="readonly"
          />
          <span>
            <span class="block text-text">Any status can move here</span>
            <span class="block text-xs text-subtle"
              >Adds a transition open from every status, shown as
              <Zap :size="11" class="inline" /> on the diagram.</span
            >
          </span>
        </label>
      </div>

      <section
        v-for="group in [
          { title: 'Transitions in', list: incoming, into: true },
          { title: 'Transitions out', list: outgoing, into: false },
        ]"
        :key="group.title"
      >
        <h3 class="mb-1.5 text-xs font-semibold uppercase tracking-wide text-subtle">
          {{ group.title }}
        </h3>
        <ul v-if="group.list.length" class="space-y-1">
          <li v-for="{ t, i } in group.list" :key="i">
            <button
              type="button"
              class="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-hover"
              @click="editor.selectTransition(i)"
            >
              <span class="min-w-0 flex-1 truncate text-text">{{ t.name || 'Unnamed' }}</span>
              <span class="flex shrink-0 items-center gap-1 text-xs text-subtlest">
                <template v-if="group.into">{{ sources(t.from) }}</template>
                <template v-else><ArrowRight :size="11" />{{ nameOf(t.to) }}</template>
              </span>
            </button>
          </li>
        </ul>
        <p v-else class="px-2 text-sm text-subtlest">None</p>
      </section>
    </div>
    <div v-if="!readonly" class="border-t border-border p-4">
      <UiButton
        variant="danger"
        size="sm"
        :disabled="d.statuses.length <= 1"
        @click="editor.removeStatus(id)"
        >Remove from workflow</UiButton
      >
      <p class="mt-2 text-xs text-subtlest">
        Saving is refused while work items are in it; move them first.
      </p>
    </div>
  </div>
</template>
