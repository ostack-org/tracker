<script setup lang="ts">
import { RichText, UiButton } from '@/shared/ui';
import type { useUpdateFeed } from '@/application/projects/useUpdateFeed';
import { healths } from '@/domain/projects/plan';

const props = defineProps<{ feed: ReturnType<typeof useUpdateFeed> }>();
const feed = props.feed;
</script>

<template>
  <div class="mb-6">
    <button
      v-if="!feed.writing"
      type="button"
      class="w-full rounded-lg border border-border px-4 py-3 text-left text-sm text-subtlest hover:bg-hover"
      @click="feed.writing = true"
    >
      Write an update…
    </button>
    <div v-else class="rounded-lg border border-border p-3">
      <div class="mb-2 flex flex-wrap gap-1" role="radiogroup" aria-label="Health">
        <button
          v-for="h in healths"
          :key="h.k"
          type="button"
          role="radio"
          :aria-checked="feed.health === h.k"
          class="inline-flex h-7 items-center gap-1.5 rounded-md border px-2 text-sm"
          :class="
            feed.health === h.k
              ? 'border-border-bold bg-selected text-text'
              : 'border-transparent text-subtle hover:bg-hover'
          "
          @click="feed.health = h.k"
        >
          <span class="size-2 rounded-full" :style="{ background: h.color }" />{{ h.label }}
        </button>
      </div>
      <RichText
        v-model="feed.body"
        variant="field"
        autofocus
        placeholder="What changed, what's next, any risks?"
      />
      <p v-if="feed.error" class="mt-2 text-sm text-danger" role="alert">{{ feed.error }}</p>
      <div class="mt-2 flex justify-end gap-2">
        <UiButton variant="subtle" @click="feed.writing = false">Cancel</UiButton>
        <UiButton variant="primary" :disabled="feed.busy" @click="feed.submit()"
          >Post update</UiButton
        >
      </div>
    </div>
  </div>
</template>
