<script setup lang="ts">
// Search box, assignee avatars and dropdown filters, as on the board toolbar.
import { Search } from 'lucide-vue-next'
import type { useCardFilter } from '@/composables/cardFilter'
import Avatar from './Avatar.vue'
import FilterButton from './FilterButton.vue'
import ParentChip from './ParentChip.vue'
import TypeIcon from './TypeIcon.vue'

const props = defineProps<{ f: ReturnType<typeof useCardFilter>; placeholder?: string }>()
const f = props.f
</script>

<template>
  <div class="flex flex-wrap items-center gap-2">
    <div class="relative w-44">
      <Search :size="16" class="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 text-subtle" />
      <input v-model="f.text.value" class="input pl-8" :placeholder="placeholder ?? 'Search board'" :aria-label="placeholder ?? 'Search board'" />
    </div>
    <div v-if="f.people.value.length || f.hasUnassigned.value" class="flex items-center pl-1">
      <button v-for="p in f.people.value.slice(0, 6)" :key="p.id" type="button" class="-ml-1 cursor-pointer rounded-full bg-surface transition first:ml-0 hover:z-10 hover:-translate-y-0.5"
        :class="f.assignees.value.includes(p.id) ? 'z-10 ring-2 ring-brand' : 'ring-2 ring-surface'" :title="p.display_name" :aria-pressed="f.assignees.value.includes(p.id)"
        @click="f.toggleAssignee(p.id)"><Avatar :person="p" :size="30" /></button>
      <button v-if="f.hasUnassigned.value" type="button" class="-ml-1 cursor-pointer rounded-full bg-surface transition first:ml-0 hover:z-10 hover:-translate-y-0.5"
        :class="f.assignees.value.includes('none') ? 'z-10 ring-2 ring-brand' : 'ring-2 ring-surface'" title="Unassigned" :aria-pressed="f.assignees.value.includes('none')"
        @click="f.toggleAssignee('none')"><Avatar :person="null" :size="30" /></button>
    </div>
    <FilterButton v-if="f.parentOptions.value.length" v-model="f.parents.value" label="Epic" :options="f.parentOptions.value">
      <template #option="{ option }"><ParentChip :parent="{ key: option.value, title: option.label }" /></template>
    </FilterButton>
    <FilterButton v-model="f.types.value" label="Type" :options="f.typeOptions.value">
      <template #option="{ option }"><TypeIcon :type="option.value" /> {{ option.label }}</template>
    </FilterButton>
    <button v-if="f.active.value" type="button" class="btn btn-subtle" @click="f.clear()">Clear filters</button>
    <slot />
  </div>
</template>
