<script setup lang="ts">
import { Plus } from 'lucide-vue-next'
import { computed, ref } from 'vue'
import { useSearch, useSpaces } from '@/api/queries'
import { atLeast } from '@/api/types'
import { useCardFilter } from '@/composables/cardFilter'
import CreateIssue from '@/components/CreateIssue.vue'
import FilterBar from '@/components/FilterBar.vue'
import IssueTable from '@/components/IssueTable.vue'

const props = defineProps<{ org: string; space: string }>()
const issues = useSearch(() => props.org, () => ({ spaces: [props.space] }), 1000)
const all = computed(() => issues.data.value ?? [])
const f = useCardFilter(all)
const visible = computed(() => all.value.filter(f.match))
const spaces = useSpaces(() => props.org)
const canEdit = computed(() => atLeast(spaces.data.value?.find((s) => s.key === props.space)?.permission, 'edit'))
const newIssue = ref(false)
</script>

<template>
  <div class="flex h-full flex-col">
    <div class="flex items-center gap-2 px-6 py-4 max-sm:px-4">
      <FilterBar :f="f" placeholder="Search list" />
      <span class="ml-auto text-sm text-subtle">{{ visible.length }} work item{{ visible.length === 1 ? '' : 's' }}</span>
      <button v-if="canEdit" class="btn btn-primary" @click="newIssue = true"><Plus :size="16" :stroke-width="2.5" /> Create</button>
    </div>
    <p v-if="issues.isError.value" class="px-6 text-danger">{{ issues.error.value?.message }}</p>
    <div class="min-h-0 flex-1 overflow-auto px-6 pb-6 max-sm:px-4">
      <IssueTable :cards="visible" :empty="issues.isPending.value ? 'Loading…' : 'No work items match.'" />
    </div>
    <CreateIssue v-if="newIssue" :org="org" :space="space" @close="newIssue = false" />
  </div>
</template>
