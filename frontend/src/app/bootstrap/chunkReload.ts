// After a redeploy, an open tab still points at the previous build's chunk
// files, which no longer exist. When loading one fails, reload once into the
// new build at the page the user was going to (the flag stops a reload loop).
import type { Router } from 'vue-router';

const KEY = 'chunk-reload';

function reloadInto(path: string) {
  try {
    if (sessionStorage.getItem(KEY) === path) return;
    sessionStorage.setItem(KEY, path);
  } catch {
    /* storage blocked: reload anyway */
  }
  location.assign(path);
}

export function reloadOnStaleChunks(router: Router) {
  router.onError((err, to) => {
    if (
      /dynamically imported module|Importing a module script failed|Failed to fetch/i.test(
        String(err?.message),
      )
    )
      reloadInto(to.fullPath);
  });
  router.afterEach(() => {
    try {
      sessionStorage.removeItem(KEY);
    } catch {
      /* ignore */
    }
  });
}
