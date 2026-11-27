<script setup lang="ts">
defineProps<{ title: string; hint: string }>();
</script>

<template>
  <section class="rounded-xl border border-border bg-raised p-6 shadow-raised">
    <h2 class="text-base font-semibold text-text">{{ title }}</h2>
    <p class="mb-4 text-sm text-subtle">{{ hint }}</p>
    <slot />
  </section>
</template>
