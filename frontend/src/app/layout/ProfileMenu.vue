<script setup lang="ts">
import { ArrowLeftRight, LogOut } from 'lucide-vue-next';
import { useRouter } from 'vue-router';
import { useSession } from '@/application/identity';
import { UiAvatar, UiMenuItem, UiPopover } from '@/shared/ui';

const session = useSession();
const router = useRouter();
</script>

<template>
  <UiPopover align="end" :width="240">
    <template #trigger
      ><button type="button" class="rounded-full p-1 hover:bg-hover" aria-label="Your profile">
        <UiAvatar :person="session.person" :size="24" /></button
    ></template>
    <template #default="{ close }">
      <div class="flex items-center gap-3 px-3 py-2">
        <UiAvatar :person="session.person" :size="32" />
        <div class="min-w-0">
          <div class="truncate font-semibold">{{ session.me?.user.display_name }}</div>
          <div class="truncate text-xs text-subtlest">{{ session.me?.user.email }}</div>
        </div>
      </div>
      <div class="my-1 border-t border-border" />
      <UiMenuItem
        v-if="session.orgs.length > 1"
        @click="
          close();
          router.push('/');
        "
        ><ArrowLeftRight :size="16" /> Switch organization</UiMenuItem
      >
      <UiMenuItem
        @click="
          close();
          session.logout();
        "
        ><LogOut :size="16" /> Log out</UiMenuItem
      >
    </template>
  </UiPopover>
</template>
