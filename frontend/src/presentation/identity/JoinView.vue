<script setup lang="ts">
// Where an invite link leads: sign up, log in, or join as the person signed in.
import { ref } from 'vue';
import { useRouter } from 'vue-router';
import { Bot, KanbanSquare, Users } from 'lucide-vue-next';
import { type Tab, UiButton, UiErrorBanner, UiField, UiOnboarding, UiSegmented } from '@/shared/ui';
import { useSession } from '@/application/identity';
import { useJoin } from '@/application/identity/useJoin';
import { dateTime } from '@/shared/lib/format';
import OrgLogo from './OrgLogo.vue';

const props = defineProps<{ token: string }>();
const pitch = {
  title: 'Your team is waiting.',
  about: 'Plan and build together, with your coding agents working beside you.',
  points: [
    { icon: Users, text: 'See who is working on what' },
    { icon: KanbanSquare, text: 'Join the spaces and boards your team uses' },
    { icon: Bot, text: 'Connect your agent with your own token' },
  ],
};
const router = useRouter();
const session = useSession();
const j = useJoin(() => props.token);
const mode = ref<'signup' | 'login'>('signup');
const modes: Tab<'signup' | 'login'>[] = [
  { key: 'signup', label: 'New account' },
  { key: 'login', label: 'I have an account' },
];
const email = ref(''),
  password = ref(''),
  name = ref('');
session.load().catch(() => {});

async function submit() {
  const org =
    mode.value === 'signup'
      ? await j.signUp(email.value, password.value, name.value)
      : await j.logIn(email.value, password.value);
  if (org) router.replace(`/${org}`);
}
async function joinAsMe() {
  const org = await j.joinAsMe();
  if (org) router.replace(`/${org}`);
}
</script>

<template>
  <UiOnboarding :pitch="pitch">
    <div v-if="j.link.isPending.value" class="text-subtlest">Loading…</div>

    <div v-else-if="!j.link.data.value" class="space-y-4">
      <h1 class="page-title">This invite link doesn’t work</h1>
      <p class="text-sm text-subtle">
        It has expired or an admin replaced it. Ask them for a new one.
      </p>
      <RouterLink to="/login" class="link text-sm">Go to log in</RouterLink>
    </div>

    <template v-else>
      <div class="mb-5 flex flex-col items-start gap-3">
        <OrgLogo :logo="j.link.data.value.logo" :size="48" />
        <h1 class="page-title">Join {{ j.link.data.value.name }}</h1>
        <p class="text-xs text-subtlest">
          This link works until {{ dateTime(j.link.data.value.expires_at) }}.
        </p>
      </div>
      <UiErrorBanner v-if="j.error.value" class="mb-4" @dismiss="j.error.value = ''">{{
        j.error.value
      }}</UiErrorBanner>

      <div v-if="session.me" class="space-y-3">
        <UiButton
          variant="primary"
          size="lg"
          class="w-full"
          :disabled="j.busy.value"
          @click="joinAsMe"
          >Join as {{ session.me.user.display_name }}</UiButton
        >
        <UiButton variant="subtle" class="w-full" @click="session.logout()"
          >Use another account</UiButton
        >
      </div>

      <form v-else class="space-y-4" @submit.prevent="submit">
        <UiSegmented v-model="mode" :options="modes" label="Account" />
        <UiField v-if="mode === 'signup'" label="Full name"
          ><input v-model="name" class="input input-lg" required autocomplete="name"
        /></UiField>
        <UiField label="Email"
          ><input v-model="email" type="email" class="input input-lg" required autocomplete="email"
        /></UiField>
        <UiField label="Password">
          <input
            v-model="password"
            type="password"
            class="input input-lg"
            required
            :minlength="mode === 'signup' ? 12 : undefined"
            :autocomplete="mode === 'signup' ? 'new-password' : 'current-password'"
          />
        </UiField>
        <UiButton
          type="submit"
          variant="primary"
          size="lg"
          class="w-full"
          :disabled="j.busy.value"
          >{{ mode === 'signup' ? 'Create account and join' : 'Log in and join' }}</UiButton
        >
      </form>
    </template>
  </UiOnboarding>
</template>
