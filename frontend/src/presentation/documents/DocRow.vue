<script setup lang="ts">
import { FileText } from 'lucide-vue-next';
import type { DocSummary } from '@/domain/documents/types';
import { useDocs } from './context';

defineProps<{ doc: DocSummary }>();
const { drag, current, path } = useDocs();
const { item, over, start, enter, drop } = drag;
</script>

<template>
  <RouterLink
    :to="`${path()}/${doc.id}`"
    draggable="true"
    class="doc-row"
    :class="[
      current() === doc.id && 'doc-active',
      over === `doc:${doc.id}` && 'doc-drop',
      item?.id === doc.id && 'opacity-40',
    ]"
    @dragstart="start($event, { kind: 'doc', id: doc.id })"
    @dragover.stop="enter($event, `doc:${doc.id}`)"
    @drop.prevent.stop="drop"
  >
    <FileText :size="15" class="shrink-0 text-subtle" /><span
      class="truncate"
      :class="!doc.title && 'text-subtlest'"
      >{{ doc.title || 'Untitled' }}</span
    >
  </RouterLink>
</template>

<style scoped>
@reference '../../shared/ui/styles/index.css';
.doc-row {
  @apply flex h-7 items-center gap-2 rounded-md px-2 text-text transition-colors hover:bg-hover;
}
.doc-active {
  @apply bg-selected text-selected-text hover:bg-selected;
}
.doc-drop {
  box-shadow: inset 0 2px 0 var(--brand);
}
</style>
