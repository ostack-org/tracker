<script setup lang="ts">
// A status pill: a dot and the name, in the status's colour or its category's.
import { UiLozenge } from '@/shared/ui';
import type { PaletteColor } from '@/shared/domain/palette';
import { statusTone } from '@/domain/issues/status';
import type { Category } from '@/domain/issues/types';

defineProps<{ name: string; category?: Category | string; color?: PaletteColor | null }>();
</script>

<template>
  <UiLozenge :tone="statusTone(category, color)" dot>{{ name }}</UiLozenge>
</template>
