<script setup lang="ts">
import { dismissQuestion, question } from './dialogs';
import UiQuestionDialog from './UiQuestionDialog.vue';
</script>

<template>
  <UiQuestionDialog
    v-if="question"
    :key="question.title"
    :question="question"
    @dismiss="dismissQuestion"
  />
</template>
