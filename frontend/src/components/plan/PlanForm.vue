<script setup lang="ts">
// Create a project or an initiative.
import { useQueryClient } from '@tanstack/vue-query'
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import { ApiError, post } from '@/api/client'
import { org as orgPath, useInitiatives, useMembers } from '@/api/queries'
import type { Initiative, Project } from '@/api/types'
import { useSession } from '@/stores/session'
import { colors, icons, initiativeStatuses, priorities, projectStatuses } from '@/lib/plan'
import Modal from '../Modal.vue'
import Popover from '../Popover.vue'
import PlanIcon from './PlanIcon.vue'

const props = defineProps<{ org: string; kind: 'project' | 'initiative'; initiative?: string }>()
const emit = defineEmits<{ close: [] }>()
const qc = useQueryClient()
const router = useRouter()
const session = useSession()
const members = useMembers(() => props.org)
const initiatives = useInitiatives(() => props.org)
const isProject = computed(() => props.kind === 'project')

const f = ref({
  name: '', summary: '', icon: isProject.value ? 'box' : 'target', color: isProject.value ? colors[0]! : colors[1]!,
  status: 'planned', priority: 0, person: session.me?.user.id ?? '', start_date: '', target_date: '', initiative: props.initiative ?? '',
})
const error = ref('')
const busy = ref(false)
async function submit() {
  error.value = ''
  busy.value = true
  const v = f.value
  const common = { name: v.name, summary: v.summary || null, icon: v.icon, color: v.color, status: v.status, target_date: v.target_date || null }
  try {
    if (isProject.value) {
      const p = await post<Project>(`${orgPath(props.org)}/projects`, { ...common, priority: v.priority, lead_id: v.person || null, start_date: v.start_date || null, initiatives: v.initiative ? [v.initiative] : [] })
      await Promise.all([qc.invalidateQueries({ queryKey: ['projects', props.org] }), qc.invalidateQueries({ queryKey: ['initiative', props.org] }), qc.invalidateQueries({ queryKey: ['initiatives', props.org] })])
      router.push(`/${props.org}/projects/${p.id}`)
    } else {
      const n = await post<Initiative>(`${orgPath(props.org)}/initiatives`, { ...common, owner_id: v.person || null })
      await qc.invalidateQueries({ queryKey: ['initiatives', props.org] })
      router.push(`/${props.org}/initiatives/${n.id}`)
    }
    emit('close')
  } catch (e) { error.value = e instanceof ApiError ? e.message : 'Could not create it.' } finally { busy.value = false }
}
</script>

<template>
  <Modal :title="isProject ? 'New project' : 'New initiative'" width="640px" @close="emit('close')">
    <form id="plan-form" class="space-y-4" @submit.prevent="submit">
      <div class="flex items-end gap-2">
        <Popover :width="236">
          <template #trigger><button type="button" class="btn btn-icon size-10! min-h-0!" aria-label="Icon and colour"><PlanIcon :icon="f.icon" :color="f.color" :size="28" /></button></template>
          <div class="p-2">
            <div class="mb-2 grid grid-cols-6 gap-1">
              <button v-for="(_, k) in icons" :key="k" type="button" class="flex size-8 items-center justify-center rounded-md hover:bg-hover" :class="f.icon === k && 'bg-selected'" :aria-label="k" @click="f.icon = k">
                <PlanIcon :icon="k" :color="f.color" :size="24" />
              </button>
            </div>
            <div class="grid grid-cols-10 gap-1">
              <button v-for="c in colors" :key="c" type="button" class="size-5 rounded-full ring-offset-2 ring-offset-[var(--overlay)]" :class="f.color === c && 'ring-2 ring-focus'" :style="{ background: c }" :aria-label="c" @click="f.color = c" />
            </div>
          </div>
        </Popover>
        <label class="block flex-1"><span class="field-label">Name <span class="text-danger">*</span></span><input v-model="f.name" class="input" required maxlength="100" autofocus /></label>
      </div>
      <label class="block"><span class="field-label">Summary</span><input v-model="f.summary" class="input" maxlength="255" placeholder="One line on what this is for" /></label>
      <div class="grid grid-cols-2 gap-4 max-sm:grid-cols-1">
        <label class="block"><span class="field-label">Status</span>
          <select v-model="f.status" class="input"><option v-for="s in (isProject ? projectStatuses : initiativeStatuses)" :key="s.k" :value="s.k">{{ s.label }}</option></select>
        </label>
        <label class="block"><span class="field-label">{{ isProject ? 'Lead' : 'Owner' }}</span>
          <select v-model="f.person" class="input"><option value="">Nobody</option><option v-for="m in members.data.value" :key="m.id" :value="m.id">{{ m.display_name }}</option></select>
        </label>
        <label v-if="isProject" class="block"><span class="field-label">Priority</span>
          <select v-model.number="f.priority" class="input"><option v-for="p in priorities" :key="p.v" :value="p.v">{{ p.label }}</option></select>
        </label>
        <label v-if="isProject" class="block"><span class="field-label">Initiative</span>
          <select v-model="f.initiative" class="input"><option value="">None</option><option v-for="n in initiatives.data.value" :key="n.id" :value="n.id">{{ n.name }}</option></select>
        </label>
        <label v-if="isProject" class="block"><span class="field-label">Start date</span><input v-model="f.start_date" type="date" class="input" /></label>
        <label class="block"><span class="field-label">Target date</span><input v-model="f.target_date" type="date" class="input" /></label>
      </div>
      <p v-if="error" class="text-sm text-danger" role="alert">{{ error }}</p>
    </form>
    <template #footer="{ close }">
      <button class="btn btn-subtle" @click="close">Cancel</button>
      <button class="btn btn-primary" form="plan-form" :disabled="busy || !f.name.trim()">Create {{ kind }}</button>
    </template>
  </Modal>
</template>
