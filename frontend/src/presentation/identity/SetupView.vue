<script setup lang="ts">
// The welcome screen of a new install: the admin's account, the organization,
// then an invite link for the team.
import { Bot, Brain, ImagePlus, KanbanSquare, Link2, ShieldCheck, Users } from 'lucide-vue-next';
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useRouter } from 'vue-router';
import { UiButton, UiErrorBanner, UiField, UiOnboarding } from '@/shared/ui';
import { setupSteps } from '@/domain/identity';
import { isSetupNeeded, isSignedIn } from '@/application/identity';
import { useSetupWizard } from '@/application/identity/useSetupWizard';
import InviteLinkPanel from './InviteLinkPanel.vue';

const router = useRouter();
const w = useSetupWizard();
const { form, step } = w;
const index = computed(() => setupSteps.findIndex((s) => s.key === step.value));

// Each step's heading beside its form, and what the light panel says about the
// tool while it is filled in.
const pitch = {
  admin: {
    heading: 'Create the admin account',
    title: 'Work, planned with your agents.',
    about:
      'ostack tracker is the task manager your coding agents use too. They pick up work, report progress and hand off over MCP, beside your team.',
    points: [
      { icon: Bot, text: 'Claude Code and others take issues and move them along' },
      { icon: ShieldCheck, text: 'Agents act with their person’s rights, and history shows both' },
    ],
  },
  org: {
    heading: 'Name your organization',
    title: 'One place for every team.',
    about:
      'Spaces, boards, sprints, projects and documents, set up the simple way: fixed roles, no schemes to map.',
    points: [
      { icon: KanbanSquare, text: 'Boards and sprints for each space' },
      { icon: Brain, text: 'Team memory agents carry from one session to the next' },
    ],
  },
  invite: {
    heading: 'Invite your team',
    title: 'Better together.',
    about:
      'Share one link. Anyone who opens it in the next 24 hours joins, with no email server needed.',
    points: [
      { icon: Link2, text: 'A new link replaces the old one, so a leaked link doesn’t last' },
      { icon: Users, text: 'Make a new link any time in Organization settings' },
    ],
  },
} as const;
const current = computed(() => pitch[step.value]);

onMounted(async () => {
  if (!(await isSetupNeeded())) router.replace(isSignedIn() ? '/' : '/login');
});

// A preview of the picked logo, released when replaced or left.
const logoPreview = ref('');
watch(w.logo, (file) => {
  if (logoPreview.value) URL.revokeObjectURL(logoPreview.value);
  logoPreview.value = file ? URL.createObjectURL(file) : '';
});
onBeforeUnmount(() => logoPreview.value && URL.revokeObjectURL(logoPreview.value));

function onFile(e: Event) {
  const input = e.target as HTMLInputElement;
  w.pickLogo(input.files?.[0] ?? null);
  input.value = '';
}
</script>

<template>
  <UiOnboarding :pitch="current">
    <div class="mb-6 flex gap-1.5" role="list" aria-label="Setup steps">
      <span
        v-for="(s, i) in setupSteps"
        :key="s.key"
        role="listitem"
        class="h-1 flex-1 overflow-hidden rounded-full bg-neutral"
        :aria-current="i === index ? 'step' : undefined"
        :aria-label="`${s.label}${i < index ? ', done' : ''}`"
        ><span
          class="block h-full rounded-full bg-brand transition-[width] duration-500 ease-out"
          :style="{ width: i <= index ? '100%' : '0%' }"
      /></span>
    </div>

    <Transition name="step" mode="out-in">
      <div :key="step">
        <p class="eyebrow mb-2 text-link!">
          Step {{ index + 1 }} of {{ setupSteps.length }} · {{ setupSteps[index]!.label }}
        </p>
        <h1 class="page-title mb-5">
          {{ current.heading }}
        </h1>

        <UiErrorBanner v-if="w.error.value" class="mb-4" @dismiss="w.error.value = ''">{{
          w.error.value
        }}</UiErrorBanner>

        <form v-if="step === 'admin'" class="space-y-4" @submit.prevent="w.toOrg()">
          <UiField label="Full name" required
            ><input
              v-model="form.display_name"
              class="input input-lg"
              required
              autocomplete="name"
              autofocus
          /></UiField>
          <UiField label="Email" required
            ><input
              v-model="form.email"
              type="email"
              class="input input-lg"
              required
              autocomplete="email"
          /></UiField>
          <div class="grid gap-4 sm:grid-cols-2">
            <UiField label="Password" required>
              <input
                v-model="form.password"
                type="password"
                class="input input-lg"
                required
                minlength="12"
                maxlength="72"
                autocomplete="new-password"
              />
            </UiField>
            <UiField label="Confirm password" required
              ><input
                v-model="form.confirm"
                type="password"
                class="input input-lg"
                required
                autocomplete="new-password"
            /></UiField>
          </div>
          <p class="-mt-2 text-xs text-subtlest">
            At least 12 characters. You’ll own the organization.
          </p>
          <UiButton type="submit" variant="primary" size="lg" class="w-full">Continue</UiButton>
        </form>

        <form v-else-if="step === 'org'" class="space-y-4" @submit.prevent="w.create()">
          <UiField label="Organization name" required>
            <input
              v-model="form.organization"
              class="input input-lg"
              required
              maxlength="80"
              autofocus
              autocomplete="organization"
            />
            <span class="mt-1 block text-xs text-subtlest">{{
              form.organization.trim()
                ? `Its address will be /${w.subdomain.value}`
                : 'You can rename it later in settings.'
            }}</span>
          </UiField>
          <UiField label="Logo" as="div">
            <div class="flex items-center gap-3">
              <img
                v-if="logoPreview"
                :src="logoPreview"
                alt="Logo preview"
                class="size-12 rounded-md border border-border object-contain"
              />
              <span
                v-else
                class="flex size-12 items-center justify-center rounded-md border border-dashed border-border text-subtlest"
                ><ImagePlus :size="20"
              /></span>
              <label class="btn cursor-pointer">
                {{ w.logo.value ? 'Change' : 'Upload' }}
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  class="sr-only"
                  @change="onFile"
                />
              </label>
              <UiButton v-if="w.logo.value" variant="subtle" @click="w.pickLogo(null)"
                >Remove</UiButton
              >
            </div>
            <span class="mt-1 block text-xs text-subtlest"
              >Optional. PNG, JPEG, WebP or GIF, up to 1 MB.</span
            >
          </UiField>
          <div class="flex gap-2">
            <UiButton size="lg" :disabled="w.busy.value" @click="step = 'admin'">Back</UiButton>
            <UiButton
              type="submit"
              variant="primary"
              size="lg"
              class="flex-1"
              :disabled="w.busy.value"
              >{{ w.busy.value ? 'Setting up…' : 'Create organization' }}</UiButton
            >
          </div>
        </form>

        <div v-else class="space-y-4">
          <InviteLinkPanel :org="w.org.value" />
          <UiButton
            variant="primary"
            size="lg"
            class="w-full"
            @click="router.replace(`/${w.org.value}`)"
            >Go to your workspace</UiButton
          >
        </div>
      </div>
    </Transition>
  </UiOnboarding>
</template>

<style scoped>
.step-enter-active,
.step-leave-active {
  transition:
    opacity 0.25s ease,
    transform 0.25s ease;
}
.step-enter-from {
  opacity: 0;
  transform: translateY(8px);
}
.step-leave-to {
  opacity: 0;
  transform: translateY(-8px);
}

@media (prefers-reduced-motion: reduce) {
  .step-enter-active,
  .step-leave-active {
    transition: none;
  }
}
</style>
