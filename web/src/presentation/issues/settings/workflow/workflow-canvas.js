// @ts-check
// The workflow drawn on a canvas: drag statuses to arrange them, drag from a
// status's edge to another status to add a transition, click to select, drag
// the background to pan and scroll to zoom. Buttons dock below; the editor
// adds its own through children with slot="dock".
//
//   <workflow-canvas .editor=${editor} .nameOf=${…} .toneOf=${…} .readonly=${false}>
//     <button slot="dock">…</button>
//   </workflow-canvas>
import { Component, batch, computed, define, effect, each, html, onCleanup, signal, svg, when } from '@ostack/core/reactive/index.js';
import { btn, boldTone } from '@ostack/ui/index.js';
import { diagramLines, openInto, statusBox } from '@/domain/issues/workflowDiagram.js';
import { arrowTransform, boundsOf, frame, lineGeometry } from './geometry.js';

const MIN_ZOOM = 0.25;
const MAX_ZOOM = 2;
/** Pointer travel under which a press is a click, not a drag. */
const SLOP = 4;
const { width: W, height: H } = statusBox;

/** @param {string} s @param {number} n */
const clip = (s, n) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);
/** A label's width: the text plus room for padding and the rule count. @param {string} s @param {boolean} counted */
const labelWidth = (s, counted) => Math.round(s.length * 6.6 + 16 + (counted ? 22 : 0));

const zap = 'M4 14a1 1 0 0 1-.78-1.63l9.9-10.2a.5.5 0 0 1 .86.46l-1.92 6.02A1 1 0 0 0 13 10h7a1 1 0 0 1 .78 1.63l-9.9 10.2a.5.5 0 0 1-.86-.46l1.92-6.02A1 1 0 0 0 11 14z';
const bolt = svg`<path d=${zap} transform="translate(0 -6) scale(0.5)" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round"></path>`;

class WorkflowCanvas extends Component {
  static props = {
    editor: /** @type {import('@/application/issues/useWorkflowEditor.js').WorkflowEditor | null} */ (null),
    nameOf: /** @type {(id: string) => string} */ (() => ''),
    toneOf: /** @type {(id: string) => import('@ostack/ui/index.js').Tone} */ (() => 'todo'),
    readonly: false,
  };

