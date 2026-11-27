<script setup lang="ts">
// Breadcrumb and actions.
import { Ellipsis, Eye, Link2, Share2, ThumbsUp, Trash2, X } from 'lucide-vue-next';
import { computed } from 'vue';
import { UiButton, UiMenuItem, UiPopover } from '@/shared/ui';
import { useCopyLink } from '@/shared/composables/useClipboard';
import { deleteIssue } from '@/application/issues/commands';
import TypeIcon from '../marks/TypeIcon.vue';
import { useDialog } from './context';

defineProps<{ issueKey: string }>();
const emit = defineEmits<{ close: [] }>();
const { work, goTo } = useDialog();
const i = computed(() => work.item.value);
const canEdit = computed(() => work.canEdit.value);
const { copied, copy } = useCopyLink();
const remove = work.command(() => deleteIssue(work.org(), work.key()).then(() => emit('close')));
function confirmDelete() {
  if (confirm(`Delete ${work.key()}? This cannot be undone.`)) remove.mutate();
}
</script>

<template>
  <header class="relative flex h-14 shrink-0 items-center gap-2 px-6 max-sm:px-4">
    <nav class="flex min-w-0 items-center gap-1.5 text-sm text-subtle" aria-label="Breadcrumb">
      <template v-if="i?.parent">
        <TypeIcon :type="i.parent.type ?? 'Epic'" />
        <button
          type="button"
          class="key truncate text-xs hover:underline"
          @click="goTo(i.parent.key)"
        >
          {{ i.parent.key }}
        </button>
        <span>/</span>
      </template>
      <TypeIcon v-if="i" :type="i.type.name" />
      <span class="key text-xs text-subtle">{{ issueKey }}</span>
    </nav>
    <div v-if="i" class="ml-auto flex items-center gap-1">
      <UiButton
        variant="subtle"
        class="px-2"
        :selected="i.watching"
        :title="i.watching ? 'Stop watching' : 'Start watching'"
        @click="work.watch.mutate()"
      >
        <Eye :size="16" /> {{ i.watchers }}
      </UiButton>
      <UiButton
        variant="subtle"
        class="px-2"
        :selected="i.voted"
        :title="i.voted ? 'Remove vote' : 'Vote for this'"
        @click="work.vote.mutate()"
      >
        <ThumbsUp :size="16" /> {{ i.votes }}
      </UiButton>
      <UiButton
        variant="subtle"
        icon
        :title="copied ? 'Link copied' : 'Copy link'"
        aria-label="Copy link"
        @click="copy"
        ><Share2 :size="16"
      /></UiButton>
      <UiPopover align="end" :width="200">
        <template #trigger
          ><UiButton variant="subtle" icon aria-label="More actions"
            ><Ellipsis :size="16" /></UiButton
        ></template>
        <template #default="{ close }">
          <UiMenuItem
            @click="
              close();
              copy();
            "
            ><Link2 :size="16" /> Copy link</UiMenuItem
          >
          <UiMenuItem
            v-if="canEdit"
            danger
            @click="
              close();
              confirmDelete();
            "
            ><Trash2 :size="16" /> Delete</UiMenuItem
          >
        </template>
      </UiPopover>
      <UiButton variant="subtle" icon aria-label="Close" @click="emit('close')"
        ><X :size="18"
      /></UiButton>
    </div>
    <UiButton v-else variant="subtle" icon class="ml-auto" aria-label="Close" @click="emit('close')"
      ><X :size="18"
    /></UiButton>
  </header>
</template>
