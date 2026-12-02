// Static accessibility checks for the web app's templates (WCAG 2.2 AA). They
// catch what a reader can see in the source: a button with only an icon and no
// name, an image without alt, a positive tabindex. They do not replace testing
// with a keyboard and a screen reader (documentation/accessibility.md).
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';

const root = new URL('../src', import.meta.url).pathname;
const files = [];
(function walk(dir) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) walk(p);
    else if (e.name.endsWith('.js') && !e.name.endsWith('.test.js')) files.push(p);
  }
})(root);

const problems = [];
const line = (text, index) => text.slice(0, index).split('\n').length;
const named = /\b(aria-label|aria-labelledby|title)\s*=/;

for (const file of files) {
  const text = readFileSync(file, 'utf8');
  const at = (i, what) => problems.push(`${relative(root, file)}:${line(text, i)} ${what}`);

  // A button whose only content is icons has no accessible name.
  for (const m of text.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/g)) {
    const bare = m[2].replace(/<ui-icon\b[^>]*>\s*<\/ui-icon>/g, '').replace(/<svg[\s\S]*?<\/svg>/g, '').trim();
    if (bare === '' && !named.test(m[1])) at(m.index, 'icon-only <button> needs aria-label');
  }
  for (const m of text.matchAll(/<img\b([^>]*)>/g)) if (!/\balt\s*=/.test(m[1])) at(m.index, '<img> needs alt');
  for (const m of text.matchAll(/tabindex\s*=\s*["']?([1-9]\d*)/g)) at(m.index, 'positive tabindex breaks the focus order');
  // A click handler on an element a keyboard cannot reach or activate.
  for (const m of text.matchAll(/<(div|span|li|td|tr|p)\b([^>]*@click=[^>]*)>/g)) {
    // A wrapper that only stops a click reaching its row is not itself a control.
    if (/stopPropagation/.test(text.slice(m.index, m.index + 160))) continue;
    // A row is fine when it holds a real link or button that does the same.
    const inside = text.slice(m.index, m.index + 900);
    if (!/\brole\s*=/.test(m[2]) && !/\btabindex\s*=/.test(m[2]) && !/<a\b[^>]*href=|<button\b/.test(inside)) at(m.index, `<${m[1]} @click> is not keyboard-operable; use a button or add role and tabindex with key handling`);
  }
}

if (problems.length) {
  console.error(`Accessibility: ${problems.length} problem(s)\n  ${problems.join('\n  ')}`);
  process.exit(1);
}
console.log(`Accessibility checks pass across ${files.length} modules.`);
