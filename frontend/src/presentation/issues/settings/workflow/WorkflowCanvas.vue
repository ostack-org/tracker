<script setup lang="ts">
// The workflow drawn on a canvas: drag statuses to arrange them, drag from a
// status's edge to another status to add a transition, click to select.
import '@vue-flow/core/dist/style.css';
import '@vue-flow/minimap/dist/style.css';
import { Background } from '@vue-flow/background';
import {
  ConnectionMode,
  VueFlow,
  useVueFlow,
  type Connection,
  type Edge,
  type Node,
  type NodeDragEvent,
} from '@vue-flow/core';
import { MiniMap } from '@vue-flow/minimap';
import { LayoutGrid, Maximize, Minus, Plus } from 'lucide-vue-next';
import { computed, markRaw, nextTick, watch } from 'vue';
import { UiButton, type Tone } from '@/shared/ui';
import { diagramLines, openInto } from '@/domain/issues/workflowDiagram';
import type { WorkflowEditor } from '@/application/issues/useWorkflowEditor';
import type { StatusNodeData, TransitionEdgeData } from './diagram';
import StatusNode from './StatusNode.vue';
import TransitionEdge from './TransitionEdge.vue';

const props = defineProps<{
  editor: WorkflowEditor;
  nameOf: (id: string) => string;
  toneOf: (id: string) => Tone;
  readonly: boolean;
}>();

const nodeTypes = { status: markRaw(StatusNode) };
const edgeTypes = { transition: markRaw(TransitionEdge) };
const { onConnect, fitView, zoomIn, zoomOut } = useVueFlow('workflow-editor');

const rulesOf = (t: { conditions: unknown[]; validators: unknown[]; actions: unknown[] }) =>
  t.conditions.length + t.validators.length + t.actions.length;
const isSelected = (index: number) => {
  const s = props.editor.selection.value;
  return s?.kind === 'transition' && s.index === index;
};

const nodes = computed<Node<StatusNodeData>[]>(() => {
  const { draft, selection } = props.editor;
  return draft.statuses.map((id) => ({
    id,
    type: 'status',
    position: draft.layout[id] ?? { x: 0, y: 0 },
    draggable: !props.readonly,
    connectable: !props.readonly,
    data: {
      name: props.nameOf(id),
      tone: props.toneOf(id),
      selected: selection.value?.kind === 'status' && selection.value.id === id,
      initial: draft.initial_status === id,
      openFromAny: openInto(draft, id).map((index) => ({
        index,
        name: draft.transitions[index]!.name,
        selected: isSelected(index),
      })),
      selectTransition: props.editor.selectTransition,
    },
  }));
});

const edges = computed<Edge<TransitionEdgeData>[]>(() => {
  const { draft } = props.editor;
  return diagramLines(draft).map((l) => {
    const t = draft.transitions[l.transition]!;
    return {
      id: `${l.transition}:${l.from}`,
      source: l.from,
      target: l.to,
      type: 'transition',
      data: {
        index: l.transition,
        name: t.name,
        rules: rulesOf(t),
        lane: l.lane,
        reversed: l.from > l.to,
        selected: isSelected(l.transition),
        select: () => props.editor.selectTransition(l.transition),
      },
    };
  });
});

onConnect((c: Connection) => {
  if (c.source !== c.target) props.editor.connect(c.source, c.target);
});
const isValidConnection = (c: Connection) => c.source !== c.target;

function dragged(e: NodeDragEvent) {
  for (const n of e.nodes) props.editor.moveStatus(n.id, n.position);
}
async function arrange() {
  props.editor.arrange();
  await nextTick();
  fitView({ padding: 0.2, duration: 200 });
}
// A workflow opens framed whole.
const fit = () => fitView({ padding: 0.2, maxZoom: 1.1 });
watch(
  () => props.editor.draft.statuses.length,
  () => nextTick(fit),
);
</script>

<template>
  <div class="workflow-canvas relative h-full w-full">
    <VueFlow
      id="workflow-editor"
      :nodes="nodes"
      :edges="edges"
      :node-types="nodeTypes"
      :edge-types="edgeTypes"
      :connection-mode="ConnectionMode.Loose"
      :connection-radius="36"
      :is-valid-connection="isValidConnection"
      :nodes-connectable="!readonly"
      :nodes-draggable="!readonly"
      :elements-selectable="false"
      :delete-key-code="null"
      :min-zoom="0.25"
      :max-zoom="2"
      @node-drag-stop="dragged"
      @node-click="({ node }) => editor.select({ kind: 'status', id: node.id })"
      @edge-click="({ edge }) => edge.data && editor.selectTransition(edge.data.index)"
      @pane-click="editor.select(null)"
      @nodes-initialized="fit"
    >
      <Background :gap="20" :size="1.2" />
      <MiniMap pannable zoomable class="workflow-minimap" :node-border-radius="4" />
    </VueFlow>

    <!-- The dock: what can be added, then how the view moves. -->
    <div
      class="dock absolute bottom-5 left-1/2 flex -translate-x-1/2 items-center gap-1 rounded-2xl p-1.5"
      role="toolbar"
      aria-label="Workflow canvas"
    >
      <template v-if="!readonly">
        <slot name="dock" />
        <span class="dock-divider" />
      </template>
      <UiButton variant="subtle" icon size="sm" aria-label="Zoom out" @click="zoomOut()"
        ><Minus :size="15"
      /></UiButton>
      <UiButton variant="subtle" icon size="sm" aria-label="Zoom in" @click="zoomIn()"
        ><Plus :size="15"
      /></UiButton>
      <UiButton
        variant="subtle"
        icon
        size="sm"
        aria-label="Fit to screen"
        title="Fit to screen"
        @click="fitView({ padding: 0.2, duration: 200 })"
        ><Maximize :size="15"
      /></UiButton>
      <UiButton
        v-if="!readonly"
        variant="subtle"
        icon
        size="sm"
        aria-label="Tidy up"
        title="Tidy up: lay the statuses out afresh"
        @click="arrange"
        ><LayoutGrid :size="15"
      /></UiButton>
    </div>
  </div>
