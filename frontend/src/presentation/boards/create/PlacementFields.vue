<script setup lang="ts">
// Where the new item goes: space, work type, board and sprint.
import { computed } from 'vue';
import { TypeIcon } from '@/presentation/issues';
import { SpaceIcon } from '@/presentation/spaces';
import { UiField, UiIconSelect } from '@/shared/ui';
import type { CreateWorkItem } from '@/application/boards/useCreateWorkItem';

const props = defineProps<{ model: CreateWorkItem }>();
const { space, spaceOptions, config, form, placement } = props.model;
const { boardId, sprintId, boardOptions, sprints, takesSprint, hidden } = placement;
const picked = computed(() => spaceOptions.value.find((s) => s.key === space.value));
</script>

<template>
  <div class="grid max-w-sm gap-5">
    <UiField label="Space" required>
      <UiIconSelect v-model="space" required>
        <template #icon="slot"
          ><SpaceIcon v-if="picked" :space="picked" :size="18" :class="slot.class"
        /></template>
        <option v-for="s in spaceOptions" :key="s.key" :value="s.key">
          {{ s.name }} ({{ s.key }})
        </option>
      </UiIconSelect>
    </UiField>
    <UiField label="Work type" required>
      <UiIconSelect v-model="form.type" required>
        <template #icon="slot"><TypeIcon :type="form.type" :class="slot.class" /></template>
        <option v-for="t in config.data.value?.issue_types" :key="t.id" :value="t.name">
          {{ t.name }}
        </option>
      </UiIconSelect>
    </UiField>
    <UiField label="Board">
      <select v-model="boardId" class="input" @change="sprintId = ''">
        <option value="">No specific board</option>
        <option v-for="b in boardOptions" :key="b.id" :value="b.id">{{ b.name }}</option>
      </select>
      <span v-if="hidden" class="mt-1 block text-xs text-[var(--warning)]">{{ hidden }}</span>
    </UiField>
    <UiField v-if="takesSprint" label="Sprint">
      <select v-model="sprintId" class="input">
        <option value="">Backlog (no sprint)</option>
        <option v-for="s in sprints.data.value" :key="s.id" :value="s.id">
          {{ s.name }}{{ s.state === 'active' ? ' (active)' : '' }}
        </option>
      </select>
    </UiField>
  </div>
</template>
