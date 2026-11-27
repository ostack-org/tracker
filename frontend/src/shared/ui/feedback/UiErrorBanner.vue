<script setup lang="ts">
// A failed action, shown until dismissed.
const emit = defineEmits<{ dismiss: [] }>();
</script>

<template>
  <p
    class="flex items-center gap-2 rounded-md bg-danger-bg px-3 py-2 text-sm text-danger"
    role="alert"
  >
    <slot /> <button type="button" class="link ml-auto" @click="emit('dismiss')">Dismiss</button>
  </p>
</template>
