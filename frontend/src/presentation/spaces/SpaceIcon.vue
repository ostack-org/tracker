<script setup lang="ts">
// A space's avatar: a coloured tile with its first letter.
import { UiLetterTile } from '@/shared/ui';

withDefaults(defineProps<{ space: { key: string; name?: string }; size?: number }>(), { size: 24 });
</script>

<template>
  <UiLetterTile :seed="space.key" :name="space.name ?? space.key" :size="size" />
</template>
