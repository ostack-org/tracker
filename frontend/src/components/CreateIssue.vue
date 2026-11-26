<script setup lang="ts">
// The create dialog: space, work type, summary and the common fields.
import { useMutation, useQueryClient } from '@tanstack/vue-query'
import { ChevronDown } from 'lucide-vue-next'
import { computed, ref, watch } from 'vue'
import { post } from '@/api/client'
import { org as orgPath, useIssueConfig, useMembers, useSearch, useSpaces } from '@/api/queries'
import type { Issue } from '@/api/types'
import { useSession } from '@/stores/session'
import Avatar from './Avatar.vue'
import Modal from './Modal.vue'
import PriorityIcon from './PriorityIcon.vue'
import SpaceIcon from './SpaceIcon.vue'
import TypeIcon from './TypeIcon.vue'
import UserPicker from './UserPicker.vue'

const props = defineProps<{ org: string; space: string; spaces?: string[]; sprint?: string; parent?: string; type?: string }>()
const emit = defineEmits<{ close: []; created: [issue: Issue] }>()
const qc = useQueryClient()
const session = useSession()
const allSpaces = useSpaces(() => props.org)
const members = useMembers(() => props.org)
const spaceOptions = computed(() => (allSpaces.data.value ?? []).filter((s) => (props.spaces?.length ? props.spaces.includes(s.key) : s.permission === 'edit' || s.permission === 'admin')))
const space = ref(props.space || props.spaces?.[0] || '')
watch(spaceOptions, (o) => { if (!space.value && o[0]) space.value = o[0].key }, { immediate: true })
const config = useIssueConfig(() => props.org, space)

const blank = () => ({ title: '', description: '', type: props.type ?? 'Task', priority: 'Medium', parent: props.parent ?? '', assignee: null as string | null, labels: '', start: '', due: '' })
const form = ref(blank())
watch(() => config.data.value, (c) => {
  if (c && !c.issue_types.some((t) => t.name === form.value.type)) form.value.type = c.issue_types.find((t) => t.hierarchy_level === 0)?.name ?? ''
})
const level = computed(() => config.data.value?.issue_types.find((t) => t.name === form.value.type)?.hierarchy_level ?? 0)
// Parents: epics for standard work, standard work for sub-tasks.
const candidates = useSearch(() => props.org, () => ({ spaces: [space.value], status_categories: ['todo', 'in_progress'] }), 300)
const parentOptions = computed(() => (candidates.data.value ?? []).filter((c) => c.hierarchy_level === level.value + 1))
const assignee = computed(() => members.data.value?.find((m) => m.id === form.value.assignee) ?? null)
const another = ref(false)
const created = ref<Issue | null>(null)

const create = useMutation({
  mutationFn: async () => {
    const f = form.value
    const issue = await post<Issue>(`${orgPath(props.org)}/spaces/${space.value}/issues`, {
      title: f.title.trim(), type: f.type, priority: f.priority || undefined,
      description: f.description.trim() || undefined, parent: f.parent || undefined,
      assignee_id: f.assignee ?? undefined, labels: f.labels.split(/[\s,]+/).filter(Boolean),
      start_date: f.start || undefined, due_date: f.due || undefined,
    })
    if (props.sprint && level.value === 0) await post(`${orgPath(props.org)}/sprints/${props.sprint}/issues`, { issues: [issue.key] })
    return issue
  },
  onSuccess: (i) => {
    for (const k of ['cards', 'backlog', 'issues', 'issue']) qc.invalidateQueries({ queryKey: [k] })
    emit('created', i)
    if (another.value) { created.value = i; form.value = { ...blank(), type: form.value.type, parent: form.value.parent } }
    else emit('close')
  },
})
</script>

