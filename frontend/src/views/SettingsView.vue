<script setup lang="ts">
// Organization settings hold the templates every space starts from; space
// settings add their own fields, types, statuses and priorities on top, and
// may reorder or hide fields without touching the template.
import { useQueryClient } from '@tanstack/vue-query'
import { ArrowDown, ArrowUp, Eye, EyeOff, Pencil, Plus, RotateCcw, Trash2, X } from 'lucide-vue-next'
import { computed, ref, watch } from 'vue'
import { ApiError, del, patch, post, put } from '@/api/client'
import { org as orgPath, useIssueConfig, useLayout, useSpace } from '@/api/queries'
import { atLeast, layoutKeys, type Category, type Field, type FieldOption, type FieldType } from '@/api/types'
import { useSession } from '@/stores/session'
import Modal from '@/components/Modal.vue'
import PriorityIcon from '@/components/PriorityIcon.vue'
import StatusPill from '@/components/StatusPill.vue'
import TypeIcon from '@/components/TypeIcon.vue'

const props = defineProps<{ org: string; space?: string }>()
const qc = useQueryClient()
const session = useSession()
const sp = computed(() => props.space ?? '')
const spaceQ = useSpace(() => props.org, () => sp.value)
const config = useIssueConfig(() => props.org, sp)
const layout = useLayout(() => props.org, sp)
const canWrite = computed(() => (props.space
  ? atLeast(spaceQ.data.value?.permission, 'admin')
  : ['owner', 'admin'].includes(session.orgs.find((o) => o.subdomain === props.org)?.role ?? '')))
// In a space, template rows are shown but only its own rows change.
const mine = (r: { space_specific: boolean }) => canWrite.value && (!props.space || r.space_specific)

const section = ref<'fields' | 'types' | 'statuses' | 'priorities'>('fields')
const sections = [
  { k: 'fields', label: 'Fields and layout' }, { k: 'types', label: 'Work types' },
  { k: 'statuses', label: 'Statuses' }, { k: 'priorities', label: 'Priorities' },
] as const
const error = ref('')
const api = orgPath(props.org)
const q = (extra = '') => (props.space ? `?space=${props.space}${extra}` : extra ? `?${extra.slice(1)}` : '')
async function act(f: () => Promise<unknown>) {
  error.value = ''
  try {
    await f()
    await Promise.all(['issue-config', 'layout', 'board', 'cards', 'issue'].map((k) => qc.invalidateQueries({ queryKey: [k] })))
    return true
  } catch (e) {
    error.value = e instanceof ApiError ? e.message : 'Something went wrong.'
    return false
  }
}

// Layout: the order and visibility of a work item's optional fields.
const items = computed(() => layout.data.value?.items ?? [])
const fieldById = (id: string) => layout.data.value?.fields.find((f) => f.id === id)
const itemName = (k: string) => (layoutKeys as Record<string, string>)[k] ?? fieldById(k)?.name ?? k
function saveLayout(next: { key: string; hidden: boolean }[]) {
  return act(() => put(`${api}/field-layout${q()}`, { items: next }))
}
function moveItem(i: number, d: number) {
  const a = items.value.map((x) => ({ ...x }))
  const t = a[i]!; a[i] = a[i + d]!; a[i + d] = t
  saveLayout(a)
}
const toggleItem = (i: number) => saveLayout(items.value.map((x, n) => (n === i ? { ...x, hidden: !x.hidden } : x)))
function resetLayout() { if (confirm('Use the organization’s layout again? This space’s order and hidden fields are dropped.')) act(() => del(`${api}/field-layout${q()}`)) }

// Custom fields.
const typeNames: Record<FieldType, string> = { text: 'Text', number: 'Number', date: 'Date', checkbox: 'Checkbox', select: 'Select list', multi_select: 'Multi-select list', user: 'Person', url: 'URL' }
const palette = ['#3b7be0', '#2f9e64', '#d9701c', '#8b5cf6', '#d0343f', '#0b8bb5', '#b88400', '#c43f95']
type Draft = { id?: string; name: string; type: FieldType; description: string; options: FieldOption[] }
const draft = ref<Draft | null>(null)
const newOption = ref('')
const fields = computed(() => config.data.value?.fields ?? [])
const hasPoints = computed(() => fields.value.some((f) => f.name.toLowerCase() === 'story points'))
const editField = (f?: Field) => (draft.value = f ? { id: f.id, name: f.name, type: f.type, description: f.description ?? '', options: f.options.map((o) => ({ ...o })) } : { name: '', type: 'text', description: '', options: [] })
function addOption() {
  const n = newOption.value.trim()
  newOption.value = ''
  if (n && draft.value && !draft.value.options.some((o) => o.name.toLowerCase() === n.toLowerCase())) draft.value.options.push({ id: '', name: n, color: palette[draft.value.options.length % palette.length] })
}
const choice = computed(() => draft.value && ['select', 'multi_select'].includes(draft.value.type))

