<script setup lang="ts">
import { ago } from '@/shared/lib/format';
import type { Card } from '@/domain/issues/types';
import StatusPill from '../marks/StatusPill.vue';
import TypeIcon from '../marks/TypeIcon.vue';

defineProps<{ card: Card; space: string }>();
</script>

<template>
  <li class="flex h-12 cursor-pointer items-center gap-3 rounded-md px-2 hover:bg-hover">
    <TypeIcon :type="card.type" />
    <div class="min-w-0 flex-1">
      <div class="truncate text-text">{{ card.title }}</div>
      <div class="truncate text-xs text-subtle">
        <span class="key">{{ card.key }}</span> · {{ space }}
      </div>
    </div>
    <span class="shrink-0 text-xs text-subtle max-sm:hidden"
      >Updated {{ ago(card.updated_at) }}</span
    >
    <StatusPill
      :name="card.status.name"
      :category="card.status.category"
      :color="card.status.color"
    />
  </li>
</template>
