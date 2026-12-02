import { test } from 'node:test';
import assert from 'node:assert/strict';
import { compile, match, parseQuery, withQuery } from './match.js';

const login = { path: '/login', tag: 'x-login' };
const summary = { path: '', tag: 'x-summary' };
const spaceSettings = { path: 'settings', tag: 'x-space-settings' };
const space = { path: 'spaces/:space', tag: 'x-space', children: [summary, spaceSettings] };
const orgSettings = { path: 'settings', tag: 'x-org-settings' };
const forYou = { path: '', tag: 'x-for-you' };
const shell = { path: '/:org', tag: 'x-shell', children: [forYou, orgSettings, space] };
const files = { path: '/files/:path*', tag: 'x-files' };
const table = compile([login, shell, files]);

test('static segments beat params', () => {
  assert.deepEqual(match(table, '/login'), { chain: [login], params: {} });
});

test('nested routes match their whole chain, preferring the deeper one', () => {
  assert.deepEqual(match(table, '/acme'), { chain: [shell, forYou], params: { org: 'acme' } });
  assert.deepEqual(match(table, '/acme/settings').chain, [shell, orgSettings]);
  assert.deepEqual(match(table, '/acme/spaces/PAY/'), {
    chain: [shell, space, summary],
    params: { org: 'acme', space: 'PAY' },
  });
  assert.deepEqual(match(table, '/acme/spaces/PAY/settings').chain, [shell, space, spaceSettings]);
});

test('params are decoded and a rest param takes what is left', () => {
  assert.deepEqual(match(table, '/a%20b').params, { org: 'a b' });
  assert.deepEqual(match(table, '/files/a/b/c').params, { path: 'a/b/c' });
});

test('nothing matches a path no route fits', () => {
  assert.equal(match(table, '/acme/nope/x/y'), null);
});

test('queries are read and written without empty values', () => {
  assert.deepEqual(parseQuery('?issue=PAY-1&x='), { issue: 'PAY-1', x: '' });
  assert.equal(withQuery('/a', { issue: 'PAY-1', x: '', y: null }), '/a?issue=PAY-1');
  assert.equal(withQuery('/a', {}), '/a');
});

test('a catch-all loses to every route that names the path, even the root', () => {
  const home = { path: '/', tag: 'x-home' };
  const missing = { path: '/:path*', tag: 'x-missing' };
  const withCatchAll = compile([home, login, shell, missing]);
  assert.deepEqual(match(withCatchAll, '/').chain, [home]);
  assert.deepEqual(match(withCatchAll, '/acme').chain, [shell, forYou]);
  assert.deepEqual(match(withCatchAll, '/acme/nope/x/y'), { chain: [missing], params: { path: 'acme/nope/x/y' } });
});
