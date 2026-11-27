<script setup lang="ts">
defineProps<{ color?: string }>();
</script>

<template>
  <span class="size-2.5 rounded-full" :style="{ background: color ?? 'var(--border-bold)' }" />
</template>
