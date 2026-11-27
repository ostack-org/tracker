<script setup lang="ts">
// Board settings for space admins: name, columns (statuses and WIP limits),
// the fields cards show, and deleting the board.
import { useQueryClient } from '@tanstack/vue-query'
import { ArrowDown, ArrowUp, GripVertical, Plus, Trash2, X } from 'lucide-vue-next'
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import { ApiError, del, patch, put } from '@/api/client'
import { org as orgPath, useIssueConfig, useLayout } from '@/api/queries'
import { layoutKeys, type Board } from '@/api/types'
import Modal from './Modal.vue'
import Popover from './Popover.vue'
import StatusPill from './StatusPill.vue'

const props = defineProps<{ org: string; board: Board }>()
const emit = defineEmits<{ close: [] }>()
const qc = useQueryClient()
const router = useRouter()
const config = useIssueConfig(() => props.org, () => props.board.space)
const layout = useLayout(() => props.org, () => props.board.space)
const kanban = computed(() => ['kanban', 'scrum'].includes(props.board.type))

const tab = ref<'general' | 'columns' | 'cards'>('general')
const name = ref(props.board.name)
type Col = { key: number; name: string; statuses: string[]; wip_min: number | null; wip_max: number | null }
let seq = 0
const cols = ref<Col[]>(props.board.columns.map((c) => ({ key: seq++, name: c.name, statuses: c.statuses.map((s) => s.id), wip_min: c.wip_min, wip_max: c.wip_max })))
const cardFields = ref([...props.board.settings.card_fields])
const error = ref('')
const saving = ref(false)

const statuses = computed(() => config.data.value?.statuses ?? [])
const status = (id: string) => statuses.value.find((s) => s.id === id)
const unmapped = computed(() => statuses.value.filter((s) => !cols.value.some((c) => c.statuses.includes(s.id))))
function addColumn() { cols.value.push({ key: seq++, name: 'New column', statuses: [], wip_min: null, wip_max: null }) }
const swap = <T,>(a: T[], i: number, j: number) => { const t = a[i]!; a[i] = a[j]!; a[j] = t }
const move = (i: number, d: number) => swap(cols.value, i, i + d)
function mapStatus(c: Col, id: string) { cols.value.forEach((x) => (x.statuses = x.statuses.filter((s) => s !== id))); c.statuses.push(id) }

// Drag a column's handle to reorder.
const dragging = ref<number | null>(null)
function dropOn(i: number) {
  const from = dragging.value
  dragging.value = null
  if (from === null || from === i) return
  const [c] = cols.value.splice(from, 1)
  cols.value.splice(i, 0, c!)
}

const cardOptions = computed(() => [
  ...(['priority', 'due_date', 'start_date', 'parent', 'labels'] as const).map((k) => ({ key: k as string, name: layoutKeys[k] })),
  ...(layout.data.value?.fields ?? []).filter((f) => f.type !== 'user').map((f) => ({ key: f.id, name: f.name })),
])
const cardName = (k: string) => cardOptions.value.find((o) => o.key === k)?.name ?? 'Removed field'
const moveCard = (i: number, d: number) => swap(cardFields.value, i, i + d)