<template>
  <Modal title="Create" width="720px" @close="emit('close')">
    <form id="create-issue" class="space-y-5" @submit.prevent="create.mutate()">
      <p class="text-sm text-subtle">Required fields are marked with an asterisk <span class="text-danger">*</span></p>
      <p v-if="created" class="rounded-md bg-done-bg px-3 py-2 text-sm text-[var(--done-text)]">Created {{ created.key }}: {{ created.title }}</p>
      <div class="grid max-w-sm gap-5">
        <label class="block"><span class="field-label">Space <span class="text-danger">*</span></span>
          <div class="relative">
            <SpaceIcon v-if="spaceOptions.find((s) => s.key === space)" :space="spaceOptions.find((s) => s.key === space)!" :size="18" class="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2" />
            <select v-model="space" class="input appearance-none pl-8" required>
              <option v-for="s in spaceOptions" :key="s.key" :value="s.key">{{ s.name }} ({{ s.key }})</option>
            </select>
            <ChevronDown :size="16" class="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-subtle" />
          </div>
        </label>
        <label class="block"><span class="field-label">Work type <span class="text-danger">*</span></span>
          <div class="relative">
            <TypeIcon :type="form.type" class="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2" />
            <select v-model="form.type" class="input appearance-none pl-8" required>
              <option v-for="t in config.data.value?.issue_types" :key="t.id" :value="t.name">{{ t.name }}</option>
            </select>
            <ChevronDown :size="16" class="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-subtle" />
          </div>
        </label>
      </div>
      <div class="border-t border-border" />
      <label class="block"><span class="field-label">Summary <span class="text-danger">*</span></span><input v-model="form.title" class="input" required maxlength="255" autofocus /></label>
      <label class="block"><span class="field-label">Description</span><textarea v-model="form.description" rows="5" class="input" placeholder="Add a description…" /></label>
      <div class="grid max-w-sm gap-5">
        <div><span class="field-label">Assignee</span>
          <UserPicker :org="org" :current="assignee" @pick="(id) => (form.assignee = id)">
            <button type="button" class="input flex items-center gap-2 text-left"><Avatar :person="assignee" :size="20" /><span class="flex-1 truncate">{{ assignee?.display_name ?? 'Automatic' }}</span><ChevronDown :size="16" class="text-subtle" /></button>
          </UserPicker>
          <button v-if="form.assignee !== session.me?.user.id" type="button" class="link mt-1 text-sm" @click="form.assignee = session.me?.user.id ?? null">Assign to me</button>
        </div>
        <label v-if="level <= 0 || parentOptions.length" class="block"><span class="field-label">Parent{{ level < 0 ? ' *' : '' }}</span>
          <select v-model="form.parent" class="input" :required="level < 0">
            <option value="">None</option>
            <option v-for="p in parentOptions" :key="p.key" :value="p.key">{{ p.key }} {{ p.title }}</option>
          </select>
        </label>
        <label class="block"><span class="field-label">Priority</span>
          <div class="relative">
            <PriorityIcon :priority="form.priority" class="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2" />
            <select v-model="form.priority" class="input appearance-none pl-8">
              <option v-for="p in config.data.value?.priorities" :key="p.id" :value="p.name">{{ p.name }}</option>
            </select>
            <ChevronDown :size="16" class="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-subtle" />
          </div>
        </label>
        <label class="block"><span class="field-label">Labels</span><input v-model="form.labels" class="input" placeholder="Separate with spaces or commas" /></label>
        <div class="grid grid-cols-2 gap-3">
          <label class="block"><span class="field-label">Start date</span><input v-model="form.start" type="date" class="input" /></label>
          <label class="block"><span class="field-label">Due date</span><input v-model="form.due" type="date" class="input" /></label>
        </div>
      </div>
      <p v-if="create.error.value" class="text-sm text-danger">{{ create.error.value.message }}</p>
    </form>
    <template #footer="{ close }">
      <label class="mr-auto flex items-center gap-2 text-sm text-text"><input v-model="another" type="checkbox" class="size-4 accent-[var(--brand)]" /> Create another</label>
      <button class="btn btn-subtle" @click="close">Cancel</button>
      <button class="btn btn-primary" form="create-issue" :disabled="create.isPending.value">Create</button>
    </template>
  </Modal>
</template>
