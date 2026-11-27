<script setup lang="ts">
import { computed } from 'vue';
import { UiButton } from '@/shared/ui';
import { useDialog } from './context';

const { work, links } = useDialog();
const { adding, type, target, phrases } = links;
const candidates = computed(() =>
  links.candidates.data.value?.filter((c) => c.key !== work.item.value!.key),
);
const pending = computed(() => links.add.isPending.value);
</script>

<template>
  <form class="mb-3 flex flex-wrap gap-2" @submit.prevent="links.add.mutate()">
    <select v-model="type" class="input w-44">
      <option v-for="p in phrases" :key="p" :value="p">{{ p }}</option>
    </select>
    <input
      v-model="target"
      class="input min-w-48 flex-1"
      list="link-candidates"
      placeholder="Search or type a key, e.g. PAY-12"
      required
      autofocus
    />
    <datalist id="link-candidates">
      <option v-for="c in candidates" :key="c.key" :value="c.key">{{ c.title }}</option>
    </datalist>
    <UiButton type="submit" variant="primary" :disabled="pending">Link</UiButton>
    <UiButton variant="subtle" @click="adding = false">Cancel</UiButton>
  </form>
</template>