const base = computed(() => `${orgPath(props.org)}/boards/${props.board.id}`)
async function save() {
  error.value = ''
  if (!name.value.trim()) { error.value = 'The board needs a name.'; tab.value = 'general'; return }
  if (kanban.value && (!cols.value.length || cols.value.some((c) => !c.name.trim()))) { error.value = 'Every column needs a name.'; tab.value = 'columns'; return }
  saving.value = true
  try {
    await patch(base.value, { name: name.value.trim(), settings: { card_fields: cardFields.value } })
    if (kanban.value) await put(base.value + '/columns', { columns: cols.value.map((c) => ({ name: c.name.trim(), statuses: c.statuses, wip_min: c.wip_min || null, wip_max: c.wip_max || null })) })
    await Promise.all([qc.invalidateQueries({ queryKey: ['board', props.org, props.board.id] }), qc.invalidateQueries({ queryKey: ['cards', props.org, props.board.id] }), qc.invalidateQueries({ queryKey: ['boards', props.org] })])
    emit('close')
  } catch (e) {
    error.value = e instanceof ApiError ? e.message : 'Could not save the board.'
  } finally { saving.value = false }
}
async function remove() {
  if (!confirm(`Delete the board “${props.board.name}”? Work items stay in the space.`)) return
  try {
    await del(base.value)
    await qc.invalidateQueries({ queryKey: ['boards', props.org] })
    router.replace(`/${props.org}/spaces/${props.board.space}/list`)
    emit('close')
  } catch (e) { error.value = e instanceof ApiError ? e.message : 'Could not delete the board.' }
}
const tabs = computed(() => [{ k: 'general', label: 'General' }, ...(kanban.value ? [{ k: 'columns', label: 'Columns' }] : []), { k: 'cards', label: 'Card fields' }] as { k: typeof tab.value; label: string }[])
</script>

