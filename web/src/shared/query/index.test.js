import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRoot, signal } from '../reactive/signals.js';
import {
  configureQueries,
  fetchQuery,
  getQueryData,
  hashKey,
  invalidate,
  mutation,
  query,
  removeQueries,
  setQueryData,
  share,
} from './index.js';

configureQueries({ retryDelay: () => 0 });
const tick = () => new Promise((r) => setTimeout(r, 0));

/** A fetcher that counts its calls and answers with what next() returns. */
function counter(next = (/** @type {number} */ n) => n) {
  const f = async () => next(++f.calls);
  f.calls = 0;
  return f;
}

test('keys hash the same whatever the order of their fields', () => {
  assert.equal(hashKey(['a', { x: 1, y: 2 }]), hashKey(['a', { y: 2, x: 1 }]));
  assert.notEqual(hashKey(['a', 1]), hashKey(['a', '1']));
});

test('share keeps the parts that did not change', () => {
  const prev = { a: [{ id: 1 }, { id: 2 }], b: { c: 1 } };
  const next = share(prev, { a: [{ id: 1 }, { id: 3 }], b: { c: 1 } });
  assert.equal(next.a[0], prev.a[0]);
  assert.notEqual(next.a[1], prev.a[1]);
  assert.equal(next.b, prev.b);
  assert.equal(share(prev, structuredClone(prev)), prev);
});

test('readers of one key share a request and its data', async () => {
  removeQueries();
  const fn = counter();
  const [a, b, dispose] = createRoot((d) => [
    query({ key: () => ['k'], fn }),
    query({ key: () => ['k'], fn }),
    d,
  ]);
  assert.equal(a.loading(), true);
  await tick();
  assert.equal(fn.calls, 1);
  assert.equal(a.data(), 1);
  assert.equal(b.data(), 1);
  dispose();
});

test('a fresh entry is not fetched again; invalidate refetches what is read', async () => {
  removeQueries();
  const fn = counter();
  let q;
  const dispose = createRoot((d) => {
    q = query({ key: () => ['space', 'acme', 'PAY'], fn, staleTime: 60_000 });
    return d;
  });
  await tick();
  createRoot(() => query({ key: () => ['space', 'acme', 'PAY'], fn, staleTime: 60_000 }));
  await tick();
  assert.equal(fn.calls, 1);
  await invalidate(['space', 'acme']);
  assert.equal(fn.calls, 2);
  assert.equal(q.data(), 2);
  dispose();
});

test('a new key reads another entry, keeping the last data when asked', async () => {
  removeQueries();
  const id = signal(1);
  let release = () => {};
  const fn = async (/** @type {readonly unknown[]} */ key) => {
    if (key[1] === 2) await new Promise((r) => (release = r));
    return `item ${key[1]}`;
  };
  const q = createRoot(() => query({ key: () => ['item', id()], fn, keepPrevious: true }));
  await tick();
  assert.equal(q.data(), 'item 1');
  id.set(2);
  assert.equal(q.data(), 'item 1');
  assert.equal(q.fetching(), true);
  release();
  await tick();
  assert.equal(q.data(), 'item 2');
});

test('a disabled query is not fetched until enabled', async () => {
  removeQueries();
  const on = signal(false);
  const fn = counter();
  createRoot(() => query({ key: () => ['off'], fn, enabled: on }));
  await tick();
  assert.equal(fn.calls, 0);
  on.set(true);
  await tick();
  assert.equal(fn.calls, 1);
});

test('failures are retried, then kept as the error', async () => {
  removeQueries();
  const fn = counter((n) => {
    if (n < 3) throw new Error(`fail ${n}`);
    return 'ok';
  });
  const q = createRoot(() => query({ key: () => ['flaky'], fn }));
  await tick();
  await tick();
  await tick();
  assert.equal(q.data(), 'ok');
  assert.equal(fn.calls, 3);

  configureQueries({ retry: () => false });
  const broken = createRoot(() =>
    query({
      key: () => ['broken'],
      fn: async () => {
        throw new Error('no');
      },
    }),
  );
  await tick();
  assert.equal(/** @type {Error} */ (broken.error()).message, 'no');
  configureQueries({ retry: (failures) => failures < 2 });
});

test('fetchQuery uses fresh data and setQueryData replaces it', async () => {
  removeQueries();
  const fn = counter();
  assert.equal(await fetchQuery({ key: ['f'], fn, staleTime: 60_000 }), 1);
  assert.equal(await fetchQuery({ key: ['f'], fn, staleTime: 60_000 }), 1);
  setQueryData(['f'], (/** @type {number | undefined} */ old) => (old ?? 0) + 10);
  assert.equal(getQueryData(['f']), 11);
  assert.equal(fn.calls, 1);
});

test('a mutation tracks its progress and error', async () => {
  const seen = [];
  const m = mutation({
    fn: async (/** @type {number} */ n) => {
      if (n < 0) throw new Error('negative');
      return n * 2;
    },
    onSuccess: (r) => void seen.push(r),
  });
  assert.equal(await m.mutateAsync(2), 4);
  assert.deepEqual(seen, [4]);
  assert.equal(await m.mutate(-1), undefined);
  assert.equal(/** @type {Error} */ (m.error()).message, 'negative');
  assert.equal(m.pending(), false);
  await assert.rejects(m.mutateAsync(-1));
});

test('data set while a read is under way is not replaced by that read', async () => {
  let release = () => {};
  const key = ['slow', 'item'];
  const read = fetchQuery({
    key,
    staleTime: 0,
    fn: () => new Promise((resolve) => (release = () => resolve('old'))),
  });
  setQueryData(key, 'saved');
  release();
  await read;
  assert.equal(getQueryData(key), 'saved');
});
