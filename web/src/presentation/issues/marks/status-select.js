// @ts-check
// The status control: shows the current status and lists the workflow's
// transitions out of it. As a button it is the large coloured control of the
// item view; as a lozenge it fits table rows. Emits error and changed.
//   <status-select org issue-key name category .color .version variant="button">
import { Component, computed, define, each, html, when } from '@ostack/core/reactive/index.js';
import { softTone, menuItem } from '@ostack/ui/index.js';
import { statusTone } from '@/domain/issues/status.js';
import { useTransitions } from '@/application/issues/useTransitions.js';
import './status-pill.js';
import './transition-comment.js';

export class StatusSelect extends Component {
  static props = {
    org: '',
    issueKey: '',
    name: '',
    category: '',
    color: /** @type {import('@ostack/ui/lib/palette.js').PaletteColor | null} */ (null),
    version: /** @type {number | undefined} */ (undefined),
    disabled: false,
    variant: /** @type {'button' | 'lozenge'} */ ('lozenge'),
  };

  setup() {
    this.classList.add('inline-flex');
    const p = this.props;
    const { transitions, move, load, asking, take, answer } = useTransitions(
      { org: p.org, key: p.issueKey, version: p.version },
      { error: (m) => this.emit('error', m), changed: () => this.emit('changed') },
    );
    const tone = computed(() => statusTone(p.category(), p.color()));
    const pill = () => html`<status-pill name=${p.name} category=${p.category} .color=${p.color}></status-pill>`;

    return html`${when(
        () => !p.disabled(),
        () => html`<ui-popover
          .width=${200}
          @open=${load}
          .trigger=${(/** @type {() => boolean} */ open) =>
            p.variant() === 'button'
              ? html`<ui-status-button .tone=${tone} .open=${open}>${p.name}</ui-status-button>`
              : html`<button
                  type="button"
                  class="inline-flex cursor-pointer items-center rounded-md hover:brightness-110"
                  aria-expanded=${() => String(open())}
                  .disabled=${move.pending}
                >
                  <span class="lozenge gap-0.5" style=${() => softTone(tone())}
                    >${p.name} <ui-icon name="chevron-down" size="12" stroke="3"></ui-icon
                  ></span>
                </button>`}
          .content=${() => html`${when(
              () => transitions.loading(),
              () => html`<div class="px-3 py-2 text-subtlest">Loading…</div>`,
              () =>
                when(
                  () => !transitions.data()?.length,
                  () => html`<div class="px-3 py-2 text-subtlest">No transitions</div>`,
                ),
            )}${each(
              () => transitions.data(),
              (t) => t.id,
              (t) =>
                menuItem(
                  { close: true, onClick: () => take(t) },
                  html`<span class="flex-1 truncate">${t.name}</span>${t.name !== t.to_status.name
                      ? html`<status-pill
                          name=${t.to_status.name}
                          category=${t.to_status.category}
                          .color=${t.to_status.color ?? null}
                        ></status-pill>`
                      : null}`,
                ),
            )}`}
        ></ui-popover>`,
        pill,
      )}${when(
        asking,
        () => html`<transition-comment
          .transition=${asking}
          @submit=${(/** @type {CustomEvent<string>} */ e) => answer(e.detail)}
          @close=${() => asking.set(null)}
        ></transition-comment>`,
      )}`;
  }
}
define('status-select', StatusSelect);
