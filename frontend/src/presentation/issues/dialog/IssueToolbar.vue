<script setup lang="ts">
import { Link2, Plus } from 'lucide-vue-next';
import { computed } from 'vue';
import { UiButton } from '@/shared/ui';
import { useDialog } from './context';

const { work, children, addChild, addLink } = useDialog();
const canEdit = work.canEdit;
const kind = computed(() => children.kind.value);
const allowed = children.allowed;
</script>

<template>
  <div v-if="canEdit" class="mb-5 flex gap-2">
    <UiButton
      v-if="allowed"
      icon
      class="border border-border bg-transparent"
      :aria-label="kind.addLabel"
      :title="kind.addLabel"
      @click="addChild"
      ><Plus :size="16"
    /></UiButton>
    <UiButton
      icon
      class="border border-border bg-transparent"
      aria-label="Link work item"
      title="Link work item"
      @click="addLink"
      ><Link2 :size="16"
    /></UiButton>
  </div>
</template>
