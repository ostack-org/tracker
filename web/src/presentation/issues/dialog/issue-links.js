// @ts-check
// Linked work items and web links.
import { Component, computed, define, each, html, when } from '@/shared/reactive/index.js';
import { issueHref } from '@/shared/composables/issueLink.js';
import { btn } from '@/shared/ui/index.js';
import '../marks/status-pill.js';
import { useDialog } from './context.js';
import './link-form.js';

class IssueLinks extends Component {
  setup() {
    this.classList.add('block');
    const { work, links, sections, goTo } = useDialog(this);
    const { adding, count, groups } = links;
    const remote = computed(() => links.links.data()?.remote_links ?? []);

    return html`${when(
      () => count() > 0 || adding(),
      () => html`<div class="mb-6">
        <div class="mb-2 flex items-center gap-1">
          <ui-section-toggle .open=${() => sections.open('links')} @click=${() => sections.toggle('links')}
            >Linked work items</ui-section-toggle
          >
          ${when(
            work.canEdit,
            () => html`<button
              type="button"
              class=${`${btn({ variant: 'subtle', size: 'sm', icon: true })} ml-auto w-6`}
              aria-label="Link work item"
              @click=${() => adding.set(true)}
            >
              <ui-icon name="plus" size="16"></ui-icon>
            </button>`,
          )}
        </div>
        ${when(
          () => sections.open('links'),
          () => html`${when(adding, () => html`<link-form></link-form>`)}
            ${each(
              groups,
              ([phrase]) => phrase,
              ([phrase, ls]) => html`<div class="mb-2">
                <div class="mb-1 text-xs font-semibold text-subtle">${phrase}</div>
                <div class="overflow-hidden rounded-md border border-border">
                  ${ls.map(
                    (l) => html`<div
                      class="group flex h-10 cursor-pointer items-center gap-2 border-b border-border px-3 text-sm last:border-0 hover:bg-hover"
                      @click=${() => goTo(l.key)}
                    >
                      <span class=${`key shrink-0 text-subtlest ${l.status_category === 'done' ? 'line-through' : ''}`}
                        >${l.key}</span
                      >
                      <a href=${issueHref(l.key)} class="row-link flex-1 truncate" @click=${(/** @type {Event} */ e) => e.stopPropagation()}>${l.title}</a>
                      <status-pill name=${l.status} category=${l.status_category} .color=${l.status_color ?? null}></status-pill>
                      ${when(
                        work.canEdit,
                        () => html`<button
                          type="button"
                          class=${`${btn({ variant: 'subtle', size: 'sm', icon: true })} invisible w-6 group-hover:visible`}
                          title="Remove link"
                          @click=${(/** @type {Event} */ e) => (e.stopPropagation(), links.remove.mutate(l.id))}
                        >
                          <ui-icon name="x" size="14"></ui-icon>
                        </button>`,
                      )}
                    </div>`,
                  )}
                </div>
              </div>`,
            )}
            ${when(
              () => remote().length > 0,
              () => html`<div class="mb-2">
                <div class="mb-1 text-xs font-semibold text-subtle">Web links</div>
                ${each(
                  remote,
                  (r) => r.id,
                  (r) => html`<a
                    href=${r.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    class="link flex items-center gap-2 py-1 text-sm"
                    ><ui-icon name="link2" size="14"></ui-icon> ${r.title}</a
                  >`,
                )}
              </div>`,
            )}`,
        )}
      </div>`,
    )}`;
  }
}
define('issue-links', IssueLinks);
