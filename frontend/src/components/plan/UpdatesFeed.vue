<script setup lang="ts">
// Status updates: a health call and a short write-up. The latest sets the
// project's or initiative's health.
import { useQueryClient } from '@tanstack/vue-query'
import { Trash2 } from 'lucide-vue-next'
import { defineAsyncComponent, ref } from 'vue'
import { ApiError, del, post } from '@/api/client'
import { org as orgPath, useUpdates } from '@/api/queries'
import type { Health } from '@/api/types'
import { ago, dateTime } from '@/lib/format'
import { healths } from '@/lib/plan'
import Avatar from '../Avatar.vue'
import HealthBadge from './HealthBadge.vue'
const RichText = defineAsyncComponent(() => import('../RichText.vue'))

const props = defineProps<{ org: string; kind: 'projects' | 'initiatives'; id: string; canWrite: boolean }>()
const qc = useQueryClient()
const updates = useUpdates(() => props.org, props.kind, () => props.id)
const writing = ref(false)
const health = ref<Health>('on_track')
const body = ref('')
const error = ref('')
const busy = ref(false)
const refresh = () => Promise.all([qc.invalidateQueries({ queryKey: ['updates', props.org, props.kind, props.id] }),
  qc.invalidateQueries({ queryKey: [props.kind === 'projects' ? 'project' : 'initiative', props.org] }),
  qc.invalidateQueries({ queryKey: [props.kind, props.org] })])
async function submit() {
  error.value = ''
  busy.value = true
  try {
    await post(`${orgPath(props.org)}/${props.kind}/${props.id}/updates`, { health: health.value, body: body.value })
    body.value = ''; writing.value = false
    await refresh()
  } catch (e) { error.value = e instanceof ApiError ? e.message : 'Could not post the update.' } finally { busy.value = false }
}
async function remove(id: string) {
  if (!confirm('Delete this update?')) return
  await del(`${orgPath(props.org)}/updates/${id}`)
  await refresh()
}
</script>

<template>
  <div>
    <div v-if="canWrite" class="mb-6">
      <button v-if="!writing" class="w-full rounded-lg border border-border px-4 py-3 text-left text-sm text-subtlest hover:bg-hover" @click="writing = true">Write an update…</button>
      <div v-else class="rounded-lg border border-border p-3">
        <div class="mb-2 flex flex-wrap gap-1" role="radiogroup" aria-label="Health">
          <button v-for="h in healths" :key="h.k" type="button" role="radio" :aria-checked="health === h.k"
            class="inline-flex h-7 items-center gap-1.5 rounded-md border px-2 text-sm" :class="health === h.k ? 'border-border-bold bg-selected text-text' : 'border-transparent text-subtle hover:bg-hover'"
            @click="health = h.k"><span class="size-2 rounded-full" :style="{ background: h.color }" />{{ h.label }}</button>
        </div>
        <RichText v-model="body" variant="field" autofocus placeholder="What changed, what's next, any risks?" />
        <p v-if="error" class="mt-2 text-sm text-danger" role="alert">{{ error }}</p>
        <div class="mt-2 flex justify-end gap-2">
          <button class="btn btn-subtle" @click="writing = false">Cancel</button>
          <button class="btn btn-primary" :disabled="busy" @click="submit">Post update</button>
        </div>
      </div>
    </div>
    <p v-if="updates.data.value && !updates.data.value.length" class="py-6 text-center text-sm text-subtlest">No updates yet.</p>
    <ol class="space-y-4">
      <li v-for="u in updates.data.value" :key="u.id" class="group rounded-lg border border-border p-4">
        <div class="mb-2 flex items-center gap-2 text-sm">
          <HealthBadge :health="u.health" />
          <span class="text-subtlest">·</span>
          <Avatar :person="u.author" :size="20" /><span class="text-text">{{ u.author?.display_name ?? 'Someone' }}</span>
          <span class="text-subtlest" :title="dateTime(u.created_at)">{{ ago(u.created_at) }}</span>
          <button v-if="u.can_delete" class="btn btn-subtle btn-icon btn-sm ml-auto invisible text-subtle group-hover:visible" aria-label="Delete update" @click="remove(u.id)"><Trash2 :size="14" /></button>
        </div>
        <RichText v-if="u.body" :model-value="u.body" :editable="false" />
      </li>
    </ol>
  </div>
</template>
