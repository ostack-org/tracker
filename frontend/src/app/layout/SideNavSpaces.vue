<script setup lang="ts">
// The foldable list of spaces, each with its views.
import { ChevronDown, ChevronRight, LayoutGrid, Plus } from 'lucide-vue-next';
import { ref } from 'vue';
import { useRoute } from 'vue-router';
import { useBoards } from '@/application/boards';
import { useSpaces } from '@/application/spaces';
import { UiButton } from '@/shared/ui';
import SideNavLink from './SideNavLink.vue';
import SideNavSpace from './SideNavSpace.vue';

const props = defineProps<{ org: string }>();
const emit = defineEmits<{ newSpace: [] }>();
const route = useRoute();
const spaces = useSpaces(() => props.org);
const boards = useBoards(() => props.org);
const spacesOpen = ref(true);
const expanded = ref<Record<string, boolean>>({});
const isOpen = (key: string) => expanded.value[key] ?? route.params.space === key;
</script>

<template>
  <div class="group mt-1 flex items-center">
    <button
      type="button"
      class="nav-item flex-1"
      :aria-expanded="spacesOpen"
      @click="spacesOpen = !spacesOpen"
    >
      <LayoutGrid :size="18" /> <span class="flex-1 text-left">Spaces</span>
    </button>
    <UiButton
      variant="subtle"
      size="sm"
      icon
      class="invisible text-subtlest group-hover:visible focus-visible:visible"
      aria-label="Create space"
      title="Create space"
      @click="emit('newSpace')"
      ><Plus :size="16"
    /></UiButton>
    <UiButton
      variant="subtle"
      size="sm"
      icon
      class="text-subtlest"
      :aria-expanded="spacesOpen"
      :aria-label="spacesOpen ? 'Collapse spaces' : 'Expand spaces'"
      @click="spacesOpen = !spacesOpen"
    >
      <component :is="spacesOpen ? ChevronDown : ChevronRight" :size="16" />
    </UiButton>
  </div>
  <div v-if="spacesOpen" class="ml-3">
    <div class="px-3 pb-1 pt-3 text-xs font-semibold text-subtlest">Recent</div>
    <SideNavSpace
      v-for="s in spaces.data.value"
      :key="s.key"
      :org="org"
      :space="s"
      :open="isOpen(s.key)"
      :boards="boards.data.value?.filter((b) => b.space === s.key) ?? []"
      @toggle="expanded[s.key] = !isOpen(s.key)"
    />
    <SideNavLink :to="`/${org}/spaces`" exact class="mt-1"
      ><span class="w-5" /> View all spaces</SideNavLink
    >
  </div>
</template>
