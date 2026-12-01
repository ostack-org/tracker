<script setup lang="ts">
// The screens before the app (setup, sign in, join): the form on the left, what
// the product is for on the northern lights to the right. On narrow screens the
// lights fill the background behind the form.
import LogoWordmark from '../brand/LogoWordmark.vue';
import UiAmbient from '../brand/UiAmbient.vue';
import type { Pitch } from './feature';
import UiFeatureList from './UiFeatureList.vue';

defineProps<{ pitch: Pitch }>();
</script>

<template>
  <div class="relative flex min-h-full bg-surface">
    <UiAmbient class="fixed inset-0 md:hidden" />

    <main
      class="relative z-10 flex min-h-full flex-1 flex-col px-6 py-8 max-md:px-4 md:px-12 lg:px-20"
    >
      <header class="flex items-center gap-2.5">
        <LogoWordmark :height="22" />
        <span class="text-lead font-medium text-subtle">tracker</span>
      </header>
      <div class="flex flex-1 items-center py-10">
        <div
          class="mx-auto w-full max-w-[460px] max-md:rounded-lg max-md:border max-md:border-border max-md:bg-overlay/90 max-md:p-6 max-md:shadow-overlay max-md:backdrop-blur"
        >
          <slot />
        </div>
      </div>
    </main>

    <UiAmbient class="sticky top-0 h-screen w-[30%] shrink-0 border-l border-border max-md:hidden">
      <div class="absolute inset-0 flex items-center px-8 lg:px-10">
        <Transition name="pitch" mode="out-in" appear :duration="{ enter: 1300, leave: 300 }">
          <div :key="pitch.title" aria-live="polite">
            <h2 class="pitch-line display-title">{{ pitch.title }}</h2>
            <p
              class="pitch-line mt-4 text-lead leading-relaxed text-pretty text-subtle"
              style="--i: 1"
            >
              {{ pitch.about }}
            </p>
            <UiFeatureList :points="pitch.points" :delay="2" class="mt-5" />
          </div>
        </Transition>
      </div>
    </UiAmbient>
  </div>
</template>
