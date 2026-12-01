<script setup lang="ts">
import { Pencil, Plus, Trash2 } from 'lucide-vue-next';
import { computed, ref } from 'vue';
import { UiButton, askToConfirm } from '@/shared/ui';
import { draftOf, type FieldDraft } from '@/domain/issues/fieldDraft';
import { fieldTypeNames } from '@/domain/issues/fields';
import { describeScale } from '@/domain/issues/scales';
import type { Field } from '@/domain/issues/types';
import { useSettings } from './context';
import FieldDialog from './FieldDialog.vue';
import ScopeBadge from './ScopeBadge.vue';

const settings = useSettings();
const { config, canWrite, mine } = settings;
const fields = computed(() => config.data.value?.fields ?? []);
const hasPoints = computed(() => fields.value.some((f) => f.name.toLowerCase() === 'story points'));
const draft = ref<FieldDraft | null>(null);
const edit = (f?: Field) => {
  draft.value = draftOf(f);
};
const subtitle = (f: Field) =>
  f.description || describeScale(f) || f.options.map((o) => o.name).join(', ');
async function remove(f: Field) {
  if (
    await askToConfirm({
      title: `Delete the field “${f.name}”?`,
      message: 'Its values on every work item are deleted too.',
      action: 'Delete field',
      danger: true,
    })
  )
    settings.removeField(f.id);
}
</script>

<template>
  <section>
    <div class="mb-1 flex items-center gap-2">
      <h2 class="section-title">Custom fields</h2>
      <template v-if="canWrite">
        <UiButton v-if="!hasPoints" size="sm" class="ml-auto" @click="settings.addStoryPoints()"
          ><Plus :size="14" /> Story points</UiButton
        >
        <UiButton variant="primary" size="sm" :class="hasPoints && 'ml-auto'" @click="edit()"
          ><Plus :size="14" /> Add field</UiButton
        >
      </template>
    </div>
    <p class="mb-3 text-sm text-subtle">
      Extra details to track on work items, like story points, team or environment. Boards can show
      them on cards.
    </p>
    <div class="overflow-hidden rounded-lg border border-border">
      <div
        v-for="f in fields"
        :key="f.id"
        class="flex min-h-11 items-center gap-3 border-b border-border px-3 py-2 last:border-0"
      >
        <div class="min-w-0 flex-1">
          <div class="truncate text-sm font-medium text-text">{{ f.name }}</div>
          <div v-if="f.description || f.options.length" class="truncate text-xs text-subtlest">
            {{ subtitle(f) }}
          </div>
        </div>
        <span class="text-xs text-subtle">{{ fieldTypeNames[f.type] }}</span>
        <ScopeBadge :own="f.space_specific" />
        <template v-if="mine(f)">
          <UiButton variant="subtle" icon compact :aria-label="`Edit ${f.name}`" @click="edit(f)"
            ><Pencil :size="14"
          /></UiButton>
          <UiButton
            variant="subtle"
            icon
            compact
            :aria-label="`Delete ${f.name}`"
            @click="remove(f)"
            ><Trash2 :size="14"
          /></UiButton>
        </template>
      </div>
      <p v-if="!fields.length" class="empty">No custom fields yet.</p>
    </div>
    <FieldDialog v-if="draft" :draft="draft" @close="draft = null" />
  </section>
</template>
