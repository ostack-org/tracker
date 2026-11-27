<script setup lang="ts">
// What cards show under the title, in order. Edits the list it is given.
import { ArrowDown, ArrowUp, Plus, X } from 'lucide-vue-next';
import { computed } from 'vue';
import { UiButton, UiMenuItem, UiPopover } from '@/shared/ui';
import { MAX_CARD_FIELDS, swap } from '@/domain/boards/settingsDraft';

const props = defineProps<{ fields: string[]; options: { key: string; name: string }[] }>();
const nameOf = (key: string) => props.options.find((o) => o.key === key)?.name ?? 'Removed field';
const remaining = computed(() => props.options.filter((o) => !props.fields.includes(o.key)));
</script>

<template>
  <div class="space-y-4">
    <p class="text-sm text-subtle">
      Pick what each card shows under its title, in order. Type, key, title and assignee always
      show.
    </p>
    <div class="flex flex-col gap-1">
      <div
        v-for="(k, i) in fields"
        :key="k"
        class="flex items-center gap-2 rounded-md border border-border px-3 py-2"
      >
        <span class="flex-1 text-sm">{{ nameOf(k) }}</span>
        <UiButton
          variant="subtle"
          icon
          compact
          :disabled="i === 0"
          aria-label="Move up"
          @click="swap(fields, i, i - 1)"
          ><ArrowUp :size="14"
        /></UiButton>
        <UiButton
          variant="subtle"
          icon
          compact
          :disabled="i === fields.length - 1"
          aria-label="Move down"
          @click="swap(fields, i, i + 1)"
          ><ArrowDown :size="14"
        /></UiButton>
        <UiButton
          variant="subtle"
          icon
          compact
          :aria-label="`Remove ${nameOf(k)}`"
          @click="fields.splice(i, 1)"
          ><X :size="14"
        /></UiButton>
      </div>
      <p v-if="!fields.length" class="text-sm text-subtlest">Cards show only the title.</p>
    </div>
    <UiPopover :width="240">
      <template #trigger
        ><UiButton :disabled="fields.length >= MAX_CARD_FIELDS"
          ><Plus :size="16" /> Add field</UiButton
        ></template
      >
      <template #default="{ close }">
        <UiMenuItem
          v-for="o in remaining"
          :key="o.key"
          @click="
            close();
            fields.push(o.key);
          "
          >{{ o.name }}</UiMenuItem
        >
        <p v-if="!remaining.length" class="px-3 py-1.5 text-sm text-subtlest">
          Every field is on the card
        </p>
      </template>
    </UiPopover>
  </div>
</template>
