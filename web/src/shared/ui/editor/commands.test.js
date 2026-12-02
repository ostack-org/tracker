// @ts-check
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { codeBlock, continueList, link, prefixLines, wrap } from './commands.js';

/** Text with | marking a cursor, or [ and ] a selection. */
const at = (/** @type {string} */ s) => {
  const caret = s.indexOf('|');
  if (caret !== -1) return { text: s.replace('|', ''), start: caret, end: caret };
  const start = s.indexOf('[');
  const end = s.indexOf(']') - 1;
  return { text: s.replace('[', '').replace(']', ''), start, end };
};
const show = (/** @type {{text: string, start: number, end: number}} */ e) =>
  e.start === e.end
    ? e.text.slice(0, e.start) + '|' + e.text.slice(e.start)
    : e.text.slice(0, e.start) + '[' + e.text.slice(e.start, e.end) + ']' + e.text.slice(e.end);

test('wrap adds and removes markers', () => {
  assert.equal(show(wrap(at('a [word] b'), '**')), 'a **[word]** b');
  assert.equal(show(wrap(at('a **[word]** b'), '**')), 'a [word] b');
  assert.equal(show(wrap(at('a [**word**] b'), '**')), 'a [word] b');
  assert.equal(show(wrap(at('a | b'), '`')), 'a `|` b');
});

test('prefixLines toggles and replaces prefixes', () => {
  assert.equal(show(prefixLines(at('[one\ntwo]'), '- ')), '[- one\n- two]');
  assert.equal(show(prefixLines(at('[- one\n- two]'), '- ')), '[one\ntwo]');
  assert.equal(show(prefixLines(at('[- one\n- two]'), '1. ')), '[1. one\n2. two]');
  assert.equal(show(prefixLines(at('x\nti|tle\ny'), '## ')), 'x\n## ti|tle\ny');
  assert.equal(show(prefixLines(at('## ti|tle'), '## ')), 'ti|tle');
  assert.equal(show(prefixLines(at('- [x] do|ne'), '- [ ] ')), 'do|ne');
});

test('codeBlock fences and unfences lines', () => {
  assert.equal(show(codeBlock(at('[let a]'))), '```\n[let a]\n```');
  assert.equal(show(codeBlock(at('[```\nlet a\n```]'))), '[let a]');
});

test('link adds, edits and removes links', () => {
  assert.equal(show(link(at('see [docs]'), 'https://x.io')), 'see [[docs]](https://x.io)');
  assert.equal(show(link(at('see [do|cs](https://x.io)'), '')), 'see [docs]');
  assert.equal(
    show(link(at('see [do|cs](https://x.io)'), 'https://y.io')),
    'see [[docs]](https://y.io)',
  );
});

test('continueList carries lists on and ends them', () => {
  assert.equal(show(/** @type {any} */ (continueList(at('- one|')))), '- one\n- |');
  assert.equal(show(/** @type {any} */ (continueList(at('3. one|')))), '3. one\n4. |');
  assert.equal(show(/** @type {any} */ (continueList(at('- [x] one|')))), '- [x] one\n- [ ] |');
  assert.equal(show(/** @type {any} */ (continueList(at('- one\n- |')))), '- one\n|');
  assert.equal(continueList(at('plain|')), null);
});
