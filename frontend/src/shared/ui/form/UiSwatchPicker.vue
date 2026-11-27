<script setup lang="ts">
// A row or grid of colour dots, one of which is chosen.
defineProps<{ colors: string[] }>();
const model = defineModel<string>({ required: true });
</script>

<template>
  <div>
    <button
      v-for="c in colors"
      :key="c"
      type="button"
      class="size-5 rounded-full ring-offset-2 ring-offset-[var(--overlay)]"
      :class="model === c && 'ring-2 ring-focus'"
      :style="{ background: c }"
      :aria-label="c"
      :aria-pressed="model === c"
      @click="model = c"
    />
  </div>
</template>
