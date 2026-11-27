<script setup lang="ts">
// Done in green, started in amber, the rest grey.
import { UiProgressBar } from '@/shared/ui';
import { percent, share } from '@/domain/projects/plan';
import type { Progress } from '@/domain/projects/types';

withDefaults(defineProps<{ progress: Progress; label?: boolean }>(), { label: true });
</script>

<template>
  <div
    class="flex items-center gap-2"
    :title="`${progress.done} of ${progress.total} done, ${progress.started} in progress`"
  >
    <UiProgressBar
      :done="share(progress.done, progress)"
      :started="share(progress.started, progress)"
    />
    <span v-if="label" class="w-9 shrink-0 text-right text-xs tabular-nums text-subtle"
      >{{ percent(progress) }}%</span
    >
  </div>
</template>
