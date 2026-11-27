<script setup lang="ts">
import DateProperty from './DateProperty.vue';
import { useProperty } from './useProperty';

const { issue, canEdit, update } = useProperty();
</script>

<template>
  <DateProperty
    label="Start date"
    :value="issue.start_date"
    :editable="canEdit"
    @change="(v) => update({ start_date: v })"
  />
</template>
