<script setup lang="ts">
// Organization settings, or one space's when `space` is given. Other contexts
// add sections before these through `extra` and the `section` slot.
import { computed, ref } from 'vue';
import { useWorkSettings } from '@/application/issues/useWorkSettings';
import ConfigListSection from './ConfigListSection.vue';
import { provideSettings } from './context';
import CustomFieldsSection from './CustomFieldsSection.vue';
import LayoutSection from './LayoutSection.vue';
import WorkflowsSection from './WorkflowsSection.vue';

const props = defineProps<{
  org: string;
  space?: string;
  extra?: { key: string; label: string }[];
}>();
const settings = useWorkSettings(
  () => props.org,
  () => props.space,
);
provideSettings(settings);
const { canWrite, error } = settings;

type Own = 'fields' | 'types' | 'statuses' | 'workflows' | 'priorities';
const own = [
  { key: 'fields', label: 'Fields and layout' },
  { key: 'types', label: 'Work types' },
  { key: 'statuses', label: 'Statuses' },
  { key: 'workflows', label: 'Workflows' },
  { key: 'priorities', label: 'Priorities' },
] as const satisfies readonly { key: Own; label: string }[];
const sections = computed(() => [...(props.extra ?? []), ...own]);
const section = ref<string>(props.extra?.[0]?.key ?? 'fields');
const ownSection = computed(() => own.find((s) => s.key === section.value));
const title = computed(() => (props.space ? 'Space settings' : 'Organization settings'));
</script>

<template>
  <div class="page mx-auto flex w-full max-w-5xl gap-8 max-md:flex-col">
    <aside class="w-52 shrink-0">
      <h1 v-if="!space" class="page-title mb-4">{{ title }}</h1>
      <nav
        class="flex flex-col gap-0.5 max-md:flex-row max-md:overflow-x-auto"
        aria-label="Settings"
      >
        <button
          v-for="s in sections"
          :key="s.key"
          type="button"
          class="pill-tab text-left"
          :class="section === s.key ? 'pill-active' : 'pill-idle'"
          @click="
            section = s.key;
            error = '';
          "
        >
          {{ s.label }}
        </button>
      </nav>
    </aside>

    <main v-if="!ownSection" class="min-w-0 flex-1">
      <slot name="section" :section="section" />
    </main>
    <main v-else class="min-w-0 flex-1">
      <p class="mb-5 rounded-lg bg-sunken px-4 py-3 text-sm text-subtle">
        <template v-if="space"
          >This space uses the organization’s templates. What you add here applies only to
          {{ space }}; template rows are shown for reference.</template
        >
        <template v-else
          >These are the templates every space starts from. Spaces can add their own on
          top.</template
        >
        <template v-if="!canWrite">
          You can view these settings, but only {{ space ? 'space' : 'organization' }} admins can
          change them.</template
        >
      </p>
      <p
        v-if="error"
        class="mb-4 rounded-lg bg-danger-bg px-4 py-2.5 text-sm text-danger"
        role="alert"
      >
        {{ error }}
      </p>

      <template v-if="section === 'fields'">
        <LayoutSection />
        <CustomFieldsSection />
      </template>
      <WorkflowsSection v-else-if="section === 'workflows'" />
      <ConfigListSection
        v-else
        :kind="ownSection.key as 'types' | 'statuses' | 'priorities'"
        :title="ownSection.label"
      />
    </main>
  </div>
</template>
