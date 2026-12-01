<script setup lang="ts">
// A board card: type and key up top with the assignee, then the title, then
// a row of small outlined chips for the fields the board chose to show. A coding
// agent at work shows beside the assignee.
import { computed } from 'vue';
import { showsOnCard, type AgentRun } from '@/domain/agents';
import { type Card, type Field } from '@/domain/issues';
import { AgentCardBadge } from '@/presentation/agents';
import { TypeIcon } from '@/presentation/issues';
import { UiAvatar } from '@/shared/ui';
import { cardChips, defaultCardFields } from '@/domain/boards/cardChips';
import CardChips from './CardChips.vue';

const props = withDefaults(
  defineProps<{
    card: Card;
    showParent?: boolean;
    fields?: string[];
    custom?: Field[];
    agentRun?: AgentRun | null;
  }>(),
  { fields: undefined, custom: () => [], agentRun: null },
);
const agent = computed(() =>
  props.agentRun && showsOnCard(props.agentRun) ? props.agentRun : null,
);
const chips = computed(() =>
  cardChips(props.card, props.fields ?? defaultCardFields, props.custom, props.showParent),
);
</script>

<template>
  <div
    class="group cursor-pointer rounded-lg border border-border bg-card px-3 pb-3 pt-2.5 transition hover:border-border-bold hover:bg-card-hover"
  >
    <div class="mb-1.5 flex items-center gap-1.5">
      <TypeIcon :type="card.type" />
      <span
        class="key truncate text-subtlest"
        :class="card.status.category === 'done' && 'line-through'"
        >{{ card.key }}</span
      >
      <span class="ml-auto" />
      <AgentCardBadge v-if="agent" :run="agent" class="mr-1" />
      <UiAvatar :person="card.assignee" :size="20" />
    </div>
    <div
      class="line-clamp-3 break-words text-compact font-medium leading-5"
      :class="card.status.category === 'done' ? 'text-subtle' : 'text-text'"
    >
      {{ card.title }}
    </div>
    <CardChips v-if="chips.length" :card="card" :chips="chips" />
  </div>
</template>
