<script setup lang="ts">
defineProps<{ title: string; hint: string }>();
</script>

<template>
  <section class="card">
    <h2 class="section-title">{{ title }}</h2>
    <p class="mb-4 text-sm text-subtle">{{ hint }}</p>
    <slot />
  </section>
</template>
