<script setup lang="ts">
// One document: title and markdown body, saved as you type. Keyed by id in
// DocsView, so switching documents flushes the pending save on unmount.
import { useQueryClient } from '@tanstack/vue-query'
import { Check, Ellipsis, Folder, FolderMinus, Trash2 } from 'lucide-vue-next'
import { computed, defineAsyncComponent, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { ApiError, del, patch } from '@/api/client'
import { org as orgPath, useDoc } from '@/api/queries'
import type { Doc, DocGroup, DocTree } from '@/api/types'
import { ago } from '@/lib/format'
import Popover from './Popover.vue'
const RichText = defineAsyncComponent(() => import('./RichText.vue'))

const props = defineProps<{ org: string; space: string; id: string; canEdit: boolean; groups: DocGroup[]; fresh?: boolean }>()
const emit = defineEmits<{ deleted: [] }>()
const qc = useQueryClient()
const doc = useDoc(() => props.org, () => props.space, () => props.id)
const url = computed(() => `${orgPath(props.org)}/spaces/${props.space}/documents/${props.id}`)
const treeKey = computed(() => ['docs', props.org, props.space])

const title = ref(''), body = ref(''), loaded = ref(false)
watch(() => doc.data.value, (d) => { if (d && !loaded.value) { title.value = d.title; body.value = d.body; loaded.value = true } }, { immediate: true })

// Saves run one after another, each with the version the previous returned,
// shortly after typing stops and when the page is left.
const state = ref<'' | 'saving' | 'saved' | 'error'>('')
let timer: ReturnType<typeof setTimeout> | undefined, queue = Promise.resolve()
let sent = { title: '', body: '' }, version = 0
watch(() => doc.data.value, (d) => { if (d) { version = Math.max(version, d.version); if (!state.value) sent = { title: d.title, body: d.body } } }, { immediate: true })
watch([title, body], () => {
  if (!loaded.value) return
  clearTimeout(timer); timer = setTimeout(save, 800)
  // The list shows the new title right away.
  qc.setQueryData<DocTree>(treeKey.value, (t) => t && { ...t, documents: t.documents.map((d) => (d.id === props.id ? { ...d, title: title.value.trim() } : d)) })
})
function save() {
  clearTimeout(timer)
  if (!loaded.value || !props.canEdit) return
  const next = { title: title.value.trim(), body: body.value }
  const changes: Record<string, string> = {}
  if (next.title !== sent.title) changes.title = next.title
  if (next.body !== sent.body) changes.body = next.body
  if (!Object.keys(changes).length) return
  sent = next; state.value = 'saving'
  queue = queue.then(async () => {
    try {
      const d = await patch<Doc>(url.value, { version, ...changes })
      version = d.version
      qc.setQueryData(['doc', props.org, props.space, props.id], d)
      if (sent === next) { state.value = 'saved'; qc.invalidateQueries({ queryKey: treeKey.value }) }
    } catch (e) {
      sent = { title: '', body: '\u0000' } // forces the next save to resend both
      state.value = 'error'; error.value = e instanceof ApiError ? e.message : String(e)
      qc.invalidateQueries({ queryKey: ['doc', props.org, props.space, props.id] }) // picks up the current version
    }
  })
}
const error = ref('')
onBeforeUnmount(save)
const flush = () => save()
onMounted(() => window.addEventListener('beforeunload', flush))
onBeforeUnmount(() => window.removeEventListener('beforeunload', flush))

// A new document starts with the cursor in its title.
const titleEl = ref<HTMLTextAreaElement>()
const editor = ref<{ focus: () => void }>()
watch(loaded, async (l) => { if (l && props.fresh) { await nextTick(); titleEl.value?.focus() } }, { immediate: true })

async function move(group: string | null) {
  save(); await queue
  const d = await patch<Doc>(url.value, { group_id: group })
  version = d.version; qc.setQueryData(['doc', props.org, props.space, props.id], d)
  qc.invalidateQueries({ queryKey: treeKey.value })
}
async function remove() {
  if (!confirm(`Delete “${title.value.trim() || 'Untitled'}”? This can't be undone.`)) return
  clearTimeout(timer); loaded.value = false
  await queue; await del(url.value)
  qc.invalidateQueries({ queryKey: treeKey.value }); emit('deleted')
}
const groupName = computed(() => props.groups.find((g) => g.id === doc.data.value?.group_id)?.name)
</script>

<template>
  <article class="mx-auto w-full max-w-[760px] px-10 pt-8 pb-24 max-sm:px-4">
    <p v-if="doc.isError.value" class="text-danger">{{ doc.error.value?.message }}</p>
    <template v-else-if="loaded">
      <div class="mb-2 flex h-6 items-center gap-2 text-xs text-subtlest">
        <span v-if="groupName" class="flex items-center gap-1"><Folder :size="12" /> {{ groupName }}</span>
        <span v-if="groupName">·</span>
        <span v-if="doc.data.value">Edited {{ ago(doc.data.value.updated_at) }}<template v-if="doc.data.value.updated_by"> by {{ doc.data.value.updated_by.display_name }}</template></span>
        <span class="ml-auto flex items-center gap-1" :class="state === 'error' && 'text-danger'" aria-live="polite">
          <template v-if="state === 'saving'">Saving…</template>
          <template v-else-if="state === 'saved'"><Check :size="12" :stroke-width="2.5" /> Saved</template>
          <template v-else-if="state === 'error'" ><span :title="error">Couldn’t save. Keep typing to retry.</span></template>
        </span>
        <Popover v-if="canEdit" align="end" :width="220">
          <template #trigger><button class="btn btn-subtle btn-icon -my-1 size-7" aria-label="Document actions"><Ellipsis :size="16" /></button></template>
          <template #default="{ close }">
            <div class="menu-heading">Move to group</div>
            <button v-for="g in groups" :key="g.id" type="button" class="menu-item" :aria-selected="doc.data.value?.group_id === g.id" @click="close(); move(g.id)">
              <Folder :size="16" /> <span class="flex-1 truncate">{{ g.name }}</span><Check v-if="doc.data.value?.group_id === g.id" :size="16" />
            </button>
            <button v-if="doc.data.value?.group_id" type="button" class="menu-item" @click="close(); move(null)"><FolderMinus :size="16" /> No group</button>
            <p v-if="!groups.length" class="px-3 py-1.5 text-sm text-subtlest">No groups yet</p>
            <div class="my-1 border-t border-border" />
            <button type="button" class="menu-item text-danger" @click="close(); remove()"><Trash2 :size="16" /> Delete document</button>
          </template>
        </Popover>
      </div>
      <textarea ref="titleEl" v-model="title" rows="1" :readonly="!canEdit" maxlength="255" placeholder="Untitled" aria-label="Title"
        class="mb-3 field-sizing-content w-full resize-none bg-transparent text-[28px] leading-9 font-semibold tracking-tight text-text outline-none placeholder:text-subtlest"
        @keydown.enter.prevent="editor?.focus()" @blur="save" />
      <RichText ref="editor" v-model="body" variant="page" :editable="canEdit" :placeholder="canEdit ? 'Start writing… Type # for a heading, - for a list, [ ] for a checklist' : 'Empty'" @blur="save" />
    </template>
    <div v-else class="space-y-3"><div class="h-9 w-2/3 animate-pulse rounded-md bg-hover" /><div class="h-4 w-full animate-pulse rounded bg-hover" /><div class="h-4 w-5/6 animate-pulse rounded bg-hover" /></div>
  </article>
</template>
