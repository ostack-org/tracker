<script setup lang="ts">
import { ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { Bot, Brain, KanbanSquare } from 'lucide-vue-next';
import { UiButton, UiField, UiOnboarding } from '@/shared/ui';
import { ApiError, errorMessage } from '@/shared/domain/errors';
import { useSession } from '@/application/identity/session';

const pitch = {
  title: 'Welcome back.',
  about: 'Your team and its coding agents pick up where they left off.',
  points: [
    { icon: KanbanSquare, text: 'Spaces, boards, sprints and projects' },
    { icon: Bot, text: 'Agents take issues and report progress over MCP' },
    { icon: Brain, text: 'Decisions and lessons remembered across sessions' },
  ],
};
const session = useSession();
const router = useRouter();
const route = useRoute();
const mode = ref<'login' | 'register'>('login');
const email = ref(''),
  password = ref(''),
  name = ref('');
const error = ref(''),
  busy = ref(false);
const reason = (e: unknown) =>
  e instanceof ApiError && e.status === 403 && mode.value === 'register'
    ? 'Registration is closed. Ask an admin for an invite.'
    : e instanceof Error
      ? e.message
      : errorMessage(e);

async function submit() {
  busy.value = true;
  error.value = '';
  try {
    if (mode.value === 'login') await session.login(email.value, password.value);
    else await session.register(email.value, password.value, name.value);
    router.replace(typeof route.query.next === 'string' ? route.query.next : '/');
  } catch (e) {
    error.value = reason(e);
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <UiOnboarding :pitch="pitch">
    <form @submit.prevent="submit">
      <h1 class="page-title mb-5">{{ mode === 'login' ? 'Log in' : 'Create your account' }}</h1>
      <div class="space-y-4">
        <UiField v-if="mode === 'register'" label="Full name"
          ><input v-model="name" class="input input-lg" required autocomplete="name"
        /></UiField>
        <UiField label="Email"
          ><input
            v-model="email"
            type="email"
            class="input input-lg"
            required
            autocomplete="email"
            autofocus
            placeholder="Enter your email"
        /></UiField>
        <UiField label="Password">
          <input
            v-model="password"
            type="password"
            class="input input-lg"
            required
            :minlength="mode === 'register' ? 12 : undefined"
            :autocomplete="mode === 'login' ? 'current-password' : 'new-password'"
            placeholder="Enter password"
          />
        </UiField>
        <p v-if="error" class="error-text" role="alert">{{ error }}</p>
        <UiButton type="submit" variant="primary" size="lg" class="w-full" :disabled="busy">{{
          mode === 'login' ? 'Log in' : 'Sign up'
        }}</UiButton>
      </div>
      <div class="mt-6 border-t border-border pt-4 text-sm">
        <button v-if="mode === 'login'" type="button" class="link" @click="mode = 'register'">
          Create an account
        </button>
        <button v-else type="button" class="link" @click="mode = 'login'">
          Already have an account? Log in
        </button>
      </div>
    </form>
  </UiOnboarding>
</template>
