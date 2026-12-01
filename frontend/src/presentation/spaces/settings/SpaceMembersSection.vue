<script setup lang="ts">
// Who belongs to a space and with which role.
import { UserPlus, Users, X } from 'lucide-vue-next';
import { computed, ref } from 'vue';
import {
  UiAvatar,
  UiButton,
  UiErrorBanner,
  UiMenuItem,
  UiPopover,
  askToConfirm,
} from '@/shared/ui';
import { spaceRoles, type SpaceMember, type SpaceRole } from '@/domain/spaces';
import { useSpaceMembers } from '@/application/spaces';
import { UserPicker } from '@/presentation/identity';

const props = defineProps<{ org: string; space: string }>();
const m = useSpaceMembers(
  () => props.org,
  () => props.space,
);
const { canAdmin } = m;
const newRole = ref<SpaceRole>('Member');
const freeGroups = computed(() =>
  (m.groups.data.value ?? []).filter((g) => !m.groupIds.value.has(g.id)),
);
function addUser(id: string | null) {
  if (id && !m.userIds.value.has(id)) m.add.mutate({ role: newRole.value, user_id: id });
}
const nameOf = (x: SpaceMember) => x.user?.display_name ?? x.group?.name ?? 'Space lead';
async function remove(x: SpaceMember) {
  if (
    await askToConfirm({
      title: `Remove ${nameOf(x)} from the space?`,
      action: 'Remove',
      danger: true,
    })
  )
    m.remove.mutate(x.id);
}
const clearError = () => {
  m.add.reset();
  m.setRole.reset();
  m.remove.reset();
};
</script>

<template>
  <section class="mb-10">
    <h2 class="section-title mb-1">Members</h2>
    <p class="mb-4 text-sm text-subtle">
      <template v-for="(r, i) in spaceRoles" :key="r.role"
        >{{ i ? ' ' : '' }}<strong class="font-medium text-text">{{ r.label }}s</strong>
        {{ r.about.toLowerCase() }}.</template
      >
      Organization admins can always manage the space.
    </p>
    <UiErrorBanner v-if="m.error.value" class="mb-4" @dismiss="clearError">{{
      m.error.value
    }}</UiErrorBanner>

    <div v-if="canAdmin" class="mb-3 flex flex-wrap items-center gap-2">
      <UserPicker :org="org" :current="null" :allow-none="false" @pick="addUser">
        <UiButton variant="primary"><UserPlus :size="16" /> Add people</UiButton>
      </UserPicker>
      <UiPopover :width="240">
        <template #trigger
          ><UiButton><Users :size="16" /> Add a group</UiButton></template
        >
        <template #default="{ close }">
          <UiMenuItem
            v-for="g in freeGroups"
            :key="g.id"
            @click="
              close();
              m.add.mutate({ role: newRole, group_id: g.id });
            "
            ><Users :size="16" />
            <span class="min-w-0 flex-1 truncate">{{ g.name }}</span>
            <span class="text-xs text-subtlest">{{ g.members ?? 0 }}</span></UiMenuItem
          >
          <p v-if="!freeGroups.length" class="px-3 py-2 text-subtlest">No groups to add</p>
        </template>
      </UiPopover>
      <label class="ml-auto flex items-center gap-2 text-sm text-subtle"
        >as
        <select v-model="newRole" class="input w-32">
          <option v-for="r in spaceRoles" :key="r.role" :value="r.role">{{ r.label }}</option>
        </select>
      </label>
    </div>

    <ul class="divide-y divide-border rounded-md border border-border">
      <li v-for="x in m.members.data.value" :key="x.id" class="flex h-12 items-center gap-3 px-3">
        <UiAvatar v-if="x.user" :person="x.user" />
        <span
          v-else
          class="grid size-6 shrink-0 place-items-center rounded-full bg-neutral text-subtle"
          ><Users :size="14"
        /></span>
        <span class="min-w-0 flex-1 truncate text-sm text-text"
          >{{ nameOf(x)
          }}<span v-if="x.group" class="ml-1.5 text-xs text-subtlest">group</span></span
        >
        <select
          v-if="canAdmin && !x.is_space_lead"
          class="input input-sm w-32"
          :value="x.role"
          :aria-label="`Role of ${nameOf(x)}`"
          @change="
            m.setRole.mutate({
              id: x.id,
              role: ($event.target as HTMLSelectElement).value as SpaceRole,
            })
          "
        >
          <option v-for="r in spaceRoles" :key="r.role" :value="r.role">{{ r.label }}</option>
        </select>
        <span v-else class="text-sm text-subtle">{{
          spaceRoles.find((r) => r.role === x.role)?.label ?? x.role
        }}</span>
        <UiButton
          v-if="canAdmin && !x.is_space_lead"
          variant="subtle"
          icon
          compact
          :aria-label="`Remove ${nameOf(x)}`"
          title="Remove"
          @click="remove(x)"
          ><X :size="16"
        /></UiButton>
      </li>
      <li v-if="m.members.data.value && !m.members.data.value.length" class="px-3 py-3 text-subtle">
        No members yet.
      </li>
    </ul>
  </section>
</template>
