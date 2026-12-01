<script setup lang="ts">
import { useDocs } from './context';
import DocGroupSection from './DocGroupSection.vue';
import DocRow from './DocRow.vue';
import SidebarToolbar from './SidebarToolbar.vue';

const emit = defineEmits<{ hide: [] }>();
const { model, drag } = useDocs();
const { groups, inGroup, empty } = model;
const { item, over, enter, drop, end } = drag;
</script>

<template>
  <aside
    class="flex w-72 shrink-0 flex-col border-r border-border bg-panel max-md:max-h-72 max-md:w-full max-md:border-r-0 max-md:border-b"
  >
    <SidebarToolbar @hide="emit('hide')" />
    <nav
      class="min-h-0 flex-1 overflow-y-auto px-2 pb-4 text-compact"
      aria-label="Documents"
      @dragend="end"
    >
      <!-- Ungrouped documents first, then each group. -->
      <div
        class="min-h-2 rounded-md"
        :class="over === 'end:none' && 'bg-selected'"
        @dragover="enter($event, 'end:none')"
        @drop.prevent="drop"
      >
        <DocRow v-for="d in inGroup(null)" :key="d.id" :doc="d" />
      </div>
      <DocGroupSection v-for="g in groups" :key="g.id" :group="g" />
      <div
        v-if="item?.kind === 'group'"
        class="h-6 rounded-md"
        :class="over === 'group:end' && 'shadow-[inset_0_2px_0_var(--brand)]'"
        @dragover="enter($event, 'group:end')"
        @drop.prevent="drop"
      />
      <p v-if="empty && !groups.length" class="px-2 py-3 text-subtlest">No documents yet.</p>
    </nav>
  </aside>
</template>
