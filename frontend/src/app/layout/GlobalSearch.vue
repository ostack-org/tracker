<script setup lang="ts">
// Search every work item by key or title words.
import { Search } from 'lucide-vue-next';
import { ref } from 'vue';
import { type Card } from '@/domain/issues';
import { useQuickSearch } from '@/application/issues';
import { StatusPill, TypeIcon } from '@/presentation/issues';
import { UiMenuItem } from '@/shared/ui';
import { useIssueLink } from '@/shared/composables/useIssueLink';

const props = defineProps<{ org: string }>();
const { query, results, active, step } = useQuickSearch(() => props.org);
const { openIssue } = useIssueLink();
const focused = ref(false);
function open(c: Card | undefined) {
  if (!c) return;
  openIssue(c.key);
  query.value = '';
  (document.activeElement as HTMLElement | null)?.blur();
}
function nav(e: KeyboardEvent) {
  if (e.key === 'ArrowDown') {
    step(1);
    e.preventDefault();
  } else if (e.key === 'ArrowUp') {
    step(-1);
    e.preventDefault();
  } else if (e.key === 'Enter') open(results.value[active.value]);
  else if (e.key === 'Escape') (e.target as HTMLElement).blur();
}
</script>

<template>
  <div class="relative min-w-0 flex-1">
    <Search
      :size="16"
      class="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-subtle"
    />
    <input
      v-model="query"
      class="input h-8 rounded-xl border-border pl-8"
      placeholder="Search"
      aria-label="Search work items"
      @focus="focused = true"
      @blur="focused = false"
      @keydown="nav"
    />
    <div
      v-if="focused && query.trim()"
      class="menu absolute inset-x-0 top-9 max-h-96 overflow-y-auto"
      @mousedown.prevent
    >
      <div class="menu-heading">Work items</div>
      <UiMenuItem
        v-for="(c, i) in results"
        :key="c.id"
        :selected="i === active"
        @mouseenter="active = i"
        @click="open(c)"
      >
        <TypeIcon :type="c.type" />
        <span class="min-w-0 flex-1 truncate">{{ c.title }}</span>
        <span class="key shrink-0 text-subtlest">{{ c.key }}</span>
        <StatusPill :name="c.status.name" :category="c.status.category" :color="c.status.color" />
      </UiMenuItem>
      <p v-if="!results.length" class="px-3 py-2 text-subtlest">No matching work items</p>
    </div>
  </div>
</template>
