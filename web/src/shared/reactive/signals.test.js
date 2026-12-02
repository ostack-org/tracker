import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  batch,
  computed,
  createRoot,
  effect,
  isSignal,
  onCleanup,
  signal,
  untrack,
  watch,
} from './signals.js';

test('an effect reruns when a signal it read changes', () => {
  const n = signal(1);
  const seen = [];
  effect(() => seen.push(n()));
  n.set(2);
  n.set(2);
  n.update((v) => v + 1);
  assert.deepEqual(seen, [1, 2, 3]);
});

test('a computed is lazy and cached', () => {
  const n = signal(1);
  let runs = 0;
  const double = computed(() => (runs++, n() * 2));
  assert.equal(runs, 0);
  assert.equal(double(), 2);
  assert.equal(double(), 2);
  assert.equal(runs, 1);
  n.set(5);
  assert.equal(runs, 1);
  assert.equal(double(), 10);
  assert.equal(runs, 2);
});

test('a computed that comes out equal stops the change', () => {
  const n = signal(1);
  const positive = computed(() => n() > 0);
  let runs = 0;
  effect(() => (positive(), runs++));
  n.set(2);
  n.set(3);
  assert.equal(runs, 1);
  n.set(-1);
  assert.equal(runs, 2);
});

test('a diamond runs its effect once per change, never with a mix of values', () => {
  const a = signal(1);
  const b = computed(() => a() + 1);
  const c = computed(() => a() * 10);
  const seen = [];
  effect(() => seen.push([b(), c()]));
  a.set(2);
  assert.deepEqual(seen, [
    [2, 10],
    [3, 20],
  ]);
});

test('batch runs effects once after every write', () => {
  const a = signal(1);
  const b = signal(1);
  let runs = 0;
  effect(() => (a(), b(), runs++));
  batch(() => {
    a.set(2);
    b.set(2);
  });
  assert.equal(runs, 2);
});

test('dependencies follow what the last run read', () => {
  const flag = signal(true);
  const a = signal('a');
  const b = signal('b');
  const seen = [];
  effect(() => seen.push(flag() ? a() : b()));
  b.set('b2');
  assert.deepEqual(seen, ['a']);
  flag.set(false);
  a.set('a2');
  b.set('b3');
  assert.deepEqual(seen, ['a', 'b2', 'b3']);
});

test('cleanups and inner effects end when an effect reruns or is disposed', () => {
  const n = signal(0);
  const inner = signal(0);
  const log = [];
  const dispose = effect(() => {
    const v = n();
    onCleanup(() => log.push(`clean ${v}`));
    effect(() => log.push(`inner ${v}:${inner()}`));
  });
  n.set(1);
  inner.set(1);
  dispose();
  inner.set(2);
  assert.deepEqual(log, ['inner 0:0', 'clean 0', 'inner 1:0', 'inner 1:1', 'clean 1']);
});

test('a root keeps its effects until disposed', () => {
  const n = signal(0);
  let runs = 0;
  const dispose = createRoot((d) => {
    effect(() => (n(), runs++));
    return d;
  });
  n.set(1);
  dispose();
  n.set(2);
  assert.equal(runs, 2);
});

test('a root inside an effect outlives the effect rerunning', () => {
  const outer = signal(0);
  const n = signal(0);
  let runs = 0;
  /** @type {() => void} */
  let disposeRoot = () => {};
  effect(() => {
    outer();
    if (outer() === 0)
      createRoot((d) => {
        disposeRoot = d;
        effect(() => (n(), runs++));
      });
  });
  outer.set(1);
  n.set(1);
  assert.equal(runs, 2);
  disposeRoot();
});

test('untrack reads without subscribing', () => {
  const a = signal(1);
  const b = signal(1);
  let runs = 0;
  effect(() => (a(), untrack(b), runs++));
  b.set(2);
  assert.equal(runs, 1);
  a.set(2);
  assert.equal(runs, 2);
});

test('writes inside an effect are applied after it', () => {
  const a = signal(1);
  const b = signal(0);
  effect(() => b.set(a() * 2));
  const seen = [];
  effect(() => seen.push(b()));
  a.set(3);
  assert.deepEqual(seen, [2, 6]);
});

test('watch skips the first value unless immediate', () => {
  const n = signal(1);
  const seen = [];
  watch(n, (v, old) => seen.push([v, old]));
  n.set(2);
  assert.deepEqual(seen, [[2, 1]]);
  const now = [];
  watch(n, (v) => now.push(v), { immediate: true });
  assert.deepEqual(now, [2]);
});

test('an effect that throws is reported and others still run', () => {
  const n = signal(0);
  const seen = [];
  const error = console.error;
  console.error = () => {};
  try {
    effect(() => {
      if (n() === 1) throw new Error('boom');
    });
    effect(() => seen.push(n()));
    n.set(1);
  } finally {
    console.error = error;
  }
  assert.deepEqual(seen, [0, 1]);
});

test('isSignal tells signals from plain functions', () => {
  assert.equal(isSignal(signal(1)), true);
  assert.equal(isSignal(computed(() => 1)), true);
  assert.equal(isSignal(() => 1), false);
});