// Number fields can pick from a scale. Values stay numbers, so totals work.
const steps = (vals: number[]) => vals.map((v) => ({ name: String(v), value: v }))
const scales: { key: string; label: string; steps: { name: string; value: number }[] }[] = [
  { key: 'fibonacci', label: 'Fibonacci', steps: steps([0, 1, 2, 3, 5, 8, 13, 21]) },
  { key: 'modified', label: 'Modified Fibonacci', steps: steps([0, 0.5, 1, 2, 3, 5, 8, 13, 20, 40, 100]) },
  { key: 'linear', label: 'Linear', steps: steps([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]) },
  { key: 'powers', label: 'Powers of 2', steps: steps([1, 2, 4, 8, 16, 32]) },
  { key: 'tshirt', label: 'T-shirt sizes', steps: [['XS', 1], ['S', 2], ['M', 3], ['L', 5], ['XL', 8], ['XXL', 13]].map(([name, value]) => ({ name: name as string, value: value as number })) },
]
const scaleOf = (opts: FieldOption[]) => (!opts.length ? 'free'
  : scales.find((sc) => sc.steps.length === opts.length && sc.steps.every((st, i) => st.name === opts[i]!.name && st.value === opts[i]!.value))?.key ?? 'custom')
const scale = ref('free')
watch(() => draft.value?.id ?? draft.value, () => { if (draft.value) scale.value = scaleOf(draft.value.options) })
function pickScale(k: string) {
  scale.value = k
  if (!draft.value) return
  const sc = scales.find((x) => x.key === k)
  if (sc) draft.value.options = sc.steps.map((st) => ({ id: '', ...st }))
  else if (k === 'free') draft.value.options = []
  else if (!draft.value.options.length) draft.value.options = scales[0]!.steps.map((st) => ({ id: '', ...st }))
}
const scaleText = (f: Field) => f.type === 'number' && f.options.length ? (scales.find((sc) => sc.key === scaleOf(f.options))?.label ?? 'Custom scale') + ': ' + f.options.map((o) => o.name).join(', ') : ''
const scaleError = computed(() => {
  const d = draft.value
  if (!d || d.type !== 'number' || scale.value !== 'custom') return ''
  if (!d.options.length) return 'Add at least one step.'
  if (d.options.some((o) => !String(o.name).trim() || typeof o.value !== 'number' || Number.isNaN(o.value))) return 'Every step needs a label and a number.'
  if (new Set(d.options.map((o) => o.value)).size !== d.options.length) return 'Two steps have the same number.'
  return ''
})
async function saveField() {
  const d = draft.value!
  if (scaleError.value) return
  if (choice.value) addOption()
  const body = {
    space: props.space, name: d.name.trim(), description: d.description.trim() || null,
    ...(choice.value ? { options: d.options.map((o) => ({ ...(o.id ? { id: o.id } : {}), name: o.name, color: o.color })) } : {}),
    ...(d.type === 'number' ? { options: d.options.map((o) => ({ ...(o.id ? { id: o.id } : {}), name: String(o.name).trim(), value: o.value })) } : {}),
  }
  const ok = await act(() => (d.id ? patch(`${api}/fields/${d.id}`, body) : post(`${api}/fields`, { ...body, type: d.type })))
  if (ok) draft.value = null
}
function deleteField(f: Field) {
  if (confirm(`Delete the field “${f.name}”? Its values on every work item are deleted too.`)) act(() => del(`${api}/fields/${f.id}${q()}`))
}
const addPoints = () => act(() => post(`${api}/fields`, { space: props.space, name: 'Story points', type: 'number', description: 'Relative size of the work', options: scales[0]!.steps }))