<template>
  <Modal title="Board settings" width="760px" @close="emit('close')">
    <div class="mb-4 flex gap-1 border-b border-border">
      <button v-for="t in tabs" :key="t.k" class="tab" :aria-selected="tab === t.k" @click="tab = t.k">{{ t.label }}</button>
    </div>

    <div v-if="tab === 'general'" class="space-y-6">
      <label class="block"><span class="field-label">Name</span><input v-model="name" class="input" maxlength="80" /></label>
      <div class="rounded-lg border border-danger/40 p-4">
        <h3 class="font-medium text-text">Delete this board</h3>
        <p class="mt-1 text-sm text-subtle">The board and its columns go away. Its work items and sprints stay in the space.</p>
        <button class="btn btn-danger mt-3" @click="remove"><Trash2 :size="16" /> Delete board</button>
      </div>
    </div>

    <div v-else-if="tab === 'columns'">
      <p class="mb-3 text-sm text-subtle">Each status belongs to one column. Cards in an unmapped status don’t show on the board.</p>
      <div class="flex gap-3 overflow-x-auto pb-3">
        <div v-for="(c, i) in cols" :key="c.key" class="flex w-56 shrink-0 flex-col rounded-lg bg-sunken p-2" :class="dragging === i && 'opacity-50'"
          @dragover.prevent @drop="dropOn(i)">
          <div class="flex items-center gap-1">
            <span class="cursor-grab text-subtlest" draggable="true" title="Drag to reorder" @dragstart="dragging = i" @dragend="dragging = null"><GripVertical :size="16" /></span>
            <input v-model="c.name" class="h-7 min-w-0 flex-1 rounded-md bg-transparent px-1 text-xs font-semibold uppercase tracking-wide text-subtle hover:bg-hover focus:bg-input focus:ring-1 focus:ring-focus" style="outline: none" :aria-label="`Column ${i + 1} name`" />
            <button class="btn btn-subtle btn-icon size-7! min-h-0!" :disabled="i === 0" aria-label="Move left" @click="move(i, -1)"><ArrowUp :size="14" class="-rotate-90" /></button>
            <button class="btn btn-subtle btn-icon size-7! min-h-0!" :disabled="i === cols.length - 1" aria-label="Move right" @click="move(i, 1)"><ArrowDown :size="14" class="-rotate-90" /></button>
          </div>
          <div class="mt-2 flex min-h-12 flex-col gap-1">
            <div v-for="id in c.statuses" :key="id" class="group flex items-center gap-1 rounded-md bg-surface px-2 py-1.5">
              <StatusPill v-if="status(id)" :name="status(id)!.name" :category="status(id)!.category" /><span v-else class="text-sm text-subtle">Unknown</span>
              <button class="ml-auto text-subtle opacity-0 group-hover:opacity-100" :aria-label="`Unmap ${status(id)?.name}`" @click="c.statuses = c.statuses.filter((s) => s !== id)"><X :size="14" /></button>
            </div>
          </div>
          <Popover :width="220">
            <template #trigger><button class="btn btn-subtle mt-1 w-full justify-start text-sm"><Plus :size="14" /> Add status</button></template>
            <template #default="{ close }">
              <button v-for="s in statuses.filter((s) => !c.statuses.includes(s.id))" :key="s.id" class="menu-item" @click="close(); mapStatus(c, s.id)">
                <StatusPill :name="s.name" :category="s.category" />
                <span v-if="!unmapped.includes(s)" class="ml-auto text-xs text-subtlest">moves here</span>
              </button>
              <p v-if="statuses.length === c.statuses.length" class="px-3 py-1.5 text-sm text-subtlest">All statuses are here</p>
            </template>
          </Popover>
          <div class="mt-2 grid grid-cols-2 gap-2 border-t border-border pt-2">
            <label class="text-xs text-subtlest">Min<input v-model.number="c.wip_min" type="number" min="0" class="input mt-0.5 h-7! text-sm" placeholder="–" /></label>
            <label class="text-xs text-subtlest">Max<input v-model.number="c.wip_max" type="number" min="0" class="input mt-0.5 h-7! text-sm" placeholder="–" /></label>
          </div>
          <button class="btn btn-subtle mt-2 justify-start text-sm text-subtle" :disabled="cols.length === 1" @click="cols.splice(i, 1)"><Trash2 :size="14" /> Delete column</button>
        </div>
        <button class="btn h-auto w-40 shrink-0 flex-col justify-center border-dashed" :disabled="cols.length >= 30" @click="addColumn"><Plus :size="18" /> Add column</button>
      </div>
      <div v-if="unmapped.length" class="mt-2 rounded-lg bg-sunken p-3">
        <p class="mb-2 text-xs font-medium text-subtlest">Unmapped statuses</p>
        <div class="flex flex-wrap gap-1.5"><StatusPill v-for="s in unmapped" :key="s.id" :name="s.name" :category="s.category" /></div>
      </div>
    </div>

    <div v-else class="space-y-4">
      <p class="text-sm text-subtle">Pick what each card shows under its title, in order. Type, key, title and assignee always show.</p>
      <div class="flex flex-col gap-1">
        <div v-for="(k, i) in cardFields" :key="k" class="flex items-center gap-2 rounded-md border border-border px-3 py-2">
          <span class="flex-1 text-sm">{{ cardName(k) }}</span>
          <button class="btn btn-subtle btn-icon size-7! min-h-0!" :disabled="i === 0" aria-label="Move up" @click="moveCard(i, -1)"><ArrowUp :size="14" /></button>
          <button class="btn btn-subtle btn-icon size-7! min-h-0!" :disabled="i === cardFields.length - 1" aria-label="Move down" @click="moveCard(i, 1)"><ArrowDown :size="14" /></button>
          <button class="btn btn-subtle btn-icon size-7! min-h-0!" :aria-label="`Remove ${cardName(k)}`" @click="cardFields.splice(i, 1)"><X :size="14" /></button>
        </div>
        <p v-if="!cardFields.length" class="text-sm text-subtlest">Cards show only the title.</p>
      </div>
      <Popover :width="240">
        <template #trigger><button class="btn" :disabled="cardFields.length >= 20"><Plus :size="16" /> Add field</button></template>
        <template #default="{ close }">
          <button v-for="o in cardOptions.filter((o) => !cardFields.includes(o.key))" :key="o.key" class="menu-item" @click="close(); cardFields.push(o.key)">{{ o.name }}</button>
          <p v-if="cardOptions.every((o) => cardFields.includes(o.key))" class="px-3 py-1.5 text-sm text-subtlest">Every field is on the card</p>
        </template>
      </Popover>
    </div>

    <p v-if="error" class="mt-4 text-sm text-danger" role="alert">{{ error }}</p>
    <template #footer="{ close }">
      <button class="btn btn-subtle" @click="close">Cancel</button>
      <button class="btn btn-primary" :disabled="saving" @click="save">{{ saving ? 'Saving…' : 'Save' }}</button>
    </template>
  </Modal>
</template>
