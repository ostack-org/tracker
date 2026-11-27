<script setup lang="ts">
// A link in the sidebar, highlighted on its page (and, unless exact, below it).
import { computed } from 'vue';
import { useRoute } from 'vue-router';

const props = defineProps<{ to: string; exact?: boolean }>();
const route = useRoute();
const active = computed(
  () => route.path === props.to || (!props.exact && route.path.startsWith(props.to + '/')),
);
</script>

<template>
  <RouterLink :to="to" class="nav-item" :class="active && 'nav-active'"><slot /></RouterLink>
</template>
