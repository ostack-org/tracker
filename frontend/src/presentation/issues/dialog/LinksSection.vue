<script setup lang="ts">
// Linked work items and web links.
import { Link2, Plus, X } from 'lucide-vue-next';
import { computed } from 'vue';
import { UiButton, UiSectionToggle } from '@/shared/ui';
import StatusPill from '../marks/StatusPill.vue';
import { useDialog } from './context';
import LinkForm from './LinkForm.vue';

const { work, links, open, goTo } = useDialog();
const canEdit = work.canEdit;
const { adding, count, groups } = links;
const remote = computed(() => links.links.data.value?.remote_links ?? []);
</script>

<template>
  <div v-if="count || adding" class="mb-6">
    <div class="mb-2 flex items-center gap-1">
      <UiSectionToggle :open="open.links" @click="open.links = !open.links"
        >Linked work items</UiSectionToggle
      >
      <UiButton
        v-if="canEdit"
        variant="subtle"
        size="sm"
        icon
        class="ml-auto w-6"
        aria-label="Link work item"
        @click="adding = true"
        ><Plus :size="16"
      /></UiButton>
    </div>
    <template v-if="open.links">
      <LinkForm v-if="adding" />
      <div v-for="[phrase, ls] in groups" :key="phrase" class="mb-2">
        <div class="mb-1 text-xs font-semibold text-subtle">{{ phrase }}</div>
        <div class="overflow-hidden rounded-md border border-border">
          <div
            v-for="l in ls"
            :key="l.id"
            class="group flex h-10 cursor-pointer items-center gap-2 border-b border-border px-3 text-sm last:border-0 hover:bg-hover"
            @click="goTo(l.key)"
          >
            <span
              class="key shrink-0 text-subtlest"
              :class="l.status_category === 'done' && 'line-through'"
              >{{ l.key }}</span
            >
            <span class="flex-1 truncate text-text">{{ l.title }}</span>
            <StatusPill :name="l.status" :category="l.status_category" :color="l.status_color" />
            <UiButton
              v-if="canEdit"
              variant="subtle"
              size="sm"
              icon
              class="invisible w-6 group-hover:visible"
              title="Remove link"
              @click.stop="links.remove.mutate(l.id)"
              ><X :size="14"
            /></UiButton>
          </div>
        </div>
      </div>
      <div v-if="remote.length" class="mb-2">
        <div class="mb-1 text-xs font-semibold text-subtle">Web links</div>
        <a
          v-for="r in remote"
          :key="r.id"
          :href="r.url"
          target="_blank"
          rel="noopener noreferrer"
          class="link flex items-center gap-2 py-1 text-sm"
          ><Link2 :size="14" /> {{ r.title }}</a
        >
      </div>
    </template>
  </div>
</template>
