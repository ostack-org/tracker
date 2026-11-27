<script setup lang="ts">
// A thin bar of done and started shares, as percentages of the whole.
defineProps<{ done: number; started?: number }>();
</script>

<template>
  <div class="flex h-1.5 min-w-12 flex-1 overflow-hidden rounded-full bg-bar-todo">
    <div class="h-full bg-bar-done" :style="{ width: `${done}%` }" />
    <div
      v-if="started !== undefined"
      class="h-full bg-bar-prog"
      :style="{ width: `${started}%` }"
    />
  </div>
</template>
