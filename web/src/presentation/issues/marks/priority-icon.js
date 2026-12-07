// @ts-check
// Priority as three rising bars: how many are lit shows the level. Urgent ones
// swap the bars for a solid "!" badge. Each level has its own colour.
//   <priority-icon priority="High" size="16">
import { Component, computed, define, html, svg, when } from '@ostack/core/reactive/index.js';
import { priorityStrength } from '@/domain/issues/priority.js';

const tones = ['slate', 'blue', 'yellow', 'orange'];
const bars = [
  { x: 2, y: 9, h: 5 },
  { x: 6.5, y: 5.5, h: 8.5 },
  { x: 11, y: 2, h: 12 },
];

export class PriorityIcon extends Component {
  static props = { priority: /** @type {string | null} */ (null), size: 16 };

  setup() {
    this.classList.add('contents');
    const { priority, size } = this.props;
    const strength = computed(() => priorityStrength(priority()));
    const color = () => `var(--c-${tones[strength().level]})`;

    return html`${when(
      priority,
      () => html`<svg
        width=${size}
        height=${size}
        viewBox="0 0 16 16"
        fill="none"
        class="shrink-0"
        role="img"
        aria-label=${() => `${priority()} priority`}
      >
        <title>${priority}</title>
        ${() =>
          strength().urgent
            ? svg`<rect x="1.5" y="1.5" width="13" height="13" rx="3" style=${{ fill: 'var(--c-red)' }}></rect>
                <path d="M8 4.5v4.25" stroke-width="1.8" stroke-linecap="round" style=${{ stroke: 'var(--on-accent)' }}></path>
                <circle cx="8" cy="11.25" r="1.05" style=${{ fill: 'var(--on-accent)' }}></circle>`
            : bars.map(
                (b, n) =>
                  svg`<rect x=${b.x} y=${b.y} width="3" height=${b.h} rx="1" style=${() =>
                    n < strength().level ? { fill: color() } : { fill: 'var(--subtle)', opacity: '0.25' }}></rect>`,
              )}
      </svg>`,
    )}`;
  }
}
define('priority-icon', PriorityIcon);
