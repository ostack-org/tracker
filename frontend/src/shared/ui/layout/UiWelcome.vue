<script setup lang="ts">
// The page a section shows before it has anything in it: what it is for, a few
// points about it and the actions to start, beside the northern lights.
import UiAmbient from '../brand/UiAmbient.vue';
import type { Feature } from './feature';
import UiFeatureList from './UiFeatureList.vue';

defineProps<{
  /** Small label above the title, usually the section's name. */
  eyebrow: string;
  title: string;
  description: string;
  points?: Feature[];
}>();
</script>

<template>
  <div class="flex h-full min-h-full">
    <section class="flex flex-1 items-center overflow-y-auto px-12 py-16 max-md:px-6 lg:px-20">
      <div class="max-w-[480px]">
        <p class="eyebrow mb-3 text-link!">{{ eyebrow }}</p>
        <h1 class="display-title">{{ title }}</h1>
        <p class="mt-4 text-lead leading-relaxed text-pretty text-subtle">{{ description }}</p>
        <UiFeatureList v-if="points?.length" :points="points" class="mt-6" />
        <div v-if="$slots.default" class="mt-8 flex flex-wrap items-center gap-3">
          <slot />
        </div>
      </div>
    </section>

    <UiAmbient class="w-[38%] shrink-0 border-l border-border max-md:hidden" />
  </div>
</template>
