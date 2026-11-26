<script setup lang="ts">
import type { Card } from '@/api/types'
import Avatar from './Avatar.vue'
import ParentChip from './ParentChip.vue'
import PriorityIcon from './PriorityIcon.vue'
import TypeIcon from './TypeIcon.vue'
// A board card: type and key up top with the assignee, then the title,
// then a row of small outlined meta chips (priority, due date, parent).
defineProps<{ card: Card; showParent?: boolean }>()
const overdue = (c: Card) => !!c.due_date && c.status.category !== 'done' && new Date(c.due_date) < new Date(new Date().toDateString())
</script>

<template>
  <div class="group cursor-pointer rounded-xl border border-border bg-card px-3 pb-3 pt-2.5 transition hover:border-border-bold hover:bg-card-hover">
    <div class="mb-1.5 flex items-center gap-1.5">
      <TypeIcon :type="card.type" />
      <span class="key truncate text-subtlest" :class="card.status.category === 'done' && 'line-through'">{{ card.key }}</span>
      <span class="ml-auto" />
      <Avatar :person="card.assignee" :size="20" />
    </div>
    <div class="line-clamp-3 break-words text-[13px] font-medium leading-5" :class="card.status.category === 'done' ? 'text-subtle' : 'text-text'">{{ card.title }}</div>
    <div v-if="card.priority || card.due_date || (showParent && card.parent)" class="mt-2.5 flex flex-wrap items-center gap-1.5">
      <span v-if="card.priority" class="chip"><PriorityIcon :priority="card.priority" :size="12" />{{ card.priority }}</span>
      <span v-if="card.due_date" class="chip" :class="overdue(card) && 'border-transparent! bg-danger-bg text-danger!'">
        {{ new Date(card.due_date).toLocaleDateString(undefined, { day: 'numeric', month: 'short' }) }}
      </span>
      <ParentChip v-if="showParent && card.parent" :parent="card.parent" class="max-w-full" />
    </div>
  </div>
</template>
