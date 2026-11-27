<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import { ChevronRight } from 'lucide-vue-next';
import { LogoMark, UiButton, UiField, UiLetterTile } from '@/shared/ui';
import { useSession } from '@/application/identity/session';

const session = useSession();
const router = useRouter();
const loading = ref(true),
  error = ref('');
const subdomain = ref(''),
  name = ref('');
const reason = (e: unknown) => (e instanceof Error ? e.message : String(e));

onMounted(async () => {
  try {
    await session.load();
    if (session.orgs.length === 1) router.replace(`/${session.orgs[0]!.subdomain}`);
  } catch (e) {
    error.value = reason(e);
  } finally {
    loading.value = false;
  }
});

async function create() {
  error.value = '';
  try {
    await session.createOrg(subdomain.value.toLowerCase(), name.value);
    router.push(`/${subdomain.value.toLowerCase()}`);
  } catch (e) {
    error.value = reason(e);
  }
}
</script>

<template>
  <div class="min-h-full bg-sunken p-4 pt-[10vh]">
    <div class="mx-auto max-w-[480px] rounded-md bg-overlay p-8 shadow-overlay max-sm:p-5">
      <div class="mb-6 flex items-center gap-3">
        <LogoMark :size="32" />
        <h1 class="flex-1 text-xl font-medium text-text">Choose an organization</h1>
        <UiButton variant="subtle" @click="session.logout()">Log out</UiButton>
      </div>
      <div v-if="loading" class="text-subtlest">Loading…</div>
      <template v-else>
        <RouterLink
          v-for="o in session.orgs"
          :key="o.subdomain"
          :to="`/${o.subdomain}`"
          class="mb-1 flex items-center gap-3 rounded-md p-2 hover:bg-hover"
        >
          <UiLetterTile :seed="o.subdomain" :name="o.name" :size="32" />
          <div class="min-w-0 flex-1">
            <div class="truncate font-medium text-text">{{ o.name }}</div>
            <div class="text-xs text-subtle">{{ o.subdomain }} · {{ o.role }}</div>
          </div>
          <ChevronRight :size="16" class="text-subtle" />
        </RouterLink>
        <form class="mt-6 space-y-4 border-t border-border pt-6" @submit.prevent="create">
          <h2 class="font-semibold text-text">Create an organization</h2>
          <UiField label="Name"
            ><input v-model="name" class="input" required placeholder="Acme"
          /></UiField>
          <UiField label="Subdomain"
            ><input
              v-model="subdomain"
              class="input"
              required
              pattern="[a-z0-9]([a-z0-9\-]{0,61}[a-z0-9])?"
              placeholder="acme"
          /></UiField>
          <p v-if="error" class="text-sm text-danger">{{ error }}</p>
          <UiButton type="submit" variant="primary">Create</UiButton>
        </form>
      </template>
    </div>
  </div>
</template>
