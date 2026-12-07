// @ts-check
// /kit: every kit component on one page, for checking by eye in each theme.
// A development page; it shows no data.
import { Component, define, html, signal } from '@ostack/core/reactive/index.js';
import { swatches } from '@ostack/ui/lib/colors.js';
import {
  askForText,
  askToConfirm,
  btn,
  menuItem,
  SYSTEM,
  themes,
  useTheme,
} from '@ostack/ui/index.js';

const ada = { id: 'u1', display_name: 'Ada Lovelace' };
const grace = { id: 'u2', display_name: 'Grace Hopper' };
const tabs = [
  { key: 'list', label: 'List', icon: 'list', count: 12 },
  { key: 'board', label: 'Board', icon: 'square-kanban' },
  { key: 'timeline', label: 'Timeline', icon: 'gantt-chart' },
];
const points = [
  { icon: 'zap', text: 'Agents and people work the same board.' },
  { icon: 'brain', text: 'Memory keeps the decisions that matter.' },
  { icon: 'shield-check', text: 'Self-hosted, with nothing to install but the server.' },
];

/** @param {string} title @param {unknown} body */
const section = (title, body) =>
  html`<section class="card mb-6 p-5">
    <h2 class="section-title mb-4">${title}</h2>
    ${body}
  </section>`;

