<script setup lang="ts">
import { computed } from 'vue'
import { useSearch } from '@/api/queries'
import { useCardFilter } from '@/composables/cardFilter'
import FilterBar from '@/components/FilterBar.vue'
import IssueTable from '@/components/IssueTable.vue'

const props = defineProps<{ org: string; space: string }>()
const issues = useSearch(() => props.org, () => ({ spaces: [props.space] }), 1000)
const all = computed(() => issues.data.value ?? [])
const f = useCardFilter(all)
const visible = computed(() => all.value.filter(f.match))
</script>

<template>
  <div class="flex h-full flex-col">
    <div class="flex items-center gap-2 px-6 py-4 max-sm:px-4">
      <FilterBar :f="f" placeholder="Search list" />
      <span class="ml-auto text-sm text-subtle">{{ visible.length }} work item{{ visible.length === 1 ? '' : 's' }}</span>
    </div>
    <p v-if="issues.isError.value" class="px-6 text-danger">{{ issues.error.value?.message }}</p>
    <div class="min-h-0 flex-1 overflow-auto px-6 pb-6 max-sm:px-4">
      <IssueTable :cards="visible" :empty="issues.isPending.value ? 'Loading…' : 'No work items match.'" />
    </div>
  </div>
</template>
