<script setup lang="ts">
// An organization's logo, or the app's mark when it has none.
import { LogoMark } from '@/shared/ui';
import { logoUrl } from '@/domain/identity';

withDefaults(defineProps<{ logo?: string | null; size?: number }>(), { size: 24 });
</script>

<template>
  <img
    v-if="logo"
    :src="logoUrl(logo)"
    alt=""
    class="shrink-0 rounded-md object-contain"
    :style="{ width: `${size}px`, height: `${size}px` }"
  />
  <LogoMark v-else :size="size" />
</template>
