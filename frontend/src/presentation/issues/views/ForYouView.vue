<script setup lang="ts">
import { computed, ref } from 'vue';
import { useSession } from '@/application/identity';
import { spaceKeyOf } from '@/domain/spaces';
import { useSpaces } from '@/application/spaces';
import { SpaceIcon } from '@/presentation/spaces';
import { useIssueLink } from '@/shared/composables/useIssueLink';
import { useSearch } from '@/application/issues/queries';
import RecentIssueRow from './RecentIssueRow.vue';

const props = defineProps<{ org: string }>();
const session = useSession();
const { openIssue } = useIssueLink();
const spaces = useSpaces(() => props.org);
const mine = useSearch(
  () => props.org,
  { assignees: ['me'], status_categories: ['todo', 'in_progress'] },
  200,
);
const recent = useSearch(() => props.org, {}, 30);
const tab = ref<'assigned' | 'worked'>('assigned');
const rows = computed(() => (tab.value === 'assigned' ? mine.data.value : recent.data.value) ?? []);
const first = computed(() => session.me?.user.display_name.split(' ')[0] ?? '');
const spaceName = (key: string) =>
  spaces.data.value?.find((s) => s.key === spaceKeyOf(key))?.name ?? spaceKeyOf(key);
const openCount = (space: string) =>
  (mine.data.value ?? []).filter((c) => spaceKeyOf(c.key) === space).length;
</script>

<template>
  <div class="mx-auto max-w-[1100px] px-6 py-8 max-sm:px-4">
    <h1 class="mb-6 text-2xl font-medium text-text">For you</h1>
    <section class="mb-8">
      <div class="mb-3 flex items-center justify-between">
        <h2 class="font-semibold text-subtle">Recent spaces</h2>
        <RouterLink :to="`/${org}/spaces`" class="link text-sm">View all spaces</RouterLink>
      </div>
      <div class="grid grid-cols-[repeat(auto-fill,minmax(220px,1fr))] gap-4">
        <RouterLink
          v-for="s in spaces.data.value?.slice(0, 4)"
          :key="s.key"
          :to="`/${org}/spaces/${s.key}`"
          class="rounded-lg border border-border bg-raised p-4 shadow-raised transition hover:bg-raised-hover"
        >
          <div class="mb-3 flex items-center gap-3">
            <SpaceIcon :space="s" :size="32" />
            <div class="min-w-0">
              <div class="truncate font-semibold text-text">{{ s.name }}</div>
              <div class="text-xs text-subtle">{{ s.key }}</div>
            </div>
          </div>
          <div class="text-xs text-subtle">
            {{ openCount(s.key) }} open work items assigned to you
          </div>
        </RouterLink>
      </div>
    </section>

    <section>
      <div class="mb-3 flex gap-1" role="tablist">
        <button
          v-for="t in ['assigned', 'worked'] as const"
          :key="t"
          type="button"
          role="tab"
          :aria-selected="tab === t"
          class="pill-tab"
          :class="tab === t ? 'pill-active' : 'pill-idle'"
          @click="tab = t"
        >
          {{ t === 'assigned' ? 'Assigned to me' : 'Recently updated' }}
          <span
            v-if="t === 'assigned' && mine.data.value"
            class="ml-0.5 rounded-full bg-neutral px-1.5 text-xs"
            >{{ mine.data.value.length }}</span
          >
        </button>
      </div>
      <p
        v-if="tab === 'assigned' && mine.data.value && !mine.data.value.length"
        class="py-10 text-center text-subtle"
      >
        Nothing assigned to you, {{ first }}. Enjoy the quiet.
      </p>
      <ul>
        <RecentIssueRow
          v-for="c in rows"
          :key="c.id"
          :card="c"
          :space="spaceName(c.key)"
          @click="openIssue(c.key)"
        />
      </ul>
    </section>
  </div>
</template>
