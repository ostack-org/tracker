// @ts-check
// A quiet backdrop for welcome screens: northern lights over a sky of faint
// stars. Its children sit above it.
//
// Kept cheap on purpose. Each curtain is an SVG drawn and blurred once; only
// transform and opacity animate, which the browser composites on the GPU
// without repainting. Nothing animates a filter, a gradient or layout. It holds
// still for people who prefer reduced motion. The styles are in kit.css.
import { Component, define, html, svg } from '@ostack/core/reactive/index.js';

/** Each curtain: its colours, and the wave of its lower edge up to the top it fades to. */
const curtains = [
  {
    name: 'a',
    from: 'teal',
    to: 'green',
    d: 'M-20 62 C5 48 30 78 55 58 S95 40 120 52 L120 4 C95 -6 70 18 45 4 S5 0 -20 14 Z',
  },
  {
    name: 'b',
    from: 'cyan',
    to: 'blue',
    d: 'M-20 88 C10 74 35 98 60 82 S100 70 120 80 L120 30 C100 22 70 44 45 30 S5 26 -20 40 Z',
  },
  {
    name: 'c',
    from: 'purple',
    to: 'pink',
    d: 'M-20 46 C15 36 40 60 65 44 S100 30 120 38 L120 -10 C95 -16 70 4 40 -8 S0 -12 -20 0 Z',
  },
];

// SVG ids are global to the page, and several backdrops may be on one.
let next = 0;

/**
 * @param {number} min
 * @param {number} max
 */
const rand = (min, max) => min + Math.random() * (max - min);

/** @param {typeof curtains[number]} c @param {string} uid */
const curtain = (c, uid) => {
  const id = (/** @type {string} */ name) => `${uid}-${name}-${c.name}`;
  return html`<div class=${`curtain curtain-${c.name}`}>
    <svg viewBox="0 0 100 150" preserveAspectRatio="none">
      ${svg`<defs>
          <linearGradient id=${id('fill')} x1="0" y1="1" x2="0" y2="0">
            <stop offset="0" class=${`stop-${c.from}`} stop-opacity=".85" />
            <stop offset=".35" class=${`stop-${c.to}`} stop-opacity=".4" />
            <stop offset="1" class=${`stop-${c.to}`} stop-opacity="0" />
          </linearGradient>
          <pattern id=${id('rays')} width="13" height="150" patternUnits="userSpaceOnUse">
            <rect width="13" height="150" class="ray" opacity=".45" />
            <rect x="0" width="2" height="150" class="ray" />
            <rect x="3.5" width="1" height="150" class="ray" opacity=".6" />
            <rect x="6" width="3" height="150" class="ray" opacity=".85" />
            <rect x="10.5" width="1.2" height="150" class="ray" opacity=".5" />
          </pattern>
          <mask id=${id('mask')}>
            <rect x="-20" y="-20" width="140" height="190" fill=${`url(#${id('rays')})`} />
          </mask>
          <filter id=${id('soft')} x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation="1.6 2.4" />
          </filter>
        </defs>
        <g filter=${`url(#${id('soft')})`}>
          <path d=${c.d} fill=${`url(#${id('fill')})`} mask=${`url(#${id('mask')})`} />
        </g>`}
    </svg>
  </div>`;
};

export class UiAmbient extends Component {
  static props = { stars: 110 };

  setup() {
    this.classList.add('ambient');
    const uid = `ambient-${++next}`;
    // Scattered once, so nothing reshuffles them. Most sit high, where the sky
    // is darkest; one in eight twinkles.
    const stars = Array.from({ length: this.props.stars.peek() }, (_, i) => ({
      left: `${rand(0, 100).toFixed(2)}%`,
      top: `${(Math.pow(Math.random(), 1.6) * 100).toFixed(2)}%`,
      size: `${rand(1, 2).toFixed(1)}px`,
      opacity: rand(0.2, 0.6).toFixed(2),
      twinkle: i % 8 === 0,
      delay: `${rand(-8, 0).toFixed(1)}s`,
    }));
    return html`<div class="ambient-layers" aria-hidden="true">
        ${stars.map(
          (s) =>
            html`<span
              class=${s.twinkle ? 'star twinkle' : 'star'}
              style=${{
                left: s.left,
                top: s.top,
                width: s.size,
                height: s.size,
                '--o': s.opacity,
                'animation-delay': s.delay,
              }}
            ></span>`,
        )}
        ${curtains.map((c) => curtain(c, uid))}
        <div class="horizon"></div>
      </div>
      ${this.slot()}`;
  }
}
define('ui-ambient', UiAmbient);
