// @ts-check
// The screens before the app (setup, sign in, join): the form (the children)
// on the left, what the product is for on the northern lights to the right. On
// narrow screens the lights fill the background behind the form. A new .pitch
// fades the old one out and the new one in, line by line.
import { Component, define, html, render, watch } from '@ostack/core/reactive/index.js';
import '../brand/logo.js';
import '../brand/ui-ambient.js';
import { featureList } from './feature-list.js';

/** How long the old pitch takes to fade (motion.css, .pitch-leave). */
const LEAVE_MS = 300;

/** @param {import('./feature.js').Pitch} pitch */
const pitchView = (pitch) =>
  html`<div aria-live="polite">
    <h2 class="pitch-line display-title">${pitch.title}</h2>
    <p class="pitch-line mt-4 text-lead leading-relaxed text-pretty text-subtle" style=${{ '--i': 1 }}>
      ${pitch.about}
    </p>
    ${featureList(pitch.points, { delay: 2, class: 'mt-5' })}
  </div>`;

export class UiOnboarding extends Component {
  static props = {
    /** @type {import('./feature.js').Pitch} */
    pitch: { title: '', about: '', points: [] },
  };

  setup() {
    this.classList.add('relative', 'flex', 'min-h-full', 'bg-surface');
    /** @type {HTMLElement | null} */
    let stage = null;
    /** @type {string | null} */
    let shown = null;
    /** @param {import('./feature.js').Pitch} pitch */
    const show = (pitch) => {
      if (!stage || pitch.title === shown) return;
      const first = shown === null;
      shown = pitch.title;
      const old = stage.firstElementChild;
      const swap = () => {
        stage?.replaceChildren();
        if (stage) render(pitchView(pitch), stage);
      };
      if (first || !old) swap();
      else {
        old.classList.add('pitch-leave');
        setTimeout(() => shown === pitch.title && swap(), LEAVE_MS);
      }
    };
    // The stage exists once the template is in place.
    queueMicrotask(() => show(this.props.pitch.peek()));
    watch(this.props.pitch, show);
    return html`<ui-ambient class="fixed inset-0 md:hidden"></ui-ambient>
      <main class="relative z-10 flex min-h-full flex-1 flex-col px-6 py-8 max-md:px-4 md:px-12 lg:px-20">
        <header class="flex items-center gap-2.5">
          <logo-wordmark height="22"></logo-wordmark>
          <span class="text-lead font-medium text-subtle">tracker</span>
        </header>
        <div class="flex flex-1 items-center py-10">
          <div class="onboarding-form mx-auto w-full">${this.slot()}</div>
        </div>
      </main>
      <ui-ambient class="onboarding-pitch sticky top-0 h-screen shrink-0 border-l border-border max-md:hidden">
        <div
          class="absolute inset-0 flex items-center px-8 lg:px-10"
          ref=${(/** @type {HTMLElement} */ el) => (stage = el)}
        ></div>
      </ui-ambient>`;
  }
}
define('ui-onboarding', UiOnboarding);
