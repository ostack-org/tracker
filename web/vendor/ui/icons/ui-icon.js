// @ts-check
// <ui-icon name="search" size="16"> draws an icon from icons.js in the text
// colour. Decorative: give the control around it an accessible name.
import { Component, define, effect } from '@ostack/core/reactive/index.js';
import { icons } from './icons.js';

const NS = 'http://www.w3.org/2000/svg';

export class UiIcon extends Component {
  static props = { name: '', size: 16, stroke: 2 };

  setup() {
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');
    svg.setAttribute('aria-hidden', 'true');
    effect(() => {
      const size = String(this.props.size());
      svg.setAttribute('width', size);
      svg.setAttribute('height', size);
      svg.setAttribute('stroke-width', String(this.props.stroke()));
    });
    effect(() => {
      const name = this.props.name();
      const shape = icons[name];
      if (!shape && name) console.warn(`no icon named ${name}`);
      svg.replaceChildren(
        ...(shape ?? []).map(([tag, attrs]) => {
          const el = document.createElementNS(NS, tag);
          for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
          return el;
        }),
      );
    });
    return svg;
  }
}
define('ui-icon', UiIcon);
