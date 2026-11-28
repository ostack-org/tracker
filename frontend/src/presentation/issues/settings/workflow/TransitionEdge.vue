<script setup lang="ts">
// A transition's curve from one status to another. It leaves and enters on
// whichever side faces the other status, so statuses can sit anywhere.
import {
  BaseEdge,
  EdgeLabelRenderer,
  getBezierPath,
  Position,
  type EdgeProps,
  type GraphNode,
} from '@vue-flow/core';
import { computed } from 'vue';
import type { TransitionEdgeData } from './diagram';

const props = defineProps<EdgeProps<TransitionEdgeData>>();

/** Room between lines joining the same statuses. */
const laneGap = 28;

const box = (n: GraphNode) => ({
  x: n.computedPosition.x,
  y: n.computedPosition.y,
  w: n.dimensions.width,
  h: n.dimensions.height,
});
const centre = (b: ReturnType<typeof box>) => ({ x: b.x + b.w / 2, y: b.y + b.h / 2 });

/** The middle of the side of `b` facing `other`, moved along it for the lane. */
function anchor(b: ReturnType<typeof box>, other: ReturnType<typeof box>, shift: number) {
  const c = centre(b);
  const o = centre(other);
  const dx = o.x - c.x;
  const dy = o.y - c.y;
  if (Math.abs(dx) * b.h > Math.abs(dy) * b.w) {
    const right = dx > 0;
    return {
      x: right ? b.x + b.w : b.x,
      y: c.y + shift,
      side: right ? Position.Right : Position.Left,
    };
  }
  const below = dy > 0;
  return {
    x: c.x + shift,
    y: below ? b.y + b.h : b.y,
    side: below ? Position.Bottom : Position.Top,
  };
}

const geometry = computed(() => {
  const s = box(props.sourceNode);
  const t = box(props.targetNode);
  // Lanes are measured along the pair in id order, so lines in opposite
  // directions land on opposite sides.
  const shift = props.data.lane * laneGap * (props.data.reversed ? -1 : 1);
  const from = anchor(s, t, shift);
  const to = anchor(t, s, shift);
  const [path, labelX, labelY] = getBezierPath({
    sourceX: from.x,
    sourceY: from.y,
    sourcePosition: from.side,
    targetX: to.x,
    targetY: to.y,
    targetPosition: to.side,
    curvature: 0.3,
  });
  // Labels of side-by-side lines would cover each other in the middle.
  const along = props.data.lane * 34;
  const vertical = to.side === Position.Top || to.side === Position.Bottom;
  return {
    path,
    label: { x: labelX + (vertical ? 0 : along), y: labelY + (vertical ? along : 0) },
    end: to,
  };
});

/** An arrowhead pointing into the target's side. */
const arrow = computed(() => {
  const { x, y, side } = geometry.value.end;
  const rotate = { top: 90, right: 180, bottom: 270, left: 0 }[side];
  return `translate(${x} ${y}) rotate(${rotate}) translate(-1 0)`;
});
</script>

<template>
  <BaseEdge
    :id="id"
    :path="geometry.path"
    class="transition-edge"
    :class="data.selected && 'is-selected'"
    :interaction-width="16"
  />
  <path
    d="M -7 -4.5 L 0 0 L -7 4.5 Z"
    :transform="arrow"
    class="transition-arrow"
    :class="data.selected && 'is-selected'"
  />
  <EdgeLabelRenderer>
    <button
      type="button"
      class="transition-label nodrag nopan absolute"
      :class="data.selected && 'is-selected'"
      :style="{
        transform: `translate(-50%, -50%) translate(${geometry.label.x}px, ${geometry.label.y}px)`,
      }"
      :aria-label="`Transition ${data.name}`"
      @click.stop="data.select()"
    >
      {{ data.name || 'Unnamed' }}
      <span v-if="data.rules" class="rule-count" :title="`${data.rules} rules`">{{
        data.rules
      }}</span>
    </button>
  </EdgeLabelRenderer>
</template>