// Work types, statuses and priorities share one row editor.
type Kind = 'types' | 'statuses' | 'priorities'
const paths: Record<Kind, string> = { types: 'issue-types', statuses: 'statuses', priorities: 'priorities' }
const editing = ref<{ kind: Kind; id: string; name: string } | null>(null)
async function rename() {
  const e = editing.value
  if (!e) return
  editing.value = null
  if (e.name.trim()) await act(() => patch(`${api}/${paths[e.kind]}/${e.id}`, { space: props.space, name: e.name.trim() }))
}
const update = (kind: Kind, id: string, body: object) => act(() => patch(`${api}/${paths[kind]}/${id}`, { space: props.space, ...body }))
function remove(kind: Kind, r: { id: string; name: string }) {
  if (confirm(`Delete “${r.name}”?`)) act(() => del(`${api}/${paths[kind]}/${r.id}${q()}`))
}
const adding = ref<{ kind: Kind; name: string; level: number; category: Category; color: string } | null>(null)
const startAdd = (kind: Kind) => (adding.value = { kind, name: '', level: 0, category: 'in_progress', color: palette[0]! })
async function add() {
  const a = adding.value!
  if (!a.name.trim()) return
  const body = { space: props.space, name: a.name.trim(),
    ...(a.kind === 'types' ? { hierarchy_level: a.level } : a.kind === 'statuses' ? { category: a.category } : { color: a.color, sort_order: (config.data.value?.priorities.length ?? 0) + 1 }) }
  if (await act(() => post(`${api}/${paths[a.kind]}`, body))) adding.value = null
}
const levels: Record<number, string> = { 1: 'Above standard (e.g. epic)', 0: 'Standard', [-1]: 'Sub-task' }
const categories: Record<Category, string> = { todo: 'To do', in_progress: 'In progress', done: 'Done' }
const rows = computed(() => ({
  types: [...(config.data.value?.issue_types ?? [])].sort((a, b) => b.hierarchy_level - a.hierarchy_level),
  statuses: config.data.value?.statuses ?? [],
  priorities: config.data.value?.priorities ?? [],
}))
const title = computed(() => (props.space ? 'Space settings' : 'Organization settings'))
</script>

