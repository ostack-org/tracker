<script setup lang="ts">
// The organization's name and logo.
import { UiButton, UiErrorBanner, UiField } from '@/shared/ui';
import { useOrgProfile } from '@/application/identity';
import OrgLogo from '../OrgLogo.vue';

const props = defineProps<{ org: string }>();
const p = useOrgProfile(() => props.org);
const { name, isAdmin } = p;

function onFile(e: Event) {
  const input = e.target as HTMLInputElement;
  const file = input.files?.[0];
  if (file) p.uploadLogo(file);
  input.value = '';
}
</script>

<template>
  <section class="mb-10">
    <h2 class="section-title mb-1">General</h2>
    <p class="mb-4 text-sm text-subtle">
      How the organization appears to its members.
      <template v-if="!isAdmin">Only organization admins can change this.</template>
    </p>
    <UiErrorBanner v-if="p.error.value" class="mb-4" @dismiss="p.error.value = ''">{{
      p.error.value
    }}</UiErrorBanner>

    <form class="max-w-xl space-y-4" @submit.prevent="p.rename.mutate()">
      <UiField label="Name" required
        ><input v-model="name" class="input" required maxlength="80" :disabled="!isAdmin"
      /></UiField>
      <UiField label="Address" as="div">
        <p class="text-sm text-subtle">/{{ org }}</p>
      </UiField>
      <div v-if="isAdmin" class="flex gap-2">
        <UiButton
          type="submit"
          variant="primary"
          :disabled="!p.dirty.value || p.rename.isPending.value"
          >Save</UiButton
        >
      </div>
    </form>

    <h3 class="group-title mb-1 mt-8">Logo</h3>
    <p class="mb-2 text-sm text-subtle">
      Shown in the top bar and on invite pages. PNG, JPEG, WebP or GIF, up to 1 MB.
    </p>
    <div class="flex items-center gap-3">
      <OrgLogo :logo="p.current.value?.logo" :size="48" />
      <template v-if="isAdmin">
        <label class="btn cursor-pointer" :aria-disabled="p.upload.isPending.value">
          {{ p.current.value?.logo ? 'Replace' : 'Upload' }}
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif"
            class="sr-only"
            :disabled="p.upload.isPending.value"
            @change="onFile"
          />
        </label>
        <UiButton
          v-if="p.current.value?.logo"
          variant="subtle"
          :disabled="p.removeLogo.isPending.value"
          @click="p.removeLogo.mutate()"
          >Remove</UiButton
        >
      </template>
    </div>
  </section>
</template>
