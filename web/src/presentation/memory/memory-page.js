// @ts-check
// What the team and its coding agents remember, to read, correct and forget.
import { Component, computed, define, each, html, signal, when } from '@ostack/core/reactive/index.js';
import { errorMessage } from '@/shared/domain/errors.js';
import { useSpaces } from '@/application/spaces/index.js';
import { canEditSpace } from '@/domain/spaces/index.js';
import { useMemories } from '@/application/memory/queries.js';
import { useMemoryEditor } from '@/application/memory/useMemoryEditor.js';
import { scopeLabels } from '@/domain/memory/memory.js';
import { askToConfirm, btn, menuItem } from '@ostack/ui/index.js';
import './memory-dialog.js';
import './memory-row.js';

const tiers = [
  { key: '', label: 'All' },
  { key: 'core', label: 'Core' },
  { key: 'archival', label: 'Searched' },
];
const states = [
  { key: '', label: 'Kept' },
  { key: 'candidate', label: 'To review' },
];
const welcome = [
  { icon: 'brain', text: 'Core memory starts every agent session; the rest is found by search' },
  { icon: 'bot', text: 'Agents propose what they learn, and a member approves it' },
  { icon: 'shield-check', text: 'It follows space visibility, and secrets are kept out' },
];

class MemoryPage extends Component {
  static props = { org: '' };

