<script setup lang="ts">
import { ChevronDown, ChevronRight, Columns3, FileText, List, SquareKanban } from 'lucide-vue-next';
import type { BoardSummary, BoardType } from '@/domain/boards';
import { type Space } from '@/domain/spaces';
import { SpaceIcon } from '@/presentation/spaces';
import { UiButton } from '@/shared/ui';
import SideNavLink from './SideNavLink.vue';

defineProps<{ org: string; space: Space; boards: BoardSummary[]; open: boolean }>();
const emit = defineEmits<{ toggle: [] }>();
const boardIcon = (t: BoardType) =>
  t === 'scrum' ? Columns3 : t === 'kanban' ? SquareKanban : List;
</script>

<template>
  <div class="group flex items-center">
    <SideNavLink :to="`/${org}/spaces/${space.key}`" exact class="flex-1 py-1"
      ><SpaceIcon :space="space" :size="20" /><span class="truncate">{{
        space.name
      }}</span></SideNavLink
    >
    <UiButton
      variant="subtle"
      size="sm"
      icon
      class="text-subtlest"
      :aria-label="open ? 'Collapse' : 'Expand'"
      @click="emit('toggle')"
    >
      <component :is="open ? ChevronDown : ChevronRight" :size="16" />
    </UiButton>
  </div>
  <div v-if="open" class="ml-4 border-l border-border pl-2">
    <SideNavLink
      v-for="b in boards"
      :key="b.id"
      :to="`/${org}/spaces/${space.key}/boards/${b.id}`"
      class="py-1"
    >
      <component :is="boardIcon(b.type)" :size="16" /><span class="truncate">{{ b.name }}</span>
    </SideNavLink>
    <SideNavLink :to="`/${org}/spaces/${space.key}/list`" class="py-1"
      ><List :size="16" /><span>List</span></SideNavLink
    >
    <SideNavLink v-if="space.documents_tab" :to="`/${org}/spaces/${space.key}/docs`" class="py-1"
      ><FileText :size="16" /><span>Documents</span></SideNavLink
    >
  </div>
</template>
