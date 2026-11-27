<script setup lang="ts">
import { computed } from 'vue';
import type { DocGroup } from '@/domain/documents/types';
import { useDocs } from './context';
import DocGroupHeader from './DocGroupHeader.vue';
import DocRow from './DocRow.vue';

const props = defineProps<{ group: DocGroup }>();
const { model, drag } = useDocs();
const { query, canEdit, collapsed } = model;
const { over, enter, drop } = drag;
const docs = computed(() => model.inGroup(props.group.id));
</script>

<template>
  <section
    class="mt-2 rounded-md"
    :class="over === `end:${group.id}` && 'bg-selected'"
    @dragover="enter($event, `end:${group.id}`)"
    @drop.prevent="drop"
  >
    <DocGroupHeader :group="group" :count="docs.length" />
    <div v-if="!collapsed[group.id]" class="pb-1 pl-3">
      <DocRow v-for="d in docs" :key="d.id" :doc="d" />
      <p v-if="!docs.length" class="px-2 py-1 text-xs text-subtlest">
        {{ query ? 'No matches' : canEdit ? 'Drag documents here' : 'Empty' }}
      </p>
    </div>
  </section>
</template>
