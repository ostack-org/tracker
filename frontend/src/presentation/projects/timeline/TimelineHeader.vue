<script setup lang="ts">
import { LEFT, useTimelineContext } from './context';

const { headings, width, x, today, px } = useTimelineContext().model;
</script>

<template>
  <div class="sticky top-0 z-20 flex h-14 border-b border-border bg-surface">
    <div
      class="sticky left-0 z-10 flex shrink-0 items-end border-r border-border bg-surface text-xs font-medium text-subtlest"
      :style="{ width: `${LEFT}px` }"
    >
      <div class="flex-1 px-3 pb-2">Work item</div>
      <div class="w-[132px] px-3 pb-2">Status</div>
    </div>
    <div class="relative" :style="{ width: `${width}px` }">
      <div
        v-for="h in headings.top"
        :key="`t${h.left}`"
        class="absolute top-0 h-7 truncate border-l border-border px-2 pt-1.5 text-xs font-semibold text-subtle"
        :style="{ left: `${h.left}px`, width: `${h.width}px` }"
      >
        {{ h.label }}
      </div>
      <div
        v-for="h in headings.bottom"
        :key="`b${h.left}`"
        class="absolute top-7 h-7 truncate border-l border-t border-border px-1.5 pt-1.5 text-[11px] text-subtlest"
        :style="{ left: `${h.left}px`, width: `${h.width}px` }"
      >
        {{ h.label }}
      </div>
      <div
        class="absolute bottom-0 h-2 w-px bg-brand"
        :style="{ left: `${x(today) + px / 2}px` }"
      />
    </div>
  </div>
</template>
