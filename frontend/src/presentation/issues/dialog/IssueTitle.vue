<script setup lang="ts">
import { UiEditableTitle } from '@/shared/ui';
import { useTitleDraft } from '@/application/issues/useTitleDraft';
import { useDialog } from './context';

const { work } = useDialog();
const canEdit = work.canEdit,
  item = work.item;
const { title, editing, save } = useTitleDraft(work);
</script>

<template>
  <UiEditableTitle
    v-model="title"
    size="dialog"
    class="mb-3"
    label="Summary"
    :original="item!.title"
    :readonly="!canEdit"
    @focus="editing = true"
    @commit="save"
  />
</template>
