<script setup lang="ts">
// inline/field editors float it above the box while focused; pages pin it on top.
import type { Editor } from '@tiptap/vue-3';
import { tools } from './tools';

defineProps<{ editor: Editor | undefined; pinned: boolean }>();
</script>

<template>
  <div
    class="z-10 flex items-center gap-0.5"
    @mousedown.prevent
    :class="
      pinned
        ? 'sticky top-0 -mx-1 mb-2 flex-wrap border-b border-border bg-surface px-0.5 py-1.5'
        : 'pointer-events-none absolute right-0 bottom-full mb-1 rounded-lg border border-border bg-overlay p-0.5 opacity-0 shadow-sm transition group-focus-within/rt:pointer-events-auto group-focus-within/rt:opacity-100'
    "
  >
    <template v-for="(t, n) in tools" :key="n">
      <span v-if="!t" class="mx-0.5 h-4 w-px bg-border" />
      <button
        v-else
        type="button"
        tabindex="-1"
        class="grid cursor-pointer place-items-center rounded-md text-subtle transition hover:bg-hover hover:text-text"
        :class="[
          pinned ? 'size-7' : 'size-6',
          editor?.isActive(t.active) && 'bg-selected text-text',
        ]"
        :title="t.label"
        :aria-label="t.label"
        :aria-pressed="!!editor?.isActive(t.active)"
        @click="editor && t.run(editor)"
      >
        <component :is="t.icon" :size="pinned ? 15 : 14" />
      </button>
    </template>
  </div>
</template>
