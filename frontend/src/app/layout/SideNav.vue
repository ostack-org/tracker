<script setup lang="ts">
import { Box, Brain, CircleUser, Target } from 'lucide-vue-next';
import SideNavLink from './SideNavLink.vue';
import SideNavSpaces from './SideNavSpaces.vue';

defineProps<{ org: string }>();
const emit = defineEmits<{ newSpace: [] }>();
</script>

<template>
  <nav
    class="flex h-full w-64 shrink-0 flex-col overflow-y-auto border-r border-border bg-nav px-2 py-3 text-sm text-subtle"
    aria-label="Main"
  >
    <SideNavLink :to="`/${org}`" exact><CircleUser :size="18" /> For you</SideNavLink>
    <SideNavLink :to="`/${org}/projects`"><Box :size="18" /> Projects</SideNavLink>
    <SideNavLink :to="`/${org}/initiatives`"><Target :size="18" /> Initiatives</SideNavLink>
    <SideNavLink :to="`/${org}/memory`"><Brain :size="18" /> Memory</SideNavLink>
    <SideNavSpaces :org="org" @new-space="emit('newSpace')" />
  </nav>
</template>
