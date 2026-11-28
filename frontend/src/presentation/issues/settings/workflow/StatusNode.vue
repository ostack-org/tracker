<script setup lang="ts">
// A status on the workflow diagram: a card with its category's colour, a
// start badge when work items begin here, and a chip above it for each move
// open from every status.
import { Handle, Position, type NodeProps } from '@vue-flow/core';
import { Play, Zap } from 'lucide-vue-next';
import { computed } from 'vue';
import { boldTone } from '@/shared/ui';
import type { StatusNodeData } from './diagram';

const props = defineProps<NodeProps<StatusNodeData>>();
const dot = computed(() => ({ background: boldTone(props.data.tone).background }));
const sides = [Position.Top, Position.Right, Position.Bottom, Position.Left];
</script>

<template>
  <div class="status-node relative">
    <div
      v-if="data.openFromAny.length"
      class="absolute bottom-full left-1/2 mb-1.5 flex -translate-x-1/2 gap-2"
    >
      <div v-for="t in data.openFromAny" :key="t.index" class="flex flex-col items-center">
        <button
          type="button"
          class="anywhere-chip nodrag nopan"
          :class="t.selected && 'is-selected'"
          :title="`${t.name}: open from every status`"
          :aria-label="`Transition ${t.name}, from any status`"
          @click.stop="data.selectTransition(t.index)"
        >
          <Zap :size="11" class="shrink-0" />{{ t.name }}
        </button>
        <span class="anywhere-stem" />
      </div>
    </div>

    <div
      class="status-card flex h-10 w-[168px] items-center gap-2 rounded-lg px-3"
      :class="data.selected && 'is-selected'"
    >
      <span class="size-2.5 shrink-0 rounded-full" :style="dot" />
      <span class="min-w-0 flex-1 truncate text-sm font-medium text-text">{{ data.name }}</span>
      <span
        v-if="data.initial"
        class="flex shrink-0 items-center gap-0.5 rounded-full bg-brand px-1.5 py-px text-[10px] font-semibold text-on-brand"
        title="New work items start here"
        ><Play :size="9" class="fill-current" />Start</span
      >
    </div>

    <Handle
      v-for="side in sides"
      :id="side"
      :key="side"
      type="source"
      :position="side"
      class="status-handle"
    />
  </div>
</template>
