<script setup lang="ts">
import { Trash2 } from 'lucide-vue-next';
import { RichText, UiAvatar, UiButton } from '@/shared/ui';
import { ago, dateTime } from '@/shared/lib/format';
import type { Update } from '@/domain/projects/types';
import HealthBadge from '../marks/HealthBadge.vue';

defineProps<{ update: Update }>();
const emit = defineEmits<{ remove: [] }>();
</script>

<template>
  <li class="group rounded-lg border border-border p-4">
    <div class="mb-2 flex items-center gap-2 text-sm">
      <HealthBadge :health="update.health" />
      <span class="text-subtlest">·</span>
      <UiAvatar :person="update.author" :size="20" /><span class="text-text">{{
        update.author?.display_name ?? 'Someone'
      }}</span>
      <span class="text-subtlest" :title="dateTime(update.created_at)">{{
        ago(update.created_at)
      }}</span>
      <UiButton
        v-if="update.can_delete"
        variant="subtle"
        size="sm"
        icon
        class="ml-auto invisible text-subtle group-hover:visible"
        aria-label="Delete update"
        @click="emit('remove')"
        ><Trash2 :size="14"
      /></UiButton>
    </div>
    <RichText v-if="update.body" :model-value="update.body" :editable="false" />
  </li>
</template>
