// @ts-check
// Comments, history, both, or what a coding agent did.
import { Component, computed, define, each, html, when } from '@ostack/core/reactive/index.js';
import { btn } from '@ostack/ui/index.js';
import { useActivity } from '@/application/issues/useActivity.js';
import { activityEntry } from './activity-entry.js';
import './comment-form.js';
import { useDialog } from './context.js';

class IssueActivity extends Component {
  setup() {
    this.classList.add('block');
    const { work } = useDialog(this);
    const activity = useActivity(work);
    const { tab, entries, agent } = activity;
    const tabs = computed(() => [
      { key: /** @type {import('@/domain/issues/activity.js').ActivityTab} */ ('all'), label: 'All' },
      { key: /** @type {import('@/domain/issues/activity.js').ActivityTab} */ ('comments'), label: 'Comments' },
      { key: /** @type {import('@/domain/issues/activity.js').ActivityTab} */ ('history'), label: 'History' },
      ...(agent() ? [{ key: /** @type {import('@/domain/issues/activity.js').ActivityTab} */ ('agent'), label: 'Agent' }] : []),
    ]);
    const empty = computed(() => (tab() === 'comments' ? 'No comments yet.' : 'No activity yet.'));
    const myId = () => work.session.me()?.user.id;

    return html`<h3 class="group-title mb-2">Activity</h3>
      <div class="mb-4 flex gap-1" role="tablist">
        ${each(
          tabs,
          (t) => t.key,
          (t) => html`<button
            type="button"
            role="tab"
            aria-selected=${() => String(tab() === t.key)}
            class=${() => `${btn({ variant: tab() === t.key ? 'neutral' : 'subtle', size: 'sm', selected: tab() === t.key })} h-7 px-2.5`}
            @click=${() => tab.set(t.key)}
          >
            ${t.key === 'agent'
              ? when(agent, () => html`<ui-agent-mark agent=${() => agent() ?? ''} size="14"></ui-agent-mark>`)
              : null}${t.label}
          </button>`,
        )}
      </div>
      ${when(
        () => tab() === 'all' || tab() === 'comments',
        () => html`<comment-form .activity=${activity}></comment-form>`,
      )}
      ${each(
        entries,
        (a) => a.kind + a.at + (a.kind === 'comment' ? a.c.id : ''),
        (a) => activityEntry(a, a.kind === 'comment' && a.c.author?.id === myId(), (id) => activity.remove.mutate(id)),
      )}
      ${when(() => !entries().length, () => html`<p class="text-sm text-subtlest">${empty}</p>`)}`;
  }
}
define('issue-activity', IssueActivity);
