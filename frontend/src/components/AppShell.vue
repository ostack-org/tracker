<script setup lang="ts">
import { useMutation, useQueryClient } from '@tanstack/vue-query'
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { post } from '@/api/client'
import { org as orgPath, useSpaces } from '@/api/queries'
import type { Space } from '@/api/types'
import { useSession } from '@/stores/session'
import CreateIssue from './CreateIssue.vue'
import IssueModal from './IssueModal.vue'
import Modal from './Modal.vue'
import SideNav from './SideNav.vue'
import TopNav from './TopNav.vue'

const props = defineProps<{ org: string }>()
const route = useRoute()
const router = useRouter()
const session = useSession()
const qc = useQueryClient()
onMounted(() => session.load())

const spaces = useSpaces(() => props.org)
const current = computed(() => session.orgs.find((o) => o.subdomain === props.org))
const openIssue = computed(() => (typeof route.query.issue === 'string' ? route.query.issue : null))
const closeIssue = () => router.replace({ query: { ...route.query, issue: undefined } })

// The sidebar folds away; on small screens it starts folded.
const SIDEBAR = 'sidebar'
const sidebar = ref(window.innerWidth >= 900)
try { const v = localStorage.getItem(SIDEBAR); if (v && window.innerWidth >= 900) sidebar.value = v === 'open' } catch { /* private mode */ }
watch(sidebar, (v) => { try { localStorage.setItem(SIDEBAR, v ? 'open' : 'closed') } catch { /* private mode */ } })

const creating = ref(false)
const defaultSpace = computed(() => (typeof route.params.space === 'string' ? route.params.space : spaces.data.value?.find((s) => s.permission === 'edit' || s.permission === 'admin')?.key ?? ''))

const newSpace = ref(false)
const spaceForm = ref({ name: '', key: '', access: 'open' })
const keyTouched = ref(false)
watch(() => spaceForm.value.name, (n) => {
  if (!keyTouched.value) spaceForm.value.key = n.split(/\s+/).filter(Boolean).map((w) => w[0]).join('').replace(/[^A-Za-z]/g, '').slice(0, 4).toUpperCase() || n.replace(/[^A-Za-z]/g, '').slice(0, 3).toUpperCase()
})
const createSpace = useMutation({
  mutationFn: () => post<Space>(`${orgPath(props.org)}/spaces`, { ...spaceForm.value, key: spaceForm.value.key.toUpperCase() }),
  onSuccess: (s) => {
    qc.invalidateQueries({ queryKey: ['spaces'] }); newSpace.value = false
    spaceForm.value = { name: '', key: '', access: 'open' }; keyTouched.value = false
    router.push(`/${props.org}/spaces/${s.key}`)
  },
})
</script>

<template>
  <div class="flex h-full flex-col">
    <TopNav :org="org" :org-name="current?.name ?? org" @toggle-sidebar="sidebar = !sidebar" @create="creating = true" />
    <div class="flex min-h-0 flex-1">
      <SideNav v-if="sidebar" :org="org" class="max-md:fixed max-md:inset-y-0 max-md:top-14 max-md:z-30 max-md:shadow-overlay" @new-space="newSpace = true" />
      <main class="min-w-0 flex-1 overflow-auto">
        <RouterView :key="typeof route.params.space === 'string' ? `space:${route.params.space}` : route.path" />
      </main>
    </div>
    <IssueModal v-if="openIssue" :org="org" :issue-key="openIssue" @close="closeIssue" />
    <CreateIssue v-if="creating" :org="org" :space="defaultSpace" :spaces="spaces.data.value?.filter((s) => s.permission === 'edit' || s.permission === 'admin').map((s) => s.key)"
      @close="creating = false" />
    <Modal v-if="newSpace" title="Create space" @close="newSpace = false">
      <form id="new-space" class="space-y-4" @submit.prevent="createSpace.mutate()">
        <label class="block"><span class="field-label">Name <span class="text-danger">*</span></span><input v-model="spaceForm.name" class="input" required maxlength="80" autofocus /></label>
        <label class="block"><span class="field-label">Key <span class="text-danger">*</span></span>
          <input v-model="spaceForm.key" class="input uppercase" required pattern="[A-Za-z][A-Za-z0-9]{1,9}" maxlength="10" @input="keyTouched = true" />
          <span class="mt-1 block text-xs text-subtlest">Prefixes work item keys, like {{ spaceForm.key || 'KEY' }}-1.</span>
        </label>
        <label class="block"><span class="field-label">Access</span>
          <select v-model="spaceForm.access" class="input">
            <option value="open">Open: anyone in the organization can view and edit</option>
            <option value="limited">Limited: anyone can view, members edit</option>
            <option value="private">Private: only members</option>
          </select>
        </label>
        <p v-if="createSpace.error.value" class="text-sm text-danger">{{ createSpace.error.value.message }}</p>
      </form>
      <template #footer="{ close }">
        <button class="btn btn-subtle" @click="close">Cancel</button>
        <button class="btn btn-primary" form="new-space" :disabled="createSpace.isPending.value">Create</button>
      </template>
    </Modal>
  </div>
</template>
