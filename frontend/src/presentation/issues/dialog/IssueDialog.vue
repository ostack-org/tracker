<script setup lang="ts">
// The work item view: a large dialog with the content on the left and the
// status and details on the right. The `planning` slot adds properties that
// other contexts own, and the `agent` slot adds who else is working on the item.
import { computed, onBeforeUnmount, onMounted } from 'vue';
import { useEnterLeave, UiErrorBanner } from '@/shared/ui';
import { useCollapse } from '@/shared/composables/useCollapse';
import { useIssueLink } from '@/shared/composables/useIssueLink';
import { useChildItems } from '@/application/issues/useChildItems';
import { useItemLinks } from '@/application/issues/useItemLinks';
import { useWorkItem } from '@/application/issues/useWorkItem';
import ActivitySection from './ActivitySection.vue';
import ChildItemsSection from './ChildItemsSection.vue';
import { provideDialog, type ItemSlotProps, type PlanningSlotProps } from './context';
import DescriptionSection from './DescriptionSection.vue';
import IssueHeader from './IssueHeader.vue';
import IssueSidebar from './IssueSidebar.vue';
import IssueTitle from './IssueTitle.vue';
import IssueToolbar from './IssueToolbar.vue';
import LinksSection from './LinksSection.vue';

const props = defineProps<{ org: string; issueKey: string }>();
const emit = defineEmits<{ close: [] }>();
defineSlots<{
  planning(props: PlanningSlotProps): unknown;
  agent(props: ItemSlotProps): unknown;
}>();

const work = useWorkItem(
  () => props.org,
  () => props.issueKey,
);
const query = work.queries.issue;
const i = computed(() => work.item.value);
const children = useChildItems(work);
const links = useItemLinks(work);
const { open } = useCollapse({ description: true, children: true, links: true, details: true });
const { swapIssue } = useIssueLink();
const { shown, close } = useEnterLeave();
provideDialog({
  work,
  children,
  links,
  open,
  addChild: () => {
    open.children = true;
    children.start();
  },
  addLink: () => {
    open.links = true;
    links.adding.value = true;
  },
  goTo: swapIssue,
});
const error = work.error;

function onKey(e: KeyboardEvent) {
  if (
    e.key === 'Escape' &&
    !e.defaultPrevented &&
    !(e.target as HTMLElement).closest('input,textarea,select,[contenteditable="true"]')
  )
    close();
}
onMounted(() => document.addEventListener('keydown', onKey));
onBeforeUnmount(() => document.removeEventListener('keydown', onKey));
</script>

<template>
  <Teleport to="body">
    <Transition name="modal" :duration="{ enter: 320, leave: 180 }" @after-leave="emit('close')">
      <div
        v-if="shown"
        class="modal-blanket fixed inset-0 z-40 flex items-start justify-center overflow-y-auto p-4 pt-[4vh] max-sm:p-0"
        @mousedown.self="close"
      >
        <div
          class="modal-dialog flex h-[92vh] w-full max-w-[1200px] relative flex-col overflow-hidden rounded-xl bg-panel shadow-overlay max-sm:h-full"
          role="dialog"
          :aria-label="i ? `${i.key} ${i.title}` : issueKey"
        >
          <!-- The side column's darker strip runs the full height, behind the header too. -->
          <div
            v-if="i"
            class="pointer-events-none absolute inset-y-0 right-0 w-[380px] border-l border-border bg-overlay max-md:hidden"
          />
          <IssueHeader :issue-key="issueKey" @close="close" />

          <div v-if="query.isPending.value" class="p-6 text-subtlest">Loading…</div>
          <div v-else-if="query.isError.value" class="p-6 error-text" role="alert">
            {{ query.error.value?.message }}
          </div>
          <!-- Recreated for each item, so no draft or pending edit carries over. -->
          <div
            v-else-if="i"
            :key="i.key"
            class="relative flex min-h-0 flex-1 max-md:flex-col max-md:overflow-y-auto"
          >
            <section
              class="min-w-0 flex-1 overflow-y-auto px-6 pb-10 max-md:overflow-visible max-sm:px-4"
            >
              <UiErrorBanner v-if="error" class="mb-3" @dismiss="error = ''">{{
                error
              }}</UiErrorBanner>
              <IssueTitle />
              <IssueToolbar />
              <DescriptionSection />
              <ChildItemsSection />
              <LinksSection />
              <ActivitySection />
            </section>
            <IssueSidebar>
              <template #planning="slot"><slot name="planning" v-bind="slot" /></template>
              <template #agent="slot"><slot name="agent" v-bind="slot" /></template>
            </IssueSidebar>
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>
