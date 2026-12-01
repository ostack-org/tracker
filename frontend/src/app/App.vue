<script setup lang="ts">
import { watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useSession } from '@/application/identity';
import { dismissQuestion, UiDialogHost } from '@/shared/ui';

const session = useSession();
const router = useRouter();
const route = useRoute();
// A question belongs to the screen that asked it.
watch(() => route.fullPath, dismissQuestion);
watch(
  () => session.authed,
  (v) => {
    if (!v) router.push('/login');
  },
);
</script>

<template>
  <RouterView />
  <UiDialogHost />
</template>