  setup() {
    this.classList.add('block', 'h-full', 'w-full');
    const editor = /** @type {NonNullable<ReturnType<typeof this.props.editor.peek>>} */ (this.props.editor.peek());
    const { nameOf, toneOf } = { nameOf: this.props.nameOf.peek(), toneOf: this.props.toneOf.peek() };
    const readonly = this.props.readonly.peek();
    const { draft, selection } = editor;

    const view = signal({ x: 0, y: 0, k: 1 });
    const size = signal({ w: 0, h: 0 });
    /** A status being dragged, before the move is kept. */
    const drag = signal(/** @type {{ id: string, x: number, y: number } | null} */ (null));
    /** A line being drawn from a status's edge to the pointer. */
    const connecting = signal(/** @type {{ from: string, x: number, y: number } | null} */ (null));
    const panning = signal(false);
    /** @type {SVGSVGElement} */
    let canvas;
    let fitted = false;

    /** @param {string} id */
    const posOf = (id) => {
      const d = drag();
      return d?.id === id ? d : (draft().layout[id] ?? { x: 0, y: 0 });
    };
    const positions = () => draft().statuses.map(posOf);

    /** @param {{ clientX: number, clientY: number }} e */
    function toWorld(e) {
      const r = canvas.getBoundingClientRect();
      const v = view.peek();
      return { x: (e.clientX - r.left - v.x) / v.k, y: (e.clientY - r.top - v.y) / v.k };
    }
    /** The status whose box holds the point, with a little leeway. @param {{ x: number, y: number }} p */
    function statusAt(p) {
      const slack = 12;
      return draft.peek().statuses.find((id) => {
        const s = drag.peek()?.id === id ? /** @type {{ x: number, y: number }} */ (drag.peek()) : (draft.peek().layout[id] ?? { x: 0, y: 0 });
        return p.x >= s.x - slack && p.x <= s.x + W + slack && p.y >= s.y - slack && p.y <= s.y + H + slack;
      });
    }

    function fit() {
      const s = size.peek();
      if (!s.w || !s.h) return;
      const pts = draft.peek().statuses.map((id) => draft.peek().layout[id] ?? { x: 0, y: 0 });
      view.set(frame(boundsOf(pts), s));
      fitted = true;
    }
    /** @param {number} factor @param {{ x: number, y: number }} [about] a point in the viewport */
    function zoom(factor, about) {
      const v = view.peek();
      const k = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, v.k * factor));
      const p = about ?? { x: size.peek().w / 2, y: size.peek().h / 2 };
      view.set({ k, x: p.x - ((p.x - v.x) / v.k) * k, y: p.y - ((p.y - v.y) / v.k) * k });
    }

    /** @type {{ kind: 'pan', sx: number, sy: number, vx: number, vy: number, moved: boolean }
     *   | { kind: 'node', id: string, dx: number, dy: number, sx: number, sy: number, moved: boolean }
     *   | { kind: 'connect', from: string } | null} */
    let gesture = null;

    /** @param {PointerEvent} e */
    function down(e) {
      if (e.button !== 0 || !(e.target instanceof Element)) return;
      // Chips and labels are buttons of their own.
      if (e.target.closest('[data-button]')) return;
      const w = toWorld(e);
      const handle = e.target.closest('[data-handle]');
      const node = e.target.closest('[data-node]');
      if (handle instanceof SVGElement && !readonly) {
        const from = /** @type {string} */ (handle.dataset.handle);
        gesture = { kind: 'connect', from };
        connecting.set({ from, ...w });
      } else if (node instanceof SVGElement) {
        const id = /** @type {string} */ (node.dataset.node);
        const p = posOf(id);
        gesture = { kind: 'node', id, dx: w.x - p.x, dy: w.y - p.y, sx: e.clientX, sy: e.clientY, moved: false };
      } else {
        const v = view.peek();
        gesture = { kind: 'pan', sx: e.clientX, sy: e.clientY, vx: v.x, vy: v.y, moved: false };
      }
      canvas.setPointerCapture(e.pointerId);
    }
    /** @param {PointerEvent} e */
    function move(e) {
      const g = gesture;
      if (!g) return;
      if (g.kind === 'connect') {
        connecting.set({ from: g.from, ...toWorld(e) });
        return;
      }
      if (!g.moved && Math.hypot(e.clientX - g.sx, e.clientY - g.sy) < SLOP) return;
      g.moved = true;
      if (g.kind === 'pan') {
        panning.set(true);
        view.set({ ...view.peek(), x: g.vx + e.clientX - g.sx, y: g.vy + e.clientY - g.sy });
      } else if (!readonly) {
        const w = toWorld(e);
        drag.set({ id: g.id, x: Math.round(w.x - g.dx), y: Math.round(w.y - g.dy) });
      }
    }
    /** @param {PointerEvent} e */
    function up(e) {
      const g = gesture;
      gesture = null;
      if (!g) return;
      if (canvas.hasPointerCapture(e.pointerId)) canvas.releasePointerCapture(e.pointerId);
      panning.set(false);
      if (g.kind === 'connect') {
        const to = statusAt(toWorld(e));
        connecting.set(null);
        if (to && to !== g.from) editor.connect(g.from, to);
      } else if (g.kind === 'node') {
        const d = drag.peek();
        batch(() => {
          drag.set(null);
          if (g.moved && d) editor.moveStatus(d.id, { x: d.x, y: d.y });
          else editor.select({ kind: 'status', id: g.id });
        });
      } else if (!g.moved) editor.select(null);
    }
    /** @param {WheelEvent} e */
    function wheel(e) {
      e.preventDefault();
      const r = canvas.getBoundingClientRect();
      zoom(Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015)), { x: e.clientX - r.left, y: e.clientY - r.top });
    }
    /** @param {KeyboardEvent} e @param {() => void} act */
    const onKey = (e, act) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        act();
      }
    };

    const watching = (/** @type {SVGSVGElement} */ el) => {
      canvas = el;
      const ro = new ResizeObserver(() => {
        const r = el.getBoundingClientRect();
        size.set({ w: r.width, h: r.height });
        if (!fitted) fit();
      });
      ro.observe(el);
      onCleanup(() => ro.disconnect());
    };
    // A workflow opens framed whole, and again when a status joins or leaves.
    let count = -1;
    effect(() => {
      const n = draft().statuses.length;
      if (n !== count) {
        count = n;
        requestAnimationFrame(fit);
      }
    });

    const isSelected = (/** @type {number} */ index) => {
      const s = selection();
      return s?.kind === 'transition' && s.index === index;
    };

    /** The moves open from every status into one, as chips above it. @param {string} id */
    const chips = (id) => () => {
      const d = draft();
      const list = openInto(d, id).map((index) => {
        const name = d.transitions[index].name || 'Unnamed';
        return { index, name, w: labelWidth(clip(name, 22), false) + 14 };
      });
      const total = list.reduce((n, c) => n + c.w, 0) + (list.length - 1) * 8;
      let at = W / 2 - total / 2;
      return list.map((c) => {
        const x = at;
        at += c.w + 8;
        return svg`<g transform=${`translate(${x} -34)`}>
          <line class="wf-stem" x1=${c.w / 2} y1="20" x2=${c.w / 2} y2="34"></line>
          <g
            class=${() => `wf-chip ${isSelected(c.index) ? 'is-selected' : ''}`}
            data-button
            role="button"
            tabindex="0"
            aria-label=${`Transition ${c.name}, from any status`}
            @click=${() => editor.selectTransition(c.index)}
            @keydown=${(/** @type {KeyboardEvent} */ e) => onKey(e, () => editor.selectTransition(c.index))}
          >
            <title>${c.name}: open from every status</title>
            <rect width=${c.w} height="20" rx="10"></rect>
            <g transform="translate(8 10)">${bolt}</g>
            <text x="22" y="14">${clip(c.name, 22)}</text>
          </g>
        </g>`;
      });
    };

    /** @param {string} id */
    const node = (id) => {
      const selected = () => {
        const s = selection();
        return s?.kind === 'status' && s.id === id;
      };
      const initial = () => draft().initial_status === id;
      const handles = [
        [W / 2, 0],
        [W, H / 2],
        [W / 2, H],
        [0, H / 2],
      ];
      return svg`<g
        class=${() => `wf-node ${selected() ? 'is-selected' : ''}`}
        data-node=${id}
        transform=${() => `translate(${posOf(id).x} ${posOf(id).y})`}
        role="button"
        tabindex="0"
        aria-label=${() => nameOf(id)}
        @keydown=${(/** @type {KeyboardEvent} */ e) => onKey(e, () => editor.select({ kind: 'status', id }))}
      >
        ${chips(id)}
        <rect class="wf-card" width=${W} height=${H} rx="8"></rect>
        <circle cx="16" cy=${H / 2} r="5" style=${() => ({ fill: boldTone(toneOf(id)).background })}></circle>
        <text class="wf-name" x="28" y=${H / 2 + 5}>${() => clip(nameOf(id), initial() ? 14 : 20)}</text>
        ${when(
          initial,
          () => svg`<g class="wf-start" transform=${`translate(${W - 52} ${H / 2 - 9})`}>
            <rect width="44" height="18" rx="9"></rect>
            <path d="M0 -4L7 0L0 4Z" transform="translate(8 9)"></path>
            <text x="17" y="13">Start</text>
            <title>New work items start here</title>
          </g>`,
        )}
        ${readonly
          ? null
          : handles.map(
              ([x, y]) => svg`<circle class="wf-handle" data-handle=${id} cx=${x} cy=${y} r="5"></circle>`,
            )}
      </g>`;
    };

    /** @param {import('@/domain/issues/workflowDiagram.js').DiagramLine} l */
    const line = (l) => {
      const geo = computed(() => lineGeometry(posOf(l.from), posOf(l.to), l.lane, l.from > l.to));
      const t = () => draft().transitions[l.transition];
      const name = () => t()?.name || 'Unnamed';
      const rules = () => (t() ? t().conditions.length + t().validators.length + t().actions.length : 0);
      const w = () => labelWidth(name(), rules() > 0);
      const select = () => editor.selectTransition(l.transition);
      return svg`<g class=${() => `wf-line ${isSelected(l.transition) ? 'is-selected' : ''}`}>
        <path class="wf-edge" d=${() => geo().path}></path>
        <path class="wf-hit" d=${() => geo().path} data-button @click=${select}></path>
        <path class="wf-arrow" d="M -7 -4.5 L 0 0 L -7 4.5 Z" transform=${() => arrowTransform(geo().end)}></path>
        <g
          class="wf-label"
          data-button
          role="button"
          tabindex="0"
          aria-label=${() => `Transition ${name()}`}
          transform=${() => `translate(${geo().label.x} ${geo().label.y})`}
          @click=${select}
          @keydown=${(/** @type {KeyboardEvent} */ e) => onKey(e, select)}
        >
          <rect x=${() => -w() / 2} y="-10" width=${w} height="20" rx="6"></rect>
          <text x=${() => -w() / 2 + 8} y="4">${name}</text>
          ${when(
            () => rules() > 0,
            () => svg`<g transform=${() => `translate(${w() / 2 - 17} 0)`}>
              <rect class="wf-count" x="-3" y="-8" width="16" height="16" rx="8"></rect>
              <text class="wf-count-text" x="5" y="3.5" text-anchor="middle">${rules}</text>
              <title>${() => `${rules()} rules`}</title>
            </g>`,
          )}
        </g>
      </g>`;
    };

    const lines = computed(() => diagramLines(draft()));
    const ids = computed(() => draft().statuses);

    // The minimap shows every status and the part in view.
    const MM = { w: 168, h: 104 };
    const mini = computed(() => {
      const world = boundsOf(positions());
      const v = view();
      const s = size();
      const seen = { x: -v.x / v.k, y: -v.y / v.k, w: s.w / v.k, h: s.h / v.k };
      const x0 = Math.min(world.x, seen.x);
      const y0 = Math.min(world.y, seen.y);
      const x1 = Math.max(world.x + world.w, seen.x + seen.w);
      const y1 = Math.max(world.y + world.h, seen.y + seen.h);
      const pad = 20;
      const box = { x: x0 - pad, y: y0 - pad, w: x1 - x0 + pad * 2, h: y1 - y0 + pad * 2 };
      return { box, seen, scale: Math.min(MM.w / box.w, MM.h / box.h) };
    });
    /** @param {PointerEvent} e */
    function miniPoint(e) {
      const el = /** @type {SVGSVGElement} */ (e.currentTarget);
      const r = el.getBoundingClientRect();
      const m = mini.peek();
      const x = m.box.x + (e.clientX - r.left) / m.scale;
      const y = m.box.y + (e.clientY - r.top) / m.scale;
      const v = view.peek();
      const s = size.peek();
      view.set({ ...v, x: s.w / 2 - x * v.k, y: s.h / 2 - y * v.k });
    }

    const tool = btn({ variant: 'subtle', icon: true, size: 'sm' });
    return html`<div class="wf-canvas">
      <svg
        class=${() => `wf-svg ${panning() ? 'is-panning' : ''}`}
        role="application"
        aria-label="Workflow diagram"
        ref=${watching}
        @pointerdown=${down}
        @pointermove=${move}
        @pointerup=${up}
        @pointercancel=${up}
        @wheel=${wheel}
      >
        <defs>
          <pattern
            id="wf-dots"
            width="20"
            height="20"
            patternUnits="userSpaceOnUse"
            patternTransform=${() => `translate(${view().x} ${view().y}) scale(${view().k})`}
          >
            <circle class="wf-dot" cx="1" cy="1" r="1.2"></circle>
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill="url(#wf-dots)"></rect>
        <g transform=${() => `translate(${view().x} ${view().y}) scale(${view().k})`}>
          ${each(lines, (l) => `${l.transition}:${l.from}`, line)}
          ${each(ids, (id) => id, node)}
          ${() => {
            const c = connecting();
            if (!c) return null;
            const s = posOf(c.from);
            return svg`<path class="wf-connect" d=${`M${s.x + W / 2},${s.y + H / 2} L${c.x},${c.y}`}></path>`;
          }}
        </g>
      </svg>

      <svg
        class="wf-minimap"
        width=${MM.w}
        height=${MM.h}
        aria-hidden="true"
        @pointerdown=${(/** @type {PointerEvent} */ e) => {
          miniPoint(e);
          /** @type {SVGSVGElement} */ (e.currentTarget).setPointerCapture(e.pointerId);
        }}
        @pointermove=${(/** @type {PointerEvent} */ e) => e.buttons === 1 && miniPoint(e)}
      >
        <g transform=${() => `scale(${mini().scale}) translate(${-mini().box.x} ${-mini().box.y})`}>
          ${each(
            ids,
            (id) => id,
            (id) => svg`<rect class="wf-mini-node" width=${W} height=${H} rx="4" transform=${() => `translate(${posOf(id).x} ${posOf(id).y})`}></rect>`,
          )}
          <rect
            class="wf-mini-view"
            x=${() => mini().seen.x}
            y=${() => mini().seen.y}
            width=${() => mini().seen.w}
            height=${() => mini().seen.h}
          ></rect>
        </g>
      </svg>

      <div class="wf-dock" role="toolbar" aria-label="Workflow canvas">
        ${when(
          !readonly,
          () => html`${this.slot('dock')}<span class="wf-dock-divider"></span>`,
        )}
        <button type="button" class=${tool} aria-label="Zoom out" @click=${() => zoom(1 / 1.25)}>
          <ui-icon name="minus" size="15"></ui-icon>
        </button>
        <button type="button" class=${tool} aria-label="Zoom in" @click=${() => zoom(1.25)}>
          <ui-icon name="plus" size="15"></ui-icon>
        </button>
        <button type="button" class=${tool} aria-label="Fit to screen" title="Fit to screen" @click=${fit}>
          <ui-icon name="maximize" size="15"></ui-icon>
        </button>
        ${when(
          !readonly,
          () => html`<button
            type="button"
            class=${tool}
            aria-label="Tidy up"
            title="Tidy up: lay the statuses out afresh"
            @click=${() => (editor.arrange(), requestAnimationFrame(fit))}
          >
            <ui-icon name="layout-grid" size="15"></ui-icon>
          </button>`,
        )}
      </div>
    </div>`;
  }
}
define('workflow-canvas', WorkflowCanvas);
