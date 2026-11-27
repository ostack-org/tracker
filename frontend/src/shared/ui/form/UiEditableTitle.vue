<script setup lang="ts">
// A heading you edit in place: Enter or leaving it commits, Esc restores.
const props = withDefaults(
  defineProps<{
    original: string;
    label: string;
    readonly?: boolean;
    maxlength?: number;
    size?: 'page' | 'dialog';
  }>(),
  { size: 'page' },
);
const model = defineModel<string>({ required: true });
const emit = defineEmits<{ focus: []; commit: [] }>();
const blur = (e: Event) => (e.target as HTMLElement).blur();
function restore(e: Event) {
  model.value = props.original;
  blur(e);
}
</script>

<template>
  <textarea
    v-model="model"
    rows="1"
    :readonly="readonly"
    :aria-label="label"
    :maxlength="maxlength"
    class="resize-none rounded-md border-2 border-transparent bg-transparent text-text outline-none field-sizing-content hover:bg-hover focus:border-focus focus:bg-input"
    :class="
      size === 'page'
        ? '-mx-1 min-w-0 flex-1 px-1 text-xl font-semibold leading-7'
        : '-mx-2 w-[calc(100%+16px)] px-2 py-1 text-2xl font-medium leading-8'
    "
    @focus="emit('focus')"
    @blur="emit('commit')"
    @keydown.enter.prevent="blur"
    @keydown.esc.prevent="restore"
  />
</template>
