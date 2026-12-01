<script setup lang="ts">
// A space's name, key, description, access and lead.
import { useRouter } from 'vue-router';
import { UiButton, UiErrorBanner, UiField, UiAvatar, askToConfirm } from '@/shared/ui';
import { accessOptions } from '@/domain/spaces';
import { useSpaceSettings } from '@/application/spaces';
import { UserPicker } from '@/presentation/identity';

const props = defineProps<{ org: string; space: string }>();
const router = useRouter();
const s = useSpaceSettings(
  () => props.org,
  () => props.space,
  (renamed) => router.replace(`/${props.org}/spaces/${renamed.key}/settings`),
);
const { form, canAdmin } = s;
async function toggleArchive() {
  const archived = !!s.space.data.value?.archived_at;
  if (
    archived ||
    (await askToConfirm({
      title: 'Archive this space?',
      message: 'Its work stays readable, but nobody can change it until restored.',
      action: 'Archive',
    }))
  )
    s.archive.mutate(!archived);
}
</script>

<template>
  <section v-if="s.space.data.value" class="mb-10">
    <h2 class="section-title mb-1">General</h2>
    <p class="mb-4 text-sm text-subtle">
      What the space is called and who can see its work.
      <template v-if="!canAdmin">Only space admins can change these.</template>
    </p>
    <UiErrorBanner v-if="s.error.value" class="mb-4" @dismiss="s.clearError()">{{
      s.error.value
    }}</UiErrorBanner>

    <form class="max-w-xl space-y-4" @submit.prevent="s.save()">
      <UiField label="Name" required
        ><input v-model="form.name" class="input" required maxlength="80" :disabled="!canAdmin"
      /></UiField>
      <UiField label="Key" required>
        <input
          v-model="form.key"
          class="input uppercase"
          required
          pattern="[A-Za-z][A-Za-z0-9_]{1,9}"
          maxlength="10"
          :disabled="!canAdmin"
        />
        <span class="mt-1 block text-xs text-subtlest"
          >Prefixes work item keys. Old keys keep working after a change.</span
        >
      </UiField>
      <UiField label="Description">
        <textarea
          v-model="form.description"
          class="input"
          rows="3"
          :disabled="!canAdmin"
        ></textarea>
      </UiField>
      <UiField label="Access" as="div">
        <div class="space-y-1.5" role="radiogroup" aria-label="Access">
          <label
            v-for="o in accessOptions"
            :key="o.value"
            class="flex items-start gap-2.5 rounded-md border border-border px-3 py-2"
            :class="[
              form.access === o.value && 'border-focus bg-selected',
              canAdmin && 'cursor-pointer hover:bg-hover',
            ]"
          >
            <input
              v-model="form.access"
              type="radio"
              name="access"
              :value="o.value"
              class="mt-1"
              :disabled="!canAdmin"
            />
            <span
              ><span class="block text-sm font-medium text-text">{{ o.label }}</span
              ><span class="block text-xs text-subtle">{{ o.about }}</span></span
            >
          </label>
        </div>
      </UiField>
      <div v-if="canAdmin" class="flex gap-2">
        <UiButton type="submit" variant="primary" :disabled="!s.dirty.value || s.saving.value"
          >Save</UiButton
        >
        <UiButton v-if="s.dirty.value" variant="subtle" @click="s.discard()">Discard</UiButton>
      </div>
    </form>

    <h3 class="group-title mb-1 mt-8">Lead</h3>
    <p class="mb-2 text-sm text-subtle">
      The person to ask about the space. The lead can always edit its work.
    </p>
    <UserPicker
      :org="org"
      :current="s.space.data.value.lead"
      :allow-none="false"
      :disabled="!canAdmin"
      @pick="s.setLead"
    >
      <button type="button" class="field-button max-w-xs" :disabled="!canAdmin">
        <UiAvatar :person="s.space.data.value.lead" />
        {{ s.space.data.value.lead?.display_name ?? 'No lead' }}
      </button>
    </UserPicker>

    <template v-if="canAdmin">
      <h3 class="group-title mb-1 mt-8">
        {{ s.space.data.value.archived_at ? 'Restore' : 'Archive' }}
      </h3>
      <p class="mb-2 text-sm text-subtle">
        {{
          s.space.data.value.archived_at
            ? 'This space is archived and read-only.'
            : 'An archived space is read-only and leaves the spaces list.'
        }}
      </p>
      <UiButton
        :variant="s.space.data.value.archived_at ? 'neutral' : 'danger'"
        :disabled="s.archive.isPending.value"
        @click="toggleArchive"
        >{{ s.space.data.value.archived_at ? 'Restore space' : 'Archive space' }}</UiButton
      >
    </template>
  </section>
</template>