class KitPage extends Component {
  setup() {
    const { preference } = useTheme();
    const tab = signal('list');
    const seg = signal('board');
    const title = signal('Ship the zero-dependency web app');
    const color = signal(swatches[0]);
    const checked = signal(/** @type {string[]} */ (['todo']));
    const text = signal('## Notes\n\n- [x] signals\n- [ ] the **design system**\n\nSee [the plan](/kit).');
    const search = signal('');
    const select = signal('high');
    const panelOpen = signal(true);
    const folded = signal(false);
    /** @type {HTMLElement | null} */
    let modalSlot = null;
    const openModal = () => {
      const host = document.createElement('div');
      modalSlot?.append(host);
      const modal = /** @type {HTMLElement} */ (document.createElement('ui-modal'));
      modal.setAttribute('title', 'A modal');
      modal.addEventListener('close', () => modal.remove());
      modal.innerHTML =
        '<p class="text-sm text-subtle">Esc, the X or a press outside closes it.</p>' +
        `<div slot="footer" class="flex justify-end gap-2"><button class="${btn()}" data-close>Cancel</button><button class="${btn({ variant: 'primary' })}" data-close>Save</button></div>`;
      modalSlot?.append(modal);
      host.remove();
    };
    const said = signal('');

    return html`<main class="page mx-auto max-w-5xl">
      <ui-page-header title="Kit" .parent=${{ label: 'Syncroom', to: '/' }}>
        <div slot="actions">
          <ui-segmented
            label="Theme"
            size="sm"
            .options=${[{ key: SYSTEM, label: 'System', icon: 'monitor' }, ...themes.map((t) => ({ key: t.id, label: t.label, icon: t.icon }))]}
            .value=${preference}
            @update=${(/** @type {CustomEvent} */ e) => preference.set(e.detail)}
          ></ui-segmented>
        </div>
        <p slot="description">Every component of the kit, for checking by eye in each theme.</p>
      </ui-page-header>

      ${section(
        'Buttons',
        html`<div class="flex flex-wrap items-center gap-2">
          <button class=${btn({ variant: 'primary' })}>Primary</button>
          <button class=${btn()}>Neutral</button>
          <button class=${btn({ variant: 'subtle' })}>Subtle</button>
          <button class=${btn({ variant: 'danger' })}>Danger</button>
          <button class=${btn({ size: 'sm' })}>Small</button>
          <button class=${btn({ size: 'lg', variant: 'primary' })}>Large</button>
          <button class=${btn({ icon: true })} aria-label="Settings"><ui-icon name="settings"></ui-icon></button>
          <button class=${btn({ selected: true })}>Selected</button>
          <button class=${btn()} disabled>Disabled</button>
        </div>`,
      )}

      ${section(
        'Feedback',
        html`<div class="flex flex-col gap-4">
          <div class="flex flex-wrap items-center gap-2">
            <ui-lozenge tone="todo">To do</ui-lozenge>
            <ui-lozenge tone="prog">In progress</ui-lozenge>
            <ui-lozenge tone="done">Done</ui-lozenge>
            <ui-lozenge tone="purple" dot>Purple</ui-lozenge>
            <ui-status-button tone="prog">In progress</ui-status-button>
            <ui-save-state state="saving"></ui-save-state>
            <ui-save-state state="saved"></ui-save-state>
            <ui-save-state state="error"><span slot="error">Try again.</span></ui-save-state>
          </div>
          <ui-progress-bar done="40" started="25" class="w-64"></ui-progress-bar>
          <ui-error-banner @dismiss=${() => {}}>Couldn't save the work item.</ui-error-banner>
        </div>`,
      )}

      ${section(
        'Form',
        html`<div class="grid grid-cols-2 gap-4 max-md:grid-cols-1">
          <ui-field label="Summary" required><input class="input" placeholder="What needs doing?" /></ui-field>
          <ui-field label="Search" as="div">
            <ui-search-input
              label="Search"
              placeholder="Search work items"
              .value=${search}
              @update=${(/** @type {CustomEvent} */ e) => search.set(e.detail)}
            ></ui-search-input>
          </ui-field>
          <ui-field label="Priority" as="div">
            <ui-icon-select label="Priority" .value=${select} @update=${(/** @type {CustomEvent} */ e) => select.set(e.detail)}>
              <ui-icon slot="icon" name="flag" size="14" class="text-subtle"></ui-icon>
              <option value="high">High</option>
              <option value="low">Low</option>
            </ui-icon-select>
          </ui-field>
          <ui-field label="Colour" as="div">
            <ui-swatch-picker
              .colors=${swatches}
              .value=${color}
              @update=${(/** @type {CustomEvent} */ e) => color.set(e.detail)}
            ></ui-swatch-picker>
          </ui-field>
          <ui-field label="Statuses" as="div">
            <ui-checkbox-menu
              label="Statuses"
              .options=${[
                { value: 'todo', label: 'To do' },
                { value: 'prog', label: 'In progress' },
                { value: 'done', label: 'Done' },
              ]}
              .value=${checked}
              @update=${(/** @type {CustomEvent} */ e) => checked.set(e.detail)}
            ></ui-checkbox-menu>
          </ui-field>
          <ui-field label="Textarea"><textarea class="input" rows="3"></textarea></ui-field>
          <div class="col-span-2 max-md:col-span-1">
            <ui-editable-title
              label="Title"
              .value=${title}
              original="Ship the zero-dependency web app"
              @update=${(/** @type {CustomEvent} */ e) => title.set(e.detail)}
            ></ui-editable-title>
          </div>
        </div>`,
      )}

      ${section(
        'Markdown editor',
        html`<div class="flex flex-col gap-8 pt-8">
          <ui-field label="Field" as="div">
            <ui-markdown-editor
              variant="field"
              placeholder="Describe it"
              .value=${text}
              @update=${(/** @type {CustomEvent} */ e) => text.set(e.detail)}
              @submit=${() => said.set('Submitted with Ctrl+Enter')}
            ></ui-markdown-editor>
          </ui-field>
          <div>
            <p class="field-label">Inline</p>
            <ui-markdown-editor
              .value=${text}
              @update=${(/** @type {CustomEvent} */ e) => text.set(e.detail)}
            ></ui-markdown-editor>
          </div>
          <div>
            <p class="field-label">Read-only</p>
            <ui-markdown-editor .value=${text} .editable=${false}></ui-markdown-editor>
          </div>
          <p class="text-sm text-subtle">${said}</p>
        </div>`,
      )}

      ${section(
        'Navigation',
        html`<div class="flex flex-col gap-4">
          <ui-tabs .tabs=${tabs} .value=${tab} @update=${(/** @type {CustomEvent} */ e) => tab.set(e.detail)}></ui-tabs>
          <ui-underline-tabs
            .tabs=${tabs}
            .value=${tab}
            @update=${(/** @type {CustomEvent} */ e) => tab.set(e.detail)}
          ></ui-underline-tabs>
          <ui-segmented
            label="View"
            .options=${tabs}
            .value=${seg}
            @update=${(/** @type {CustomEvent} */ e) => seg.set(e.detail)}
          ></ui-segmented>
          <ui-nav-tabs
            label="Space"
            .tabs=${[
              { to: '/kit', label: 'Kit', icon: 'layout-grid', active: true },
              { to: '/', label: 'Home', icon: 'compass', active: false },
            ]}
          ></ui-nav-tabs>
        </div>`,
      )}

      ${section(
        'Identity and content',
        html`<div class="flex flex-col gap-4">
          <div class="flex flex-wrap items-center gap-4">
            <ui-avatar .person=${ada}></ui-avatar>
            <ui-avatar .person=${grace} size="32"></ui-avatar>
            <ui-avatar .person=${null}></ui-avatar>
            <span class="flex items-center gap-2"><ui-person-name .person=${ada}></ui-person-name></span>
            <span class="flex items-center gap-2"><ui-person-name .person=${null}></ui-person-name></span>
            <ui-letter-tile seed="space-1" name="Platform"></ui-letter-tile>
            <ui-agent-mark agent="claude_code"></ui-agent-mark>
            <ui-agent-mark agent="other"></ui-agent-mark>
            <logo-mark size="24"></logo-mark>
            <logo-wordmark height="20"></logo-wordmark>
          </div>
          <ui-code-block label="Connect an agent" code="tm init --server http://127.0.0.1:8080"></ui-code-block>
        </div>`,
      )}

      ${section(
        'Overlays',
        html`<div class="flex flex-wrap items-center gap-2" ref=${(/** @type {HTMLElement} */ el) => (modalSlot = el)}>
          <ui-popover
            .trigger=${(/** @type {() => boolean} */ open) =>
              html`<button class=${btn()} aria-expanded=${() => String(open())}>Menu <ui-icon name="chevron-down" size="14"></ui-icon></button>`}
            .content=${(/** @type {() => void} */ close) =>
              html`${menuItem({ close: true }, 'Edit')} ${menuItem({ selected: true, check: true, close: true }, 'Selected')}
              ${menuItem({ danger: true, close: true }, 'Delete')}`}
          ></ui-popover>
          <button class=${btn()} @click=${openModal}>Modal</button>
          <button
            class=${btn()}
            @click=${async () =>
              said.set(
                (await askToConfirm({ title: 'Delete it?', message: 'This cannot be undone.', action: 'Delete', danger: true }))
                  ? 'Confirmed'
                  : 'Kept',
              )}
          >
            Confirm
          </button>
          <button
            class=${btn()}
            @click=${async () => said.set(`Text: ${await askForText({ title: 'Rename', label: 'Name', value: 'Platform', action: 'Save' })}`)}
          >
            Ask for text
          </button>
          <span class="text-sm text-subtle">${said}</span>
        </div>`,
      )}

      ${section(
        'Layout',
        html`<div class="grid grid-cols-2 gap-4 max-md:grid-cols-1">
          <ui-panel title="Details" .open=${panelOpen} @update=${(/** @type {CustomEvent} */ e) => panelOpen.set(e.detail)}>
            <ui-property-list>
              <ui-property label="Assignee"
                ><span class="flex items-center gap-2"><ui-person-name .person=${ada}></ui-person-name></span
              ></ui-property>
              <ui-property label="Status"><ui-lozenge tone="prog">In progress</ui-lozenge></ui-property>
            </ui-property-list>
          </ui-panel>
          <div>
            <ui-section-toggle .open=${folded} @click=${() => folded.update((v) => !v)}>Child items</ui-section-toggle>
            <ui-property-list layout="stacked">
              <ui-property label="Reporter"
                ><span class="flex items-center gap-2"><ui-person-name .person=${grace}></ui-person-name></span
              ></ui-property>
              <ui-property label="Space">Platform</ui-property>
            </ui-property-list>
          </div>
          <div class="col-span-2 h-80 overflow-hidden rounded-md border border-border max-md:col-span-1">
            <ui-welcome
              eyebrow="Documents"
              title="Write it down once."
              description="Specs, notes and decisions your team and its agents can find."
              .points=${points}
            >
              <button class=${btn({ variant: 'primary' })}>New document</button>
            </ui-welcome>
          </div>
        </div>`,
      )}
      <ui-dialog-host></ui-dialog-host>
    </main>`;
  }
}
define('kit-page', KitPage);
