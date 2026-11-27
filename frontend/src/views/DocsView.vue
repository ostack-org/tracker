<script setup lang="ts">
// The Documents tab: groups of documents on the left, the open one on the right.
// Drag a document onto a group (or between documents) to move it; drag group
// headers to reorder groups.
import { useQueryClient } from '@tanstack/vue-query'
import { ChevronDown, ChevronRight, EyeOff, FilePlus, FileText, FolderPlus, MoreHorizontal, Pencil, Plus, Search, Trash2 } from 'lucide-vue-next'
import { computed, nextTick, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { del, patch, post, put } from '@/api/client'
import { org as orgPath, useDocTree, useSpace } from '@/api/queries'
import { atLeast, type Doc, type DocGroup, type DocSummary } from '@/api/types'
import DocEditor from '@/components/DocEditor.vue'
import Popover from '@/components/Popover.vue'

const props = defineProps<{ org: string; space: string; doc?: string }>()
const router = useRouter()
const qc = useQueryClient()
const spaceInfo = useSpace(() => props.org, () => props.space)
const tree = useDocTree(() => props.org, () => props.space)
const canEdit = computed(() => atLeast(spaceInfo.data.value?.permission, 'edit'))
const base = computed(() => `${orgPath(props.org)}/spaces/${props.space}`)
const here = computed(() => `/${props.org}/spaces/${props.space}/docs`)
const refresh = () => qc.invalidateQueries({ queryKey: ['docs', props.org, props.space] })

const q = ref('')
const groups = computed(() => tree.data.value?.groups ?? [])
const docs = computed(() => {
  const t = q.value.trim().toLowerCase()
  return (tree.data.value?.documents ?? []).filter((d) => !t || (d.title || 'untitled').toLowerCase().includes(t))
})
const inGroup = (g: string | null) => docs.value.filter((d) => d.group_id === g)
const collapsed = ref<Record<string, boolean>>({})

// Open the first document when none is chosen.
watch([() => props.doc, () => tree.data.value], ([d, t]) => {
  if (!d && t?.documents.length) router.replace(`${here.value}/${t.documents[0]!.id}`)
}, { immediate: true })

const fresh = ref('')
async function newDoc(group: string | null = null) {
  const d = await post<Doc>(`${base.value}/documents`, { title: '', group_id: group })
  if (group) collapsed.value[group] = false
  fresh.value = d.id
  await refresh(); qc.invalidateQueries({ queryKey: ['space', props.org, props.space] })
  router.push(`${here.value}/${d.id}`)
}

// Groups: created and renamed in place.
const renaming = ref(''), name = ref('')
async function newGroup() {
  const g = await post<DocGroup>(`${base.value}/document-groups`, { name: 'New group' })
  await refresh()
  startRename(g)
}
async function startRename(g: DocGroup) {
  renaming.value = g.id; name.value = g.name
  await nextTick(); (document.querySelector('[data-rename]') as HTMLInputElement | null)?.select()
}
async function finishRename() {
  const id = renaming.value, n = name.value.trim()
  renaming.value = ''
  if (id && n && n !== groups.value.find((g) => g.id === id)?.name) { await patch(`${base.value}/document-groups/${id}`, { name: n }); refresh() }
}
async function removeGroup(g: DocGroup) {
  const n = inGroup(g.id).length
  if (!confirm(`Delete the group “${g.name}”?${n ? ` Its ${n} document${n > 1 ? 's' : ''} will be kept, without a group.` : ''}`)) return
  await del(`${base.value}/document-groups/${g.id}`); refresh()
}
async function hideTab() {
  await put(`${base.value}/documents-tab`, { enabled: false })
  qc.invalidateQueries({ queryKey: ['space'] }); qc.invalidateQueries({ queryKey: ['spaces'] })
  router.push(`/${props.org}/spaces/${props.space}`)
}

// Drag and drop. Positions are spaced numbers; a move takes the midpoint of
// its new neighbours.
type Drag = { kind: 'doc'; id: string } | { kind: 'group'; id: string }
const drag = ref<Drag | null>(null)
const over = ref('') // 'doc:<id>' (insert before), 'end:<group|none>' or 'group:<id>' (before group)
const between = (a?: number, b?: number) => (a == null && b == null ? 1024 : a == null ? b! - 1024 : b == null ? a + 1024 : (a + b) / 2)
function start(e: DragEvent, d: Drag) {
  if (!canEdit.value) return e.preventDefault()
  drag.value = d; e.dataTransfer!.effectAllowed = 'move'; e.dataTransfer!.setData('text/plain', d.id)
}
function end() { drag.value = null; over.value = '' }
function enter(e: DragEvent, target: string) {
  const d = drag.value
  if (!d || (d.kind === 'group') !== target.startsWith('group:')) return
  e.preventDefault(); e.dataTransfer!.dropEffect = 'move'; over.value = target
}
async function drop() {
  const d = drag.value, target = over.value
  end()
  if (!d || !target) return
  if (d.kind === 'doc') {
    const all = tree.data.value?.documents ?? []
    const [, ref] = target.split(':') as [string, string]
    let group: string | null, pos: number
    if (target.startsWith('doc:')) {
      if (ref === d.id) return
      const t = all.find((x) => x.id === ref)!
      group = t.group_id
      const list = all.filter((x) => x.group_id === group && x.id !== d.id), i = list.findIndex((x) => x.id === ref)
      pos = between(list[i - 1]?.position, t.position)
    } else {
      group = ref === 'none' ? null : ref
      const list = all.filter((x) => x.group_id === group && x.id !== d.id)
      pos = between(list.at(-1)?.position, undefined)
    }
    optimistic((t) => ({ ...t, documents: t.documents.map((x) => (x.id === d.id ? { ...x, group_id: group, position: pos } : x)).sort((a, b) => a.position - b.position) }))
    if (group) collapsed.value[group] = false
    await patch(`${base.value}/documents/${d.id}`, { group_id: group, position: pos })
    qc.invalidateQueries({ queryKey: ['doc', props.org, props.space, d.id] })
  } else {
    const ref = target.slice('group:'.length)
    if (ref === d.id) return
    const list = groups.value.filter((g) => g.id !== d.id)
    const i = ref === 'end' ? list.length : list.findIndex((g) => g.id === ref)
    const pos = between(list[i - 1]?.position, list[i]?.position)
    optimistic((t) => ({ ...t, groups: t.groups.map((g) => (g.id === d.id ? { ...g, position: pos } : g)).sort((a, b) => a.position - b.position) }))
    await patch(`${base.value}/document-groups/${d.id}`, { position: pos })
  }
  refresh()
}
function optimistic(fn: (t: { groups: DocGroup[]; documents: DocSummary[] }) => { groups: DocGroup[]; documents: DocSummary[] }) {
  qc.setQueryData(['docs', props.org, props.space], (t: { groups: DocGroup[]; documents: DocSummary[] } | undefined) => t && fn(t))
}
function deleted() { fresh.value = ''; router.replace(here.value) }
</script>

<template>
  <div class="flex h-full min-h-0 max-md:flex-col">
    <aside class="flex w-72 shrink-0 flex-col border-r border-border bg-panel max-md:max-h-72 max-md:w-full max-md:border-r-0 max-md:border-b">
      <div class="flex items-center gap-1 px-3 pt-3 pb-2">
        <div class="relative min-w-0 flex-1">
          <Search :size="14" class="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 text-subtlest" />
          <input v-model="q" class="input h-7 pl-7 text-[13px]" placeholder="Filter documents" aria-label="Filter documents" />
        </div>
        <template v-if="canEdit">
          <button class="btn btn-subtle btn-icon size-7" title="New document" aria-label="New document" @click="newDoc()"><FilePlus :size="16" /></button>
          <button class="btn btn-subtle btn-icon size-7" title="New group" aria-label="New group" @click="newGroup"><FolderPlus :size="16" /></button>
          <Popover align="end" :width="200">
            <template #trigger><button class="btn btn-subtle btn-icon size-7" aria-label="More"><MoreHorizontal :size="16" /></button></template>
            <template #default="{ close }">
              <button type="button" class="menu-item" @click="close(); hideTab()"><EyeOff :size="16" /> Hide Documents tab</button>
            </template>
          </Popover>
        </template>
      </div>

      <nav class="min-h-0 flex-1 overflow-y-auto px-2 pb-4 text-[13px]" aria-label="Documents" @dragend="end">
        <!-- Ungrouped documents first, then each group. -->
        <div class="min-h-2 rounded-md" :class="over === 'end:none' && 'bg-selected'" @dragover="enter($event, 'end:none')" @drop.prevent="drop">
          <RouterLink v-for="d in inGroup(null)" :key="d.id" :to="`${here}/${d.id}`" draggable="true"
            class="doc-row" :class="[doc === d.id && 'doc-active', over === `doc:${d.id}` && 'doc-drop', drag?.id === d.id && 'opacity-40']"
            @dragstart="start($event, { kind: 'doc', id: d.id })" @dragover.stop="enter($event, `doc:${d.id}`)" @drop.prevent.stop="drop">
            <FileText :size="15" class="shrink-0 text-subtle" /><span class="truncate" :class="!d.title && 'text-subtlest'">{{ d.title || 'Untitled' }}</span>
          </RouterLink>
        </div>

        <section v-for="g in groups" :key="g.id" class="mt-2 rounded-md" :class="over === `end:${g.id}` && 'bg-selected'"
          @dragover="enter($event, `end:${g.id}`)" @drop.prevent="drop">
          <div class="group/g flex h-7 items-center gap-1 rounded-md pr-1 hover:bg-hover" :class="over === `group:${g.id}` && 'shadow-[inset_0_2px_0_var(--brand)]'"
            :draggable="canEdit && renaming !== g.id" @dragstart="start($event, { kind: 'group', id: g.id })" @dragover="enter($event, `group:${g.id}`)" @drop.prevent.stop="drop">
            <button class="flex min-w-0 flex-1 cursor-pointer items-center gap-1 pl-1 text-left text-xs font-semibold text-subtle" @click="collapsed[g.id] = !collapsed[g.id]">
              <component :is="collapsed[g.id] ? ChevronRight : ChevronDown" :size="14" class="shrink-0" />
              <input v-if="renaming === g.id" v-model="name" data-rename class="input h-6 px-1 text-xs" maxlength="100" aria-label="Group name"
                @click.stop @keydown.enter.prevent="finishRename" @keydown.esc.prevent="renaming = ''" @blur="finishRename" />
              <span v-else class="truncate">{{ g.name }}</span>
              <span v-if="renaming !== g.id" class="ml-1 font-normal text-subtlest">{{ inGroup(g.id).length }}</span>
            </button>
            <template v-if="canEdit && renaming !== g.id">
              <button class="btn btn-subtle btn-icon size-6 opacity-0 group-hover/g:opacity-100 focus:opacity-100" :title="`New document in ${g.name}`" :aria-label="`New document in ${g.name}`" @click="newDoc(g.id)"><Plus :size="14" /></button>
              <Popover align="end" :width="180">
                <template #trigger><button class="btn btn-subtle btn-icon size-6 opacity-0 group-hover/g:opacity-100 focus:opacity-100" :aria-label="`${g.name} actions`"><MoreHorizontal :size="14" /></button></template>
                <template #default="{ close }">
                  <button type="button" class="menu-item" @click="close(); startRename(g)"><Pencil :size="16" /> Rename</button>
                  <button type="button" class="menu-item text-danger" @click="close(); removeGroup(g)"><Trash2 :size="16" /> Delete group</button>
                </template>
              </Popover>
            </template>
          </div>
          <div v-if="!collapsed[g.id]" class="pb-1 pl-3">
            <RouterLink v-for="d in inGroup(g.id)" :key="d.id" :to="`${here}/${d.id}`" draggable="true"
              class="doc-row" :class="[doc === d.id && 'doc-active', over === `doc:${d.id}` && 'doc-drop', drag?.id === d.id && 'opacity-40']"
              @dragstart="start($event, { kind: 'doc', id: d.id })" @dragover.stop="enter($event, `doc:${d.id}`)" @drop.prevent.stop="drop">
              <FileText :size="15" class="shrink-0 text-subtle" /><span class="truncate" :class="!d.title && 'text-subtlest'">{{ d.title || 'Untitled' }}</span>
            </RouterLink>
            <p v-if="!inGroup(g.id).length" class="px-2 py-1 text-xs text-subtlest">{{ q ? 'No matches' : canEdit ? 'Drag documents here' : 'Empty' }}</p>
          </div>
        </section>
        <div v-if="drag?.kind === 'group'" class="h-6 rounded-md" :class="over === 'group:end' && 'shadow-[inset_0_2px_0_var(--brand)]'" @dragover="enter($event, 'group:end')" @drop.prevent="drop" />
        <p v-if="tree.data.value && !tree.data.value.documents.length && !groups.length" class="px-2 py-3 text-subtlest">No documents yet.</p>
      </nav>
    </aside>

    <main class="min-h-0 min-w-0 flex-1 overflow-y-auto">
      <DocEditor v-if="doc" :key="doc" :org="org" :space="space" :id="doc" :can-edit="canEdit" :groups="groups" :fresh="fresh === doc" @deleted="deleted" />
      <div v-else-if="tree.data.value && !tree.data.value.documents.length" class="grid h-full place-items-center p-6">
        <div class="max-w-sm text-center">
          <FileText :size="32" class="mx-auto mb-3 text-subtlest" :stroke-width="1.5" />
          <h2 class="mb-1 text-base font-semibold text-text">Write it down</h2>
          <p class="mb-4 text-sm text-subtle">Specs, plans and notes for this space, in markdown. Group them however you like.</p>
          <div v-if="canEdit" class="flex justify-center gap-2">
            <button class="btn btn-primary" @click="newDoc()"><Plus :size="16" :stroke-width="2.5" /> New document</button>
            <button class="btn" @click="newGroup"><FolderPlus :size="16" /> New group</button>
          </div>
        </div>
      </div>
    </main>
  </div>
</template>

<style scoped>
@reference '../style.css';
.doc-row { @apply flex h-7 items-center gap-2 rounded-md px-2 text-text transition-colors hover:bg-hover; }
.doc-active { @apply bg-selected text-selected-text hover:bg-selected; }
.doc-drop { box-shadow: inset 0 2px 0 var(--brand); }
</style>
