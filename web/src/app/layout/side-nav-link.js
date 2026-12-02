// @ts-check
// A link in the sidebar, highlighted on its page (and, unless exact, below it).
import { html } from '@/shared/reactive/index.js';
import { useRoute } from '@/shared/router/index.js';

/**
 * @param {{ to: string, exact?: boolean, class?: string }} options
 * @param {unknown} content
 */
export function sideNavLink({ to, exact, class: extra }, content) {
  const route = useRoute();
  const active = () => {
    const path = route()?.path ?? '';
    return path === to || (!exact && path.startsWith(`${to}/`));
  };
  return html`<a
    href=${to}
    class=${() => ['nav-item', extra, active() && 'nav-active'].filter(Boolean).join(' ')}
    aria-current=${() => (active() ? 'page' : null)}
    >${content}</a
  >`;
}
