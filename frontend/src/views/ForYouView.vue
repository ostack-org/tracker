<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useSearch, useSpaces } from '@/api/queries'
import { ago } from '@/lib/format'
import { useSession } from '@/stores/session'
import SpaceIcon from '@/components/SpaceIcon.vue'
import StatusPill from '@/components/StatusPill.vue'
import TypeIcon from '@/components/TypeIcon.vue'

const props = defineProps<{ org: string }>()
const session = useSession()
const route = useRoute(), router = useRouter()
const spaces = useSpaces(() => props.org)
const mine = useSearch(() => props.org, { assignees: ['me'], status_categories: ['todo', 'in_progress'] }, 200)
const recent = useSearch(() => props.org, {}, 30)
const tab = ref<'assigned' | 'worked'>('assigned')
const rows = computed(() => (tab.value === 'assigned' ? mine.data.value : recent.data.value) ?? [])
const open = (key: string) => router.push({ query: { ...route.query, issue: key } })
const first = computed(() => session.me?.user.display_name.split(' ')[0] ?? '')
const spaceName = (key: string) => spaces.data.value?.find((s) => s.key === key.split('-')[0])?.name ?? key.split('-')[0]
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
        <RouterLink v-for="s in spaces.data.value?.slice(0, 4)" :key="s.key" :to="`/${org}/spaces/${s.key}`"
          class="rounded-lg border border-border bg-raised p-4 shadow-raised transition hover:bg-raised-hover">
          <div class="mb-3 flex items-center gap-3"><SpaceIcon :space="s" :size="32" /><div class="min-w-0"><div class="truncate font-semibold text-text">{{ s.name }}</div><div class="text-xs text-subtle">{{ s.key }}</div></div></div>
          <div class="text-xs text-subtle">{{ (mine.data.value ?? []).filter((c) => c.key.startsWith(s.key + '-')).length }} open work items assigned to you</div>
        </RouterLink>
      </div>
    </section>

    <section>
      <div class="mb-3 flex gap-1" role="tablist">
        <button v-for="t in (['assigned', 'worked'] as const)" :key="t" role="tab" :aria-selected="tab === t"
          class="h-8 rounded-md px-2.5 text-sm font-medium" :class="tab === t ? 'bg-selected text-selected-text' : 'text-subtle hover:bg-hover hover:text-text'" @click="tab = t">
          {{ t === 'assigned' ? 'Assigned to me' : 'Recently updated' }}
          <span v-if="t === 'assigned' && mine.data.value" class="ml-1 rounded-full bg-neutral px-1.5 text-xs">{{ mine.data.value.length }}</span>
        </button>
      </div>
      <p v-if="tab === 'assigned' && mine.data.value && !mine.data.value.length" class="py-10 text-center text-subtle">Nothing assigned to you, {{ first }}. Enjoy the quiet.</p>
      <ul>
        <li v-for="c in rows" :key="c.id" class="flex h-12 cursor-pointer items-center gap-3 rounded-md px-2 hover:bg-hover" @click="open(c.key)">
          <TypeIcon :type="c.type" />
          <div class="min-w-0 flex-1">
            <div class="truncate text-text">{{ c.title }}</div>
            <div class="truncate text-xs text-subtle"><span class="key">{{ c.key }}</span> · {{ spaceName(c.key) }}</div>
          </div>
          <span class="shrink-0 text-xs text-subtle max-sm:hidden">Updated {{ ago(c.updated_at) }}</span>
          <StatusPill :name="c.status.name" :category="c.status.category" />
        </li>
      </ul>
    </section>
  </div>
</template>