  setup() {
    this.classList.add('block', 'h-full');
    const org = this.props.org;
    const filter = signal(/** @type {import('@/domain/memory/types.js').MemoryFilter} */ ({ q: '', space: '', scope: '', tier: '', state: '' }));
    /** @param {Partial<import('@/domain/memory/types.js').MemoryFilter>} change */
    const narrow = (change) => filter.set({ ...filter.peek(), ...change });
    const memories = useMemories(org, filter);
    const spaces = useSpaces(org);
    const editor = useMemoryEditor(org);
    const editing = signal(/** @type {import('@/domain/memory/types.js').Memory | 'new' | null} */ (null));

    const scopeOptions = computed(() => [
      { key: '', label: 'Everywhere' },
      ...['organization', 'user'].map((s) => ({ key: `scope:${s}`, label: scopeLabels[/** @type {'user'} */ (s)] })),
      ...(spaces.data() ?? []).map((s) => ({ key: `space:${s.key}`, label: s.name })),
    ]);
    const where = computed(() => {
      const f = filter();
      return f.space ? `space:${f.space}` : f.scope ? `scope:${f.scope}` : '';
    });
    /** @param {string} v */
    const setWhere = (v) => {
      const [kind, value = ''] = v.split(':');
      narrow({ space: kind === 'space' ? value : '', scope: kind === 'scope' ? /** @type {any} */ (value) : '' });
    };
    const whereLabel = computed(() => scopeOptions().find((o) => o.key === where())?.label);

    // Nothing kept yet and nothing narrowing the list: the page explains itself.
    // Proposals stay one click away, since agents may propose before anyone keeps.
    const empty = computed(() => {
      const f = filter();
      return !f.q && !f.space && !f.scope && !f.tier && !f.state && memories.data()?.length === 0;
    });

    /** @param {import('@/domain/memory/types.js').MemoryDraft} d */
    async function submit(d) {
      const target = editing.peek();
      const ok = target === 'new' ? await editor.create(d) : target && (await editor.save(target, d));
      if (ok) editing.set(null);
    }
    /** @param {import('@/domain/memory/types.js').Memory} m */
    async function forget(m) {
      if (m.state === 'candidate') editor.forget(m);
      else if (
        await askToConfirm({ title: `Forget “${m.title}”?`, message: 'Agents will no longer recall it.', action: 'Forget', danger: true })
      )
        editor.forget(m);
    }
    const emptyText = () => {
      const f = filter();
      return f.state
        ? 'Nothing waits for review. Lessons agents propose wait here until someone approves them.'
        : f.q || f.scope || f.space || f.tier
          ? 'Nothing remembered matches.'
          : 'Nothing remembered yet. Agents keep decisions here with the remember tool, or add one yourself.';
    };

    const page = () => html`<div class="page flex h-full flex-col">
      <ui-page-header title="Memory" class="mb-5">
        <button slot="actions" type="button" class=${btn({ variant: 'primary' })} @click=${() => editing.set('new')}>
          <ui-icon name="plus" size="16"></ui-icon> Remember
        </button>
        <span slot="description"
          >Decisions, conventions and lessons your coding agents recall across sessions. Core memory starts every session;
          the rest is found by search, together with your spaces' documents.</span
        >
      </ui-page-header>
      <div class="mb-4 flex flex-wrap items-center gap-2">
        <ui-search-input
          label="Search memory"
          class="w-64"
          .value=${computed(() => filter().q)}
          @update=${(/** @type {CustomEvent<string>} */ e) => narrow({ q: e.detail })}
        ></ui-search-input>
        <ui-popover
          .width=${220}
          .trigger=${() => html`<button type="button" class=${() => (where() ? `${btn()} bg-selected text-selected-text` : btn())}>
            For: ${whereLabel} <ui-icon name="chevron-down" size="16"></ui-icon>
          </button>`}
          .content=${(/** @type {() => void} */ close) =>
            html`${each(
              scopeOptions,
              (o) => o.key,
              (o) => menuItem({ selected: () => where() === o.key, onClick: () => (close(), setWhere(o.key)) }, o.label),
            )}`}
        ></ui-popover>
        <ui-segmented
          class="ml-auto"
          label="State"
          .options=${states}
          .value=${computed(() => filter().state)}
          @update=${(/** @type {CustomEvent<string>} */ e) => narrow({ state: /** @type {any} */ (e.detail) })}
        ></ui-segmented>
        ${when(
          () => !filter().state,
          () => html`<ui-segmented
            label="Tier"
            .options=${tiers}
            .value=${computed(() => filter().tier)}
            @update=${(/** @type {CustomEvent<string>} */ e) => narrow({ tier: /** @type {any} */ (e.detail) })}
          ></ui-segmented>`,
        )}
      </div>
      ${when(
        () => editor.error() && !editing(),
        () => html`<ui-error-banner class="mb-3" @dismiss=${() => editor.error.set('')}>${editor.error}</ui-error-banner>`,
      )}
      ${when(editor.notice, () => html`<p class="mb-3 text-sm text-subtle">${editor.notice}</p>`)}
      ${when(
        memories.error,
        () => html`<p class="error-text" role="alert">${() => errorMessage(memories.error())}</p>`,
        () =>
          html`${when(
            () => memories.data()?.length,
            () => html`<ul class="overflow-y-auto">
              ${each(
                () => memories.data(),
                (m) => m.id,
                (m) => html`<memory-row
                  org=${org.peek()}
                  .memory=${m}
                  @edit=${() => editing.set(m)}
                  @forget=${() => forget(m)}
                  @tier=${(/** @type {CustomEvent} */ e) => editor.setTier(m, e.detail)}
                  @approve=${() => editor.approve(m)}
                ></memory-row>`,
              )}
            </ul>`,
            () => html`${when(() => !memories.loading(), () => html`<p class="empty">${emptyText}</p>`)}`,
          )}`,
      )}
    </div>`;

    return html`${when(
        empty,
        () => html`<ui-welcome
          eyebrow="Memory"
          title="What your team knows, remembered."
          description="Decisions, conventions and lessons your coding agents recall across sessions, so nobody explains the same thing twice."
          .points=${welcome}
        >
          <button type="button" class=${btn({ variant: 'primary', size: 'lg' })} @click=${() => editing.set('new')}>
            <ui-icon name="plus" size="18"></ui-icon> Remember something
          </button>
          <button type="button" class=${btn({ variant: 'subtle', size: 'lg' })} @click=${() => narrow({ state: 'candidate' })}>
            Review proposals
          </button>
        </ui-welcome>`,
        page,
      )}
      ${when(
        editing,
        () => html`<memory-dialog
          .memory=${computed(() => (editing() === 'new' ? null : /** @type {any} */ (editing())))}
          .spaces=${computed(() => (spaces.data() ?? []).filter(canEditSpace))}
          .busy=${editor.busy}
          .error=${editor.error}
          @close=${() => (editing.set(null), editor.error.set(''))}
          @submit=${(/** @type {CustomEvent} */ e) => submit(e.detail)}
        ></memory-dialog>`,
      )}`;
  }
}
define('memory-page', MemoryPage);
