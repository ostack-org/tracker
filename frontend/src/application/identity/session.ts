import { defineStore } from 'pinia';
import { computed, ref } from 'vue';
import { onAuthChange, setTokens, signedIn } from '@/infrastructure/http/client';
import type { Person } from '@/shared/domain/person';
import type { Me } from '@/domain/identity/types';
import { identityApi } from '@/infrastructure/api/identity/identityApi';

/** Whether there is a session at all, for use before the store exists (route guards). */
export const isSignedIn = signedIn;

export const useSession = defineStore('session', () => {
  const me = ref<Me | null>(null);
  const authed = ref(signedIn());
  onAuthChange((v) => {
    authed.value = v;
    if (!v) me.value = null;
  });

  async function load() {
    if (authed.value && !me.value) me.value = await identityApi.me();
    return me.value;
  }
  async function login(email: string, password: string) {
    setTokens(await identityApi.login(email, password));
    me.value = null;
    await load();
  }
  async function register(email: string, password: string, display_name: string) {
    await identityApi.register(email, password, display_name);
    await login(email, password);
  }
  async function logout() {
    try {
      await identityApi.logout();
    } catch {
      /* already gone */
    }
    setTokens(null);
  }
  async function createOrg(subdomain: string, name: string) {
    await identityApi.createOrg(subdomain, name);
    me.value = null;
    await load();
  }
  const orgs = computed(() => me.value?.organizations ?? []);
  /** The signed-in user as a person, for avatars. */
  const person = computed<Person | null>(() =>
    me.value ? { id: me.value.user.id, display_name: me.value.user.display_name } : null,
  );
  return { me, person, authed, orgs, load, login, register, logout, createOrg };
});
