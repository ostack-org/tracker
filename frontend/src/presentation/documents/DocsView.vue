<script setup lang="ts">
// The Documents tab: groups of documents on the left, the open one on the right.
import { computed, watch } from 'vue';
import { useRouter } from 'vue-router';
import { useDocumentTree } from '@/application/documents/useDocumentTree';
import { useDocumentsTab } from '@/application/documents/useDocumentsTab';
import { provideDocs } from './context';
import DocEditor from './DocEditor.vue';
import DocSidebar from './DocSidebar.vue';
import EmptyDocuments from './EmptyDocuments.vue';
import { useDocDrag } from './useDocDrag';

const props = defineProps<{ org: string; space: string; doc?: string }>();
const router = useRouter();
const model = useDocumentTree(
  () => props.org,
  () => props.space,
);
const { canEdit, groups, empty, fresh, tree } = model;
const path = computed(() => `/${props.org}/spaces/${props.space}/docs`);

// Open the first document when none is chosen.
watch(
  [() => props.doc, () => tree.data.value],
  ([d, t]) => {
    if (!d && t?.documents.length) router.replace(`${path.value}/${t.documents[0]!.id}`);
  },
  { immediate: true },
);

async function newDoc(group: string | null = null) {
  const d = await model.createDocument(group);
  router.push(`${path.value}/${d.id}`);
}
const setTab = useDocumentsTab(
  () => props.org,
  () => props.space,
);
async function hideTab() {
  await setTab(false);
  router.push(`/${props.org}/spaces/${props.space}`);
}
function deleted() {
  fresh.value = '';
  router.replace(path.value);
}

provideDocs({
  model,
  drag: useDocDrag(() => canEdit.value, model.move),
  current: () => props.doc,
  path: () => path.value,
  newDoc,
});
</script>

<template>
  <div class="flex h-full min-h-0 max-md:flex-col">
    <DocSidebar @hide="hideTab" />
    <main class="min-h-0 min-w-0 flex-1 overflow-y-auto">
      <DocEditor
        v-if="doc"
        :key="doc"
        :org="org"
        :space="space"
        :id="doc"
        :can-edit="canEdit"
        :groups="groups"
        :fresh="fresh === doc"
        @deleted="deleted"
      />
      <EmptyDocuments
        v-else-if="empty"
        :can-edit="canEdit"
        @new-doc="newDoc()"
        @new-group="model.createGroup()"
      />
    </main>
  </div>
</template>
