<script setup lang="ts">
// Pick a person from the organization (or nobody).
import { computed, ref } from 'vue';
import { UiAvatar, UiMenuItem, UiPopover } from '@/shared/ui';
import type { Person } from '@/shared/domain/person';
import { useMembers } from '@/application/identity/useMembers';
import { useSession } from '@/application/identity/session';
import { searchMembers } from '@/domain/identity/members';

const props = withDefaults(
  defineProps<{ org: string; current: Person | null; disabled?: boolean; allowNone?: boolean }>(),
  { allowNone: true },
);
const emit = defineEmits<{ pick: [id: string | null] }>();
const session = useSession();
const members = useMembers(() => props.org);
const q = ref('');
const list = computed(() => searchMembers(members.data.value ?? [], q.value, session.me?.user.id));
</script>

<template>
  <UiPopover v-if="!disabled" :width="260" @close="q = ''">
    <template #trigger><slot /></template>
    <template #default="{ close }">
      <div class="px-2 pb-1 pt-1">
        <input v-model="q" class="input" placeholder="Search people" autofocus />
      </div>
      <UiMenuItem
        v-if="allowNone"
        :selected="!current"
        @click="
          close();
          emit('pick', null);
        "
      >
        <UiAvatar :person="null" /> Unassigned
      </UiMenuItem>
      <UiMenuItem
        v-for="m in list"
        :key="m.id"
        :selected="current?.id === m.id"
        @click="
          close();
          emit('pick', m.id);
        "
      >
        <UiAvatar :person="m" />
        <span class="min-w-0 flex-1 truncate"
          >{{ m.display_name
          }}<span v-if="m.kind === 'agent'" class="ml-1 text-xs text-subtlest">agent</span></span
        >
      </UiMenuItem>
      <p v-if="members.data.value && !list.length" class="px-3 py-2 text-subtlest">No matches</p>
    </template>
  </UiPopover>
  <slot v-else />
</template>
