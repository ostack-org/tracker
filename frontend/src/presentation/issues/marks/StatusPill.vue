<script setup lang="ts">
// A status pill: a dot and the name, toned by category.
import { UiLozenge } from '@/shared/ui';
import { categoryTone } from '@/domain/issues/status';
import type { Category } from '@/domain/issues/types';

defineProps<{ name: string; category?: Category | string }>();
</script>

<template>
  <UiLozenge :tone="categoryTone(category)" dot>{{ name }}</UiLozenge>
</template>
