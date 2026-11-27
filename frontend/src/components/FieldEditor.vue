<script setup lang="ts">
// Edits one custom field value. inline: blends into the details panel and
// saves as you leave it; form: a regular input whose value the form keeps.
import { Check, ChevronDown, X } from 'lucide-vue-next'
import { computed, ref, watch } from 'vue'
import { useMembers } from '@/api/queries'
import type { Field, FieldValue } from '@/api/types'
import Avatar from './Avatar.vue'
import Popover from './Popover.vue'
import UserPicker from './UserPicker.vue'

const props = withDefaults(defineProps<{ field: Field; value: FieldValue | undefined; org: string; editable?: boolean; variant?: 'inline' | 'form' }>(), { editable: true, variant: 'inline' })
const emit = defineEmits<{ save: [value: FieldValue] }>()
const members = useMembers(() => props.org)

const draft = ref('')
const reset = () => (draft.value = props.value == null || typeof props.value === 'object' ? '' : String(props.value))
watch(() => props.value, reset, { immediate: true })
function commit() {
  const t = String(draft.value ?? '').trim() // v-model makes number inputs numbers
  const cur = props.value == null ? '' : String(props.value)
  if (t === cur) return
  emit('save', t === '' ? null : props.field.type === 'number' ? Number(t) : t)
}

const option = (id: unknown) => props.field.options.find((o) => o.id === id)
// A number field with options is a scale: pick a step, store its number.
const scale = computed(() => props.field.type === 'number' && props.field.options.length > 0)
const step = computed(() => props.field.options.find((o) => o.value === props.value))
const picked = computed(() => (Array.isArray(props.value) ? props.value : []))
function toggleOption(id: string) {
  const next = picked.value.includes(id) ? picked.value.filter((x) => x !== id) : [...picked.value, id]
  emit('save', next.length ? next : null)
}
const person = computed(() => {
  const m = members.data.value?.find((x) => x.id === props.value)
  return m ? { id: m.id, display_name: m.display_name } : null
})
const inline = computed(() => props.variant === 'inline')
const box = computed(() => (inline.value
  ? '-ml-1 h-8 w-full rounded-md bg-transparent px-1 text-sm text-text outline-none hover:bg-hover focus:bg-input focus:ring-1 focus:ring-focus placeholder:text-subtle'
  : 'input'))
const button = computed(() => (inline.value ? '-ml-1 flex min-h-8 w-full items-center gap-2 rounded-md pl-1 pr-2 py-1 text-left hover:bg-hover' : 'input flex items-center gap-2 text-left'))
const chip = (color?: string) => (color ? { background: `color-mix(in srgb, ${color} 18%, transparent)`, color: 'var(--text)', boxShadow: `inset 0 0 0 1px color-mix(in srgb, ${color} 45%, transparent)` } : {})
</script>

