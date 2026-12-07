// @ts-check
// The Documents tab: groups of documents on the left, the open one on the right.
import { Component, computed, define, effect, html, when } from '@ostack/core/reactive/index.js';
import { navigate, useRoute } from '@ostack/core/router/index.js';
import { useDocumentTree } from '@/application/documents/useDocumentTree.js';
import { useDocumentsTab } from '@/application/documents/useDocumentsTab.js';
import { useDocDrag } from './use-doc-drag.js';
import './doc-editor.js';
import './doc-sidebar.js';
import './empty-documents.js';

class DocsPage extends Component {
  static props = { org: '', space: '' };

  /** @type {import('./context.js').DocsContext | undefined} */
  context;

  setup() {
    this.classList.add('flex', 'h-full', 'min-h-0', 'max-md:flex-col');
    const { org, space } = this.props;
    const route = useRoute();
    const doc = computed(() => route()?.params.doc || undefined);
    const model = useDocumentTree(org, space);
    const { canEdit, groups, empty, fresh, tree } = model;
    const path = computed(() => `/${org()}/spaces/${space()}/docs`);

    // Open the first document when the tab itself is open with none chosen. Only
    // there: leaving for another page also clears the document from the route,
    // before this page is gone, and must not be turned back.
    const onTab = computed(() => route()?.path.replace(/\/$/, '') === path());
    effect(() => {
      const t = tree.data();
      if (onTab() && t?.documents.length) navigate(`${path.peek()}/${t.documents[0].id}`, { replace: true });
    });

    /** @param {string | null} [group] */
    async function newDoc(group = null) {
      const d = await model.createDocument(group);
      navigate(`${path.peek()}/${d.id}`);
    }
    const setTab = useDocumentsTab(org, space);
    async function hideTab() {
      await setTab(false);
      navigate(`/${org.peek()}/spaces/${space.peek()}`);
    }
    const deleted = () => {
      fresh.set('');
      navigate(path.peek(), { replace: true });
    };

    this.context = {
      model,
      drag: useDocDrag(() => canEdit(), model.move),
      current: () => doc(),
      path: () => path(),
      newDoc,
    };

    return html`<doc-sidebar @hide=${hideTab}></doc-sidebar>
      <div class="min-h-0 min-w-0 flex-1 overflow-y-auto">
        ${() => {
          const d = doc();
          if (d)
            return html`<doc-editor
              org=${org.peek()}
              space=${space.peek()}
              id=${d}
              .canEdit=${canEdit}
              .groups=${groups}
              .fresh=${fresh.peek() === d}
              @deleted=${deleted}
            ></doc-editor>`;
          return when(
            empty,
            () => html`<empty-documents
              .canEdit=${canEdit}
              @new-doc=${() => newDoc()}
              @new-group=${() => model.createGroup()}
            ></empty-documents>`,
          );
        }}
      </div>`;
  }
}
define('docs-page', DocsPage);