<template>
  <div class="mx-auto flex w-full max-w-5xl gap-8 px-6 py-6 max-md:flex-col max-sm:px-4">
    <aside class="w-52 shrink-0">
      <h1 v-if="!space" class="mb-4 text-xl font-semibold text-text">{{ title }}</h1>
      <nav class="flex flex-col gap-0.5 max-md:flex-row max-md:overflow-x-auto" aria-label="Settings">
        <button v-for="s in sections" :key="s.k" class="flex h-8 shrink-0 items-center rounded-md px-2.5 text-left text-sm font-medium transition-colors"
          :class="section === s.k ? 'bg-selected text-selected-text' : 'text-subtle hover:bg-hover hover:text-text'" @click="section = s.k; error = ''">{{ s.label }}</button>
      </nav>
    </aside>

    <main class="min-w-0 flex-1">
      <p class="mb-5 rounded-lg bg-sunken px-4 py-3 text-sm text-subtle">
        <template v-if="space">This space uses the organization’s templates. What you add here applies only to {{ space }}; template rows are shown for reference.</template>
        <template v-else>These are the templates every space starts from. Spaces can add their own on top.</template>
        <template v-if="!canWrite"> You can view these settings, but only {{ space ? 'space' : 'organization' }} admins can change them.</template>
      </p>
      <p v-if="error" class="mb-4 rounded-lg bg-danger-bg px-4 py-2.5 text-sm text-danger" role="alert">{{ error }}</p>

      <!-- Fields and layout -->
      <template v-if="section === 'fields'">
        <section class="mb-10">
          <div class="mb-1 flex items-center gap-2">
            <h2 class="text-base font-semibold text-text">Work item layout</h2>
            <span v-if="space && layout.data.value" class="lozenge" :class="layout.data.value.custom ? 'bg-selected text-text' : 'bg-neutral text-subtle'">{{ layout.data.value.custom ? 'Customized' : 'From template' }}</span>
            <button v-if="space && canWrite && layout.data.value?.custom" class="btn btn-subtle btn-sm ml-auto" @click="resetLayout"><RotateCcw :size="14" /> Reset to template</button>
          </div>
          <p class="mb-3 text-sm text-subtle">The order of a work item’s details. Hidden fields stay out of the details and the create form; their values are kept. Title, description, status and assignee always show.</p>
          <ol class="overflow-hidden rounded-lg border border-border">
            <li v-for="(it, i) in items" :key="it.key" class="flex h-11 items-center gap-2 border-b border-border px-3 last:border-0" :class="it.hidden && 'bg-sunken'">
              <span class="w-5 text-xs text-subtlest">{{ i + 1 }}</span>
              <span class="flex-1 truncate text-sm" :class="it.hidden ? 'text-subtlest line-through' : 'text-text'">{{ itemName(it.key) }}</span>
              <span class="text-xs text-subtlest">{{ fieldById(it.key) ? typeNames[fieldById(it.key)!.type] : 'Built-in' }}</span>
              <template v-if="canWrite">
                <button class="btn btn-subtle btn-icon size-7! h-7!" :disabled="i === 0" :aria-label="`Move ${itemName(it.key)} up`" @click="moveItem(i, -1)"><ArrowUp :size="14" /></button>
                <button class="btn btn-subtle btn-icon size-7! h-7!" :disabled="i === items.length - 1" :aria-label="`Move ${itemName(it.key)} down`" @click="moveItem(i, 1)"><ArrowDown :size="14" /></button>
                <button class="btn btn-subtle btn-icon size-7! h-7!" :aria-label="`${it.hidden ? 'Show' : 'Hide'} ${itemName(it.key)}`" :title="it.hidden ? 'Show' : 'Hide'" @click="toggleItem(i)"><component :is="it.hidden ? EyeOff : Eye" :size="14" /></button>
              </template>
            </li>
          </ol>
        </section>

        <section>
          <div class="mb-1 flex items-center gap-2">
            <h2 class="text-base font-semibold text-text">Custom fields</h2>
            <template v-if="canWrite">
              <button v-if="!hasPoints" class="btn btn-sm ml-auto" @click="addPoints"><Plus :size="14" /> Story points</button>
              <button class="btn btn-primary btn-sm" :class="hasPoints && 'ml-auto'" @click="editField()"><Plus :size="14" /> Add field</button>
            </template>
          </div>
          <p class="mb-3 text-sm text-subtle">Extra details to track on work items, like story points, team or environment. Boards can show them on cards.</p>
          <div class="overflow-hidden rounded-lg border border-border">
            <div v-for="f in fields" :key="f.id" class="flex min-h-11 items-center gap-3 border-b border-border px-3 py-2 last:border-0">
              <div class="min-w-0 flex-1">
                <div class="truncate text-sm font-medium text-text">{{ f.name }}</div>
                <div v-if="f.description || f.options.length" class="truncate text-xs text-subtlest">{{ f.description || scaleText(f) || f.options.map((o) => o.name).join(', ') }}</div>
              </div>
              <span class="text-xs text-subtle">{{ typeNames[f.type] }}</span>
              <span v-if="space" class="lozenge" :class="f.space_specific ? 'bg-selected text-text' : 'bg-neutral text-subtle'">{{ f.space_specific ? space : 'Template' }}</span>
              <template v-if="mine(f)">
                <button class="btn btn-subtle btn-icon size-7! h-7!" :aria-label="`Edit ${f.name}`" @click="editField(f)"><Pencil :size="14" /></button>
                <button class="btn btn-subtle btn-icon size-7! h-7!" :aria-label="`Delete ${f.name}`" @click="deleteField(f)"><Trash2 :size="14" /></button>
              </template>
            </div>
            <p v-if="!fields.length" class="px-3 py-6 text-center text-sm text-subtlest">No custom fields yet.</p>
          </div>
        </section>
      </template>

      <!-- Work types, statuses, priorities -->
      <section v-else>
        <div class="mb-1 flex items-center gap-2">
          <h2 class="text-base font-semibold text-text">{{ sections.find((s) => s.k === section)!.label }}</h2>
          <button v-if="canWrite" class="btn btn-primary btn-sm ml-auto" @click="startAdd(section)"><Plus :size="14" /> Add</button>
        </div>
        <p class="mb-3 text-sm text-subtle">
          <template v-if="section === 'types'">The kinds of work items. Level decides what can be a parent of what.</template>
          <template v-else-if="section === 'statuses'">New statuses join every workflow and land on the boards of {{ space ? 'this space' : 'every space' }}; adjust board columns in each board’s settings. A status in use can’t be deleted.</template>
          <template v-else>How urgent a work item is, from highest to lowest.</template>
        </p>

        <form v-if="adding" class="mb-3 flex flex-wrap items-end gap-2 rounded-lg border border-border p-3" @submit.prevent="add">
          <label class="min-w-48 flex-1"><span class="field-label">Name</span><input v-model="adding.name" class="input" maxlength="60" autofocus /></label>
          <label v-if="adding.kind === 'types'"><span class="field-label">Level</span>
            <select v-model.number="adding.level" class="input w-56"><option v-for="(l, v) in levels" :key="v" :value="Number(v)">{{ l }}</option></select></label>
          <label v-if="adding.kind === 'statuses'"><span class="field-label">Category</span>
            <select v-model="adding.category" class="input w-40"><option v-for="(l, v) in categories" :key="v" :value="v">{{ l }}</option></select></label>
          <div v-if="adding.kind === 'priorities'"><span class="field-label">Color</span>
            <div class="flex h-8 items-center gap-1"><button v-for="c in palette" :key="c" type="button" class="size-5 rounded-full" :style="{ background: c, boxShadow: adding.color === c ? '0 0 0 2px var(--surface), 0 0 0 4px var(--focus)' : '' }" :aria-label="c" @click="adding.color = c" /></div></div>
          <button class="btn btn-primary" :disabled="!adding.name.trim()">Add</button>
          <button type="button" class="btn btn-subtle" @click="adding = null">Cancel</button>
        </form>

        <div class="overflow-hidden rounded-lg border border-border">
          <div v-for="r in rows[section]" :key="r.id" class="flex min-h-11 items-center gap-3 border-b border-border px-3 py-1.5 last:border-0">
            <TypeIcon v-if="section === 'types'" :type="r.name" />
            <PriorityIcon v-else-if="section === 'priorities'" :priority="r.name" />
            <input v-if="editing?.id === r.id" v-model="editing.name" class="input h-7! flex-1" autofocus :aria-label="`Rename ${r.name}`" @keydown.enter="rename" @keydown.esc="editing = null" @blur="rename" />
            <template v-else>
              <StatusPill v-if="section === 'statuses'" :name="r.name" :category="'category' in r ? r.category : undefined" />
              <span v-else class="text-sm text-text">{{ r.name }}</span>
              <span class="flex-1" />
            </template>
            <template v-if="section === 'types' && 'hierarchy_level' in r"><span class="text-xs text-subtle">{{ levels[r.hierarchy_level] ?? `Level ${r.hierarchy_level}` }}</span></template>
            <template v-if="section === 'statuses' && 'category' in r">
              <select v-if="mine(r)" class="input h-7! w-36 text-xs" :value="r.category" :aria-label="`${r.name} category`" @change="update('statuses', r.id, { category: ($event.target as HTMLSelectElement).value })">
                <option v-for="(l, v) in categories" :key="v" :value="v">{{ l }}</option>
              </select>
              <span v-else class="text-xs text-subtle">{{ categories[r.category] }}</span>
            </template>
            <span v-if="space" class="lozenge" :class="r.space_specific ? 'bg-selected text-text' : 'bg-neutral text-subtle'">{{ r.space_specific ? space : 'Template' }}</span>
            <template v-if="mine(r) && editing?.id !== r.id">
              <button class="btn btn-subtle btn-icon size-7! h-7!" :aria-label="`Rename ${r.name}`" @click="editing = { kind: section, id: r.id, name: r.name }"><Pencil :size="14" /></button>
              <button class="btn btn-subtle btn-icon size-7! h-7!" :aria-label="`Delete ${r.name}`" @click="remove(section, r)"><Trash2 :size="14" /></button>
            </template>
          </div>
        </div>
      </section>
    </main>

    <Modal v-if="draft" :title="draft.id ? 'Edit field' : 'Add field'" width="520px" @close="draft = null">
      <form id="field-form" class="space-y-4" @submit.prevent="saveField">
        <label class="block"><span class="field-label">Name</span><input v-model="draft.name" class="input" maxlength="60" autofocus placeholder="e.g. Story points" /></label>
        <label class="block"><span class="field-label">Type</span>
          <select v-model="draft.type" class="input" :disabled="!!draft.id"><option v-for="(l, v) in typeNames" :key="v" :value="v">{{ l }}</option></select>
          <span v-if="draft.id" class="mt-1 block text-xs text-subtlest">The type can’t change once a field exists.</span>
        </label>
        <label class="block"><span class="field-label">Description</span><input v-model="draft.description" class="input" maxlength="200" placeholder="Optional help text" /></label>
        <div v-if="choice">
          <span class="field-label">Options</span>
          <div class="flex flex-col gap-1">
            <div v-for="(o, n) in draft.options" :key="n" class="flex items-center gap-2">
              <input type="color" class="size-7 shrink-0 cursor-pointer rounded border-0 bg-transparent p-0" :value="o.color ?? palette[0]" :aria-label="`${o.name} color`" @input="o.color = ($event.target as HTMLInputElement).value" />
              <input v-model="o.name" class="input h-7!" :aria-label="`Option ${n + 1}`" />
              <button type="button" class="btn btn-subtle btn-icon size-7! h-7!" :aria-label="`Remove ${o.name}`" @click="draft.options.splice(n, 1)"><X :size="14" /></button>
            </div>
            <input v-model="newOption" class="input h-7!" placeholder="Add an option and press Enter" @keydown.enter.prevent="addOption" />
          </div>
          <p v-if="draft.id" class="mt-1 text-xs text-subtlest">Removing an option clears it from the work items that use it.</p>
        </div>
        <div v-if="draft.type === 'number'">
          <span class="field-label">Values</span>
          <select :value="scale" class="input" aria-label="Scale" @change="pickScale(($event.target as HTMLSelectElement).value)">
            <option value="free">Any number</option>
            <option v-for="sc in scales" :key="sc.key" :value="sc.key">{{ sc.label }} ({{ sc.steps.map((st) => st.name).join(', ') }})</option>
            <option value="custom">Custom scale</option>
          </select>
          <div v-if="scale === 'custom'" class="mt-2 flex flex-col gap-1">
            <div class="grid grid-cols-[1fr_6rem_1.75rem] gap-2 text-xs text-subtlest"><span>Label</span><span>Counts as</span></div>
            <div v-for="(o, n) in draft.options" :key="n" class="grid grid-cols-[1fr_6rem_1.75rem] items-center gap-2">
              <input v-model="o.name" class="input h-7!" maxlength="60" :aria-label="`Step ${n + 1} label`" />
              <input v-model.number="o.value" type="number" step="any" class="input h-7!" :aria-label="`Step ${n + 1} value`" />
              <button type="button" class="btn btn-subtle btn-icon size-7! h-7!" :aria-label="`Remove ${o.name}`" @click="draft.options.splice(n, 1)"><X :size="14" /></button>
            </div>
            <button type="button" class="btn btn-subtle btn-sm self-start" @click="draft.options.push({ id: '', name: '', value: undefined })"><Plus :size="14" /> Add step</button>
          </div>
          <div v-else-if="scale !== 'free'" class="mt-2 flex flex-wrap gap-1">
            <span v-for="o in draft.options" :key="o.name" class="chip">{{ o.name }}<span v-if="o.name !== String(o.value)" class="text-subtlest">&nbsp;= {{ o.value }}</span></span>
          </div>
          <p class="mt-1 text-xs text-subtlest">{{ scale === 'free' ? 'People type any number.' : 'People pick from a dropdown. Each step counts as its number in totals.' }}<template v-if="draft.id && scale !== 'free'"> Values that aren’t on the new scale are cleared.</template></p>
          <p v-if="scaleError" class="mt-1 text-sm text-danger">{{ scaleError }}</p>
        </div>
        <p v-if="error" class="text-sm text-danger" role="alert">{{ error }}</p>
      </form>
      <template #footer="{ close }">
        <button class="btn btn-subtle" @click="close">Cancel</button>
        <button class="btn btn-primary" type="submit" form="field-form" :disabled="!draft.name.trim()">{{ draft.id ? 'Save' : 'Add field' }}</button>
      </template>
    </Modal>
  </div>
</template>
