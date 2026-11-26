<script setup lang="ts">
import { ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ApiError } from '@/api/client'
import LogoMark from '@/components/LogoMark.vue'
import { useSession } from '@/stores/session'

const session = useSession()
const router = useRouter()
const route = useRoute()
const mode = ref<'login' | 'register'>('login')
const email = ref(''), password = ref(''), name = ref('')
const error = ref(''), busy = ref(false)

async function submit() {
  busy.value = true; error.value = ''
  try {
    if (mode.value === 'login') await session.login(email.value, password.value)
    else await session.register(email.value, password.value, name.value)
    router.replace(typeof route.query.next === 'string' ? route.query.next : '/')
  } catch (e) {
    error.value = e instanceof ApiError && e.status === 403 && mode.value === 'register'
      ? 'Registration is closed. Ask an admin for an invite.' : e instanceof Error ? e.message : String(e)
  } finally { busy.value = false }
}
</script>

<template>
  <div class="flex min-h-full items-center justify-center bg-sunken p-4">
    <form class="w-full max-w-[400px] rounded-md bg-overlay px-10 py-8 shadow-overlay max-sm:px-6" @submit.prevent="submit">
      <div class="mb-6 flex flex-col items-center gap-3 text-center">
        <LogoMark :size="40" />
        <h1 class="text-base font-semibold text-text">{{ mode === 'login' ? 'Log in to continue' : 'Sign up to continue' }}</h1>
      </div>
      <div class="space-y-4">
        <label v-if="mode === 'register'" class="block"><span class="field-label">Full name</span><input v-model="name" class="input h-10" required autocomplete="name" /></label>
        <label class="block"><span class="field-label">Email</span><input v-model="email" type="email" class="input h-10" required autocomplete="email" autofocus placeholder="Enter your email" /></label>
        <label class="block"><span class="field-label">Password</span>
          <input v-model="password" type="password" class="input h-10" required :minlength="mode === 'register' ? 12 : undefined" :autocomplete="mode === 'login' ? 'current-password' : 'new-password'" placeholder="Enter password" />
        </label>
        <p v-if="error" class="text-sm text-danger">{{ error }}</p>
        <button class="btn btn-primary h-10 w-full" :disabled="busy">{{ mode === 'login' ? 'Log in' : 'Sign up' }}</button>
      </div>
      <div class="mt-6 border-t border-border pt-4 text-center text-sm">
        <button v-if="mode === 'login'" type="button" class="link" @click="mode = 'register'">Create an account</button>
        <button v-else type="button" class="link" @click="mode = 'login'">Already have an account? Log in</button>
      </div>
    </form>
  </div>
</template>
