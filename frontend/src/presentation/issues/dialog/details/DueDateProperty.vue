<script setup lang="ts">
import DateProperty from './DateProperty.vue';
import { useProperty } from './useProperty';

const { issue, canEdit, update } = useProperty();
</script>

<template>
  <DateProperty
    label="Due date"
    :value="issue.due_date"
    :editable="canEdit"
    @change="(v) => update({ due_date: v })"
  />
</template>
