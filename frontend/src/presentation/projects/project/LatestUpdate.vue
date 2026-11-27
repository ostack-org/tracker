<script setup lang="ts">
import { RichText, UiAvatar, UiSectionToggle } from '@/shared/ui';
import { ago, dateTime } from '@/shared/lib/format';
import type { Update } from '@/domain/projects/types';
import HealthBadge from '../marks/HealthBadge.vue';

defineProps<{ update: Update }>();
const open = defineModel<boolean>('open', { required: true });
const emit = defineEmits<{ viewAll: [] }>();
</script>

<template>
  <section class="mb-6">
    <div class="mb-2 flex items-center gap-2">
      <UiSectionToggle :open="open" @click="open = !open">Latest update</UiSectionToggle>
      <HealthBadge :health="update.health" />
      <button type="button" class="link ml-auto text-sm" @click="emit('viewAll')">View all</button>
    </div>
    <div v-if="open" class="rounded-md border border-border p-4">
      <div class="mb-2 flex items-center gap-2 text-sm">
        <UiAvatar :person="update.author" :size="20" /><span class="text-text">{{
          update.author?.display_name ?? 'Someone'
        }}</span>
        <span class="text-subtlest" :title="dateTime(update.created_at)">{{
          ago(update.created_at)
        }}</span>
      </div>
      <RichText v-if="update.body" :model-value="update.body" :editable="false" />
    </div>
  </section>
</template>