</template>

<style>
/* Vue Flow's defaults, in the theme's tokens. */
.workflow-canvas .vue-flow {
  background: var(--sunken);
}
.workflow-canvas .vue-flow__background pattern circle {
  fill: var(--border-bold);
}
.workflow-canvas .vue-flow__node-status {
  cursor: grab;
}
.workflow-canvas .vue-flow__node-status.dragging {
  cursor: grabbing;
}
.workflow-canvas .status-handle {
  width: 10px;
  height: 10px;
  border: 2px solid var(--surface);
  background: var(--brand);
  opacity: 0;
  transition: opacity 120ms ease;
}
.workflow-canvas .status-node:hover .status-handle,
.workflow-canvas .vue-flow__handle.connectingto,
.workflow-canvas .vue-flow__handle.connectionindicator:hover {
  opacity: 1;
}
.workflow-canvas .vue-flow__connection-path {
  stroke: var(--brand);
  stroke-width: 1.5;
  stroke-dasharray: 5 4;
}
.workflow-canvas .transition-edge {
  stroke: var(--border-bold);
  stroke-width: 1.5;
}
.workflow-canvas .transition-edge.is-selected,
.workflow-canvas .vue-flow__edge:hover .transition-edge {
  stroke: var(--brand);
}
.workflow-canvas .status-card {
  background: var(--raised);
  box-shadow: var(--shadow-raised);
  outline: 2px solid transparent;
  outline-offset: 1px;
  transition: outline-color 120ms ease;
}
.workflow-canvas .status-node:hover .status-card {
  background: var(--raised-hover);
}
.workflow-canvas .status-card.is-selected {
  outline-color: var(--focus);
}
.workflow-canvas .anywhere-chip {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  white-space: nowrap;
  border: 1px dashed var(--border-bold);
  border-radius: 999px;
  background: var(--surface);
  color: var(--subtle);
  padding: 1px 8px;
  font-size: 11px;
  line-height: 18px;
  cursor: pointer;
}
.workflow-canvas .anywhere-chip:hover {
  color: var(--text);
  border-color: var(--subtle);
}
.workflow-canvas .anywhere-chip.is-selected {
  color: var(--text);
  border-style: solid;
  border-color: var(--focus);
}
.workflow-canvas .anywhere-stem {
  height: 10px;
  border-left: 1px dashed var(--border-bold);
}
.workflow-canvas .dock {
  background: var(--raised);
  box-shadow: var(--shadow-overlay);
}
.workflow-canvas .dock-divider {
  align-self: stretch;
  margin: 4px 4px;
  border-left: 1px solid var(--border);
}
.workflow-canvas .dock-button {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  border-radius: 10px;
  padding: 6px 10px;
  font-size: 13px;
  color: var(--text);
  white-space: nowrap;
}
.workflow-canvas .dock-button:hover {
  background: var(--hover);
}
.workflow-canvas .transition-arrow {
  fill: var(--border-bold);
}
.workflow-canvas .transition-arrow.is-selected {
  fill: var(--brand);
}
.workflow-canvas .transition-label {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  pointer-events: all;
  white-space: nowrap;
  border: 1px solid var(--border);
  border-radius: 6px;
  background: var(--surface);
  color: var(--subtle);
  padding: 1px 7px;
  font-size: 12px;
  line-height: 18px;
  cursor: pointer;
}
.workflow-canvas .transition-label:hover {
  color: var(--text);
  border-color: var(--border-bold);
}
.workflow-canvas .transition-label.is-selected {
  color: var(--text);
  border-color: var(--focus);
  box-shadow: 0 0 0 1px var(--focus);
}
.workflow-canvas .rule-count {
  border-radius: 999px;
  background: var(--neutral-hover);
  color: var(--subtle);
  padding: 0 5px;
  font-size: 10px;
  font-weight: 600;
  line-height: 15px;
}
.workflow-canvas .workflow-minimap {
  background: var(--raised);
  border-radius: 8px;
  box-shadow: var(--shadow-raised);
  overflow: hidden;
}
.workflow-canvas .vue-flow__minimap-node {
  fill: var(--neutral-hover);
  stroke: none;
}
.workflow-canvas .vue-flow__minimap-mask {
  fill: var(--group);
}
</style>
