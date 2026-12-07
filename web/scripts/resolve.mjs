// Lets node --test load the app's modules: '@/' resolves to src/, as the import
// map in index.html does in the browser. Only Node's own modules are used.
import { registerHooks } from 'node:module';

const src = new URL('../src/', import.meta.url);
const vendor = new URL('../vendor/', import.meta.url);

registerHooks({
  resolve(specifier, context, next) {
    if (specifier.startsWith('@/')) specifier = new URL(specifier.slice(2), src).href;
    if (specifier.startsWith('@ostack/')) specifier = new URL(specifier.slice(8), vendor).href;
    return next(specifier, context);
  },
});
