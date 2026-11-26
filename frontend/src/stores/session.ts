import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { api, get, onAuthChange, post, setTokens, signedIn } from '@/api/client'
import type { Me } from '@/api/types'

export const useSession = defineStore('session', () => {
  const me = ref<Me | null>(null)
  const authed = ref(signedIn())
  onAuthChange((v) => { authed.value = v; if (!v) me.value = null })

  async function load() {
    if (authed.value && !me.value) me.value = await get<Me>('/v1/me')
    return me.value
  }
  async function login(email: string, password: string) {
    setTokens(await post('/v1/auth/login', { email, password }))
    me.value = null
    await load()
  }
  async function register(email: string, password: string, display_name: string) {
    await post('/v1/auth/register', { email, password, display_name })
    await login(email, password)
  }
  async function logout() {
    try { await api('POST', '/v1/auth/logout', {}, false) } catch { /* already gone */ }
    setTokens(null)
  }
  async function createOrg(subdomain: string, name: string) {
    await post('/v1/orgs', { subdomain, name })
    me.value = null
    await load()
  }
  const orgs = computed(() => me.value?.organizations ?? [])
  return { me, authed, orgs, load, login, register, logout, createOrg }
})
