// @ts-check
// Pick a person from the organization (or nobody). The children are the
// trigger; emits pick with the person's id, or null for nobody.
//   <user-picker org="acme" .current=${lead} @pick=${…}><button …></user-picker>
import { Component, computed, define, each, html, signal, when } from '@ostack/core/reactive/index.js';
import { searchMembers } from '@/domain/identity/members.js';
import { useMembers } from '@/application/identity/useMembers.js';
import { useSession } from '@/application/identity/session.js';
import { autofocus, menuItem, typed } from '@ostack/ui/index.js';

export class UserPicker extends Component {
  static props = {
    org: '',
    /** @type {import('@ostack/ui/lib/person.js').Person | null} */
    current: null,
    disabled: false,
    allowNone: true,
  };

  setup() {
    this.classList.add('contents');
    const session = useSession();
    const members = useMembers(this.props.org);
    const q = signal('');
    const list = computed(() => searchMembers(members.data() ?? [], q(), session.me()?.user.id));
    const trigger = this.slot();
    /** @param {string | null} id */
    const pick = (id) => this.emit('pick', id);

    /** @param {() => void} close */
    const content = (close) => html`<div class="px-2 pb-1 pt-1">
        <input class="input" placeholder="Search people" .value=${q} @input=${typed(q)} ref=${autofocus} />
      </div>
      ${when(this.props.allowNone, () =>
        menuItem(
          {
            selected: () => !this.props.current(),
            onClick: () => (close(), pick(null)),
          },
          html`<ui-avatar .person=${null}></ui-avatar> Unassigned`,
        ),
      )}
      ${each(
        list,
        (m) => m.id,
        (m) =>
          menuItem(
            { selected: () => this.props.current()?.id === m.id, onClick: () => (close(), pick(m.id)) },
            html`<ui-avatar .person=${m}></ui-avatar>
              <span class="min-w-0 flex-1 truncate"
                >${m.display_name}${m.kind === 'agent' ? html`<span class="ml-1 text-xs text-subtlest">agent</span>` : ''}</span
              >`,
          ),
      )}
      ${when(
        () => !!members.data() && !list().length,
        () => html`<p class="px-3 py-2 text-subtlest">No matches</p>`,
      )}`;

    return html`${when(
      this.props.disabled,
      () => trigger,
      () =>
        html`<ui-popover width="260" .trigger=${() => trigger} .content=${content} @close=${() => q.set('')}></ui-popover>`,
    )}`;
  }
}
define('user-picker', UserPicker);
