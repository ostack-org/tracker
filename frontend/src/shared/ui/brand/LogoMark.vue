<script setup lang="ts">
withDefaults(defineProps<{ size?: number }>(), { size: 24 });
const id = `lm${Math.random().toString(36).slice(2, 8)}`;
</script>

<template>
  <svg :width="size" :height="size" viewBox="0 0 24 24" aria-hidden="true">
    <defs>
      <linearGradient :id="id" x1="0" y1="0" x2="24" y2="24" gradientUnits="userSpaceOnUse">
        <stop style="stop-color: var(--brand)" />
        <stop offset="1" style="stop-color: var(--brand-2)" />
      </linearGradient>
    </defs>
    <rect width="24" height="24" rx="7" :fill="`url(#${id})`" />
    <path
      d="M7 8.5h6.5M7 12h10M7 15.5h4.5"
      stroke="var(--on-brand)"
      stroke-width="2"
      stroke-linecap="round"
      style="stroke: var(--on-brand)"
    />
    <circle cx="16.5" cy="15.5" r="1.6" style="fill: var(--on-brand)" />
  </svg>
</template>
