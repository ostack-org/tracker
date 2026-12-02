// @ts-check
// After a redeploy, an open tab may hold modules from the previous version
// that import files which no longer exist. When loading a page fails, reload
// once into the new version at the page the user was going to (the flag stops
// a reload loop).
const KEY = 'chunk-reload';

/** @param {string} path */
export function reloadInto(path) {
  try {
    if (sessionStorage.getItem(KEY) === path) return;
    sessionStorage.setItem(KEY, path);
  } catch {
    /* storage blocked: reload anyway */
  }
  location.assign(path);
}

/** A page loaded, so the next failure may reload again. */
export function pageLoaded() {
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
}
