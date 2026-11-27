<script setup lang="ts">
import { watch } from 'vue';
import { useRouter } from 'vue-router';
import { useSession } from '@/application/identity';

const session = useSession();
const router = useRouter();
watch(
  () => session.authed,
  (v) => {
    if (!v) router.push('/login');
  },
);
</script>

<template>
  <RouterView />
</template>
