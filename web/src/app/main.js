// @ts-check
// Start-up: the query defaults, the router and the root element.
import { ApiError } from '@/shared/domain/errors.js';
import { configureQueries } from '@ostack/core/query/index.js';
import { Component, define, html, watch } from '@ostack/core/reactive/index.js';
import { createRouter, navigate } from '@ostack/core/router/index.js';
import { dismissQuestion } from '@ostack/ui/overlay/dialogs.js';
import '@ostack/ui/index.js';
import { useSession } from '@/application/identity/index.js';
import { pageLoaded, reloadInto } from './bootstrap/chunkReload.js';
import { subscribeModules } from './bootstrap/events.js';
import { announcePages } from './bootstrap/pageFocus.js';
import { guard, routes } from './router.js';

configureQueries({
  staleTime: 10_000,
  // A refusal (4xx) won't change on a second try.
  retry: (failures, error) =>
    failures < 2 && !(error instanceof ApiError && error.status >= 400 && error.status < 500),
});

const router = createRouter({
  routes,
  guard,
  onError: (error, to) => {
    if (/dynamically imported module|Importing a module script failed|does not provide an export named|Failed to fetch|error loading/i.test(String(error)))
      reloadInto(to.fullPath);
    else console.error(error);
  },
});
subscribeModules();
announcePages(router);

class AppRoot extends Component {
  setup() {
    const session = useSession();
    // A question belongs to the screen that asked it.
    watch(
      () => router.route()?.fullPath,
      () => {
        dismissQuestion();
        pageLoaded();
      },
    );
    watch(session.authed, (signedIn) => {
      if (!signedIn && !router.route.peek()?.meta.public) navigate('/login');
    });
    return html`<router-outlet></router-outlet><ui-dialog-host></ui-dialog-host>`;
  }
}
define('app-root', AppRoot);

router.start();