<template>
  <template v-if="scale">
    <Popover v-if="editable" :width="180">
      <template #trigger><button type="button" :class="button" :aria-label="field.name">
        <span v-if="step" class="chip">{{ step.name }}</span><span v-else-if="value != null" class="text-sm">{{ value }}</span><span v-else class="text-subtle">None</span>
        <ChevronDown v-if="!inline" :size="16" class="ml-auto text-subtle" />
      </button></template>
      <template #default="{ close }">
        <button type="button" class="menu-item" :aria-selected="value == null" @click="close(); emit('save', null)">None</button>
        <button v-for="o in field.options" :key="o.id" type="button" class="menu-item" :aria-selected="step?.id === o.id" @click="close(); emit('save', o.value ?? null)">
          <span class="flex-1 truncate">{{ o.name }}</span><span v-if="o.name !== String(o.value)" class="text-xs text-subtlest">{{ o.value }}</span><Check v-if="step?.id === o.id" :size="16" />
        </button>
      </template>
    </Popover>
    <div v-else class="py-1.5"><span v-if="step" class="chip">{{ step.name }}</span><span v-else class="text-subtle">None</span></div>
  </template>

  <!-- text, url, number, date -->
  <template v-else-if="['text', 'url', 'number', 'date'].includes(field.type)">
    <a v-if="field.type === 'url' && !editable && value" :href="String(value)" target="_blank" rel="noopener noreferrer" class="link block truncate py-1.5">{{ value }}</a>
    <input v-else v-model="draft" :type="field.type === 'number' ? 'number' : field.type === 'date' ? 'date' : field.type === 'url' ? 'url' : 'text'"
      :step="field.type === 'number' ? 'any' : undefined" :class="box" :readonly="!editable" :placeholder="editable ? (inline ? 'None' : '') : 'None'"
      :aria-label="field.name" @blur="commit" @change="field.type === 'date' && commit()" @keydown.enter.prevent="($event.target as HTMLInputElement).blur()"
      @keydown.esc="reset(); ($event.target as HTMLInputElement).blur()" />
  </template>

  <label v-else-if="field.type === 'checkbox'" class="flex h-8 items-center gap-2" :class="editable && 'cursor-pointer'">
    <input type="checkbox" class="size-4 accent-[var(--brand)]" :checked="value === true" :disabled="!editable" :aria-label="field.name" @change="emit('save', ($event.target as HTMLInputElement).checked)" />
    <span class="text-sm text-subtle">{{ value === true ? 'Yes' : 'No' }}</span>
  </label>

  <template v-else-if="field.type === 'select'">
    <Popover v-if="editable" :width="220">
      <template #trigger><button type="button" :class="button">
        <span v-if="option(value)" class="chip" :style="chip(option(value)!.color)">{{ option(value)!.name }}</span><span v-else class="text-subtle">None</span>
        <ChevronDown v-if="!inline" :size="16" class="ml-auto text-subtle" />
      </button></template>
      <template #default="{ close }">
        <button type="button" class="menu-item" :aria-selected="!value" @click="close(); emit('save', null)">None</button>
        <button v-for="o in field.options" :key="o.id" type="button" class="menu-item" :aria-selected="value === o.id" @click="close(); emit('save', o.id)">
          <span class="size-2.5 rounded-full" :style="{ background: o.color ?? 'var(--border-bold)' }" /> <span class="flex-1 truncate">{{ o.name }}</span><Check v-if="value === o.id" :size="16" />
        </button>
        <p v-if="!field.options.length" class="px-3 py-1.5 text-sm text-subtlest">No options yet</p>
      </template>
    </Popover>
    <div v-else class="py-1.5"><span v-if="option(value)" class="chip" :style="chip(option(value)!.color)">{{ option(value)!.name }}</span><span v-else class="text-subtle">None</span></div>
  </template>

  <template v-else-if="field.type === 'multi_select'">
    <Popover v-if="editable" :width="220">
      <template #trigger><button type="button" :class="button" class="flex-wrap">
        <span v-for="id in picked" :key="id" class="chip" :style="chip(option(id)?.color)">{{ option(id)?.name ?? '?' }}</span>
        <span v-if="!picked.length" class="text-subtle">None</span>
        <ChevronDown v-if="!inline" :size="16" class="ml-auto text-subtle" />
      </button></template>
      <template #default>
        <button v-for="o in field.options" :key="o.id" type="button" class="menu-item" :aria-selected="picked.includes(o.id)" @click="toggleOption(o.id)">
          <span class="size-2.5 rounded-full" :style="{ background: o.color ?? 'var(--border-bold)' }" /> <span class="flex-1 truncate">{{ o.name }}</span><Check v-if="picked.includes(o.id)" :size="16" />
        </button>
        <button v-if="picked.length" type="button" class="menu-item text-subtle" @click="emit('save', null)"><X :size="16" /> Clear</button>
        <p v-if="!field.options.length" class="px-3 py-1.5 text-sm text-subtlest">No options yet</p>
      </template>
    </Popover>
    <div v-else class="flex flex-wrap gap-1 py-1.5">
      <span v-for="id in picked" :key="id" class="chip" :style="chip(option(id)?.color)">{{ option(id)?.name ?? '?' }}</span>
      <span v-if="!picked.length" class="text-subtle">None</span>
    </div>
  </template>

  <UserPicker v-else-if="field.type === 'user'" :org="org" :current="person" :disabled="!editable" @pick="(id) => emit('save', id)">
    <button type="button" :class="button"><Avatar :person="person" :size="inline ? 24 : 20" /><span :class="!person && 'text-subtle'">{{ person?.display_name ?? 'None' }}</span></button>
  </UserPicker>
</template>
