<script setup lang="ts">
import { ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { LogoMark, UiButton, UiField } from '@/shared/ui';
import { ApiError, errorMessage } from '@/shared/domain/errors';
import { useSession } from '@/application/identity/session';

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
  <div class="flex min-h-full items-center justify-center bg-sunken p-4">
    <form
      class="w-full max-w-[400px] rounded-md bg-overlay px-10 py-8 shadow-overlay max-sm:px-6"
      @submit.prevent="submit"
    >
      <div class="mb-6 flex flex-col items-center gap-3 text-center">
        <LogoMark :size="40" />
        <h1 class="text-base font-semibold text-text">
          {{ mode === 'login' ? 'Log in to continue' : 'Sign up to continue' }}
        </h1>
      </div>
      <div class="space-y-4">
        <UiField v-if="mode === 'register'" label="Full name"
          ><input v-model="name" class="input h-10" required autocomplete="name"
        /></UiField>
        <UiField label="Email"
          ><input
            v-model="email"
            type="email"
            class="input h-10"
            required
            autocomplete="email"
            autofocus
            placeholder="Enter your email"
        /></UiField>
        <UiField label="Password">
          <input
            v-model="password"
            type="password"
            class="input h-10"
            required
            :minlength="mode === 'register' ? 12 : undefined"
            :autocomplete="mode === 'login' ? 'current-password' : 'new-password'"
            placeholder="Enter password"
          />
        </UiField>
        <p v-if="error" class="text-sm text-danger">{{ error }}</p>
        <UiButton type="submit" variant="primary" class="h-10 w-full" :disabled="busy">{{
          mode === 'login' ? 'Log in' : 'Sign up'
        }}</UiButton>
      </div>
      <div class="mt-6 border-t border-border pt-4 text-center text-sm">
        <button v-if="mode === 'login'" type="button" class="link" @click="mode = 'register'">
          Create an account
        </button>
        <button v-else type="button" class="link" @click="mode = 'login'">
          Already have an account? Log in
        </button>
      </div>
    </form>
  </div>
</template>
