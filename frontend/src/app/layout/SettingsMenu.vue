<script setup lang="ts">
// Organization settings and the theme.
import { Monitor, Settings } from 'lucide-vue-next';
import { SYSTEM_THEME, UiButton, UiMenuItem, UiPopover, useTheme } from '@/shared/ui';

defineProps<{ org: string }>();
const { preference, themes } = useTheme();
const choices = [...themes, { id: SYSTEM_THEME, label: 'Match system', icon: Monitor }];
</script>

<template>
  <UiPopover align="end" :width="220">
    <template #trigger
      ><UiButton variant="subtle" icon aria-label="Settings"><Settings :size="18" /></UiButton
    ></template>
    <template #default="{ close }">
      <UiMenuItem :to="`/${org}/settings`" @click="close()"
        ><Settings :size="16" /> Organization settings</UiMenuItem
      >
      <div class="menu-heading">Theme</div>
      <UiMenuItem
        v-for="t in choices"
        :key="t.id"
        :selected="preference === t.id"
        check
        @click="
          preference = t.id;
          close();
        "
      >
        <component :is="t.icon" :size="16" /> <span class="flex-1">{{ t.label }}</span>
      </UiMenuItem>
    </template>
  </UiPopover>
</template>
