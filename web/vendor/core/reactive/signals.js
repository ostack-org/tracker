// @ts-check
// Fine-grained reactivity. A signal holds a value, a computed derives one
// lazily, and an effect runs again when something it read changes. A computed
// that comes out equal stops the change there, so nothing downstream reruns.
//
// Effects run synchronously after the write that changed them (or at the end
// of a batch). Effects and computeds created while another runs belong to it
// and are disposed when it reruns or is disposed; onCleanup runs at the same
// moments. createRoot starts an owner of its own.

const CLEAN = 0;
const CHECK = 1;
const DIRTY = 2;

const SIGNAL = Symbol('signal');

/** @type {Reaction | null} The computation reading values right now. */
let listener = null;
/** @type {Owner | null} The scope new computations and cleanups belong to. */
let owner = null;
let batchDepth = 0;
let flushing = false;
/** @type {Reaction[]} */
let queue = [];

/** Something that owns computations and cleanups. */
class Owner {
  /** @type {Set<Owner> | null} */
  children = null;
  /** @type {(() => void)[] | null} */
  cleanups = null;
  disposed = false;
  /** @type {Owner | null} */
  parent = null;

  /** @param {boolean} attach whether the owner belongs to the current one */
  constructor(attach) {
    if (attach && owner) {
      this.parent = owner;
      (owner.children ??= new Set()).add(this);
    }
  }

  /** Disposes what the last run created and runs its cleanups. */
  clean() {
    const children = this.children;
    const cleanups = this.cleanups;
    this.children = null;
    this.cleanups = null;
    if (children) for (const c of children) c.dispose();
    if (cleanups) for (const f of cleanups) f();
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.clean();
    this.parent?.children?.delete(this);
  }
}

/** A value: a signal (no fn), a computed, or an effect. */
class Reaction extends Owner {
  /** @type {Set<Reaction>} */
  observers = new Set();
  /** @type {Set<Reaction> | null} */
  sources = null;
  /** @type {Set<Reaction> | null} */
  tracking = null;

  /**
   * @param {unknown} value
   * @param {(() => unknown) | null} fn
   * @param {boolean} isEffect
   * @param {(a: unknown, b: unknown) => boolean} [equals]
   */
  constructor(value, fn, isEffect, equals) {
    super(!!fn);
    this.value = value;
    this.fn = fn;
    this.isEffect = isEffect;
    this.equals = equals ?? Object.is;
    this.state = fn ? DIRTY : CLEAN;
  }

  read() {
    if (listener && listener !== this) listener.tracking?.add(this);
    if (this.fn && !this.disposed) this.refresh();
    return this.value;
  }

  /** @param {unknown} value */
  write(value) {
    if (this.equals(this.value, value)) return;
    this.value = value;
    batchDepth++;
    try {
      for (const o of this.observers) o.stale(DIRTY);
    } finally {
      batchDepth--;
    }
    if (!batchDepth) flush();
  }

  /** @param {number} state */
  stale(state) {
    if (this.state >= state) return;
    if (this.state === CLEAN && this.isEffect) queue.push(this);
    this.state = state;
    for (const o of this.observers) o.stale(CHECK);
  }

  /** Brings the value up to date, recomputing only if a source really changed. */
  refresh() {
    if (this.state === CHECK && this.sources) {
      for (const s of this.sources) {
        if (s.fn) s.refresh();
        if (this.state === DIRTY) break;
      }
    }
    if (this.state === DIRTY) this.update();
    this.state = CLEAN;
  }

  update() {
    const old = this.value;
    this.clean();
    const tracked = new Set();
    const prevListener = listener;
    const prevOwner = owner;
    listener = this;
    owner = this;
    this.tracking = tracked;
    try {
      this.value = /** @type {() => unknown} */ (this.fn)();
    } catch (e) {
      if (!this.isEffect) throw e;
      console.error(e);
    } finally {
      listener = prevListener;
      owner = prevOwner;
      this.tracking = null;
      if (this.sources) for (const s of this.sources) if (!tracked.has(s)) s.observers.delete(this);
      for (const s of tracked) s.observers.add(this);
      this.sources = tracked;
      this.state = CLEAN;
    }
    if (!this.isEffect && !this.equals(old, this.value))
      for (const o of this.observers) o.state = DIRTY;
  }

  dispose() {
    if (this.disposed) return;
    super.dispose();
    if (this.sources) for (const s of this.sources) s.observers.delete(this);
    this.sources = null;
  }
}

function flush() {
  if (flushing) return;
  flushing = true;
  let runs = 0;
  try {
    while (queue.length) {
      const batch = queue;
      queue = [];
      for (const e of batch) {
        if (++runs > 100_000) throw new Error('effects keep changing what they read');
        if (!e.disposed) e.refresh();
      }
    }
  } finally {
    flushing = false;
    queue = [];
  }
}

/**
 * @template T
 * @typedef {(() => T) & { set(value: T): void, update(fn: (value: T) => T): void, peek(): T }} Signal
 */
/**
 * @template T
 * @typedef {(() => T) & { peek(): T }} Computed
 */
/**
 * @template T
 * @typedef {(() => T) | T} MaybeGetter
 */

/**
 * A value that tells its readers when it changes.
 * @template T
 * @param {T} value
 * @param {{ equals?: (a: T, b: T) => boolean }} [options]
 * @returns {Signal<T>}
 */
export function signal(value, options) {
  const node = new Reaction(
    value,
    null,
    false,
    /** @type {(a: unknown, b: unknown) => boolean} */ (options?.equals),
  );
  const get = /** @type {Signal<T>} */ (() => node.read());
  get.set = (v) => node.write(v);
  get.update = (fn) => node.write(fn(/** @type {T} */ (node.value)));
  get.peek = () => /** @type {T} */ (node.value);
  Object.defineProperty(get, SIGNAL, { value: true });
  return get;
}

/**
 * A value derived from others, recomputed lazily when they change.
 * @template T
 * @param {() => T} fn
 * @param {{ equals?: (a: T, b: T) => boolean }} [options]
 * @returns {Computed<T>}
 */
export function computed(fn, options) {
  const node = new Reaction(
    undefined,
    fn,
    false,
    /** @type {(a: unknown, b: unknown) => boolean} */ (options?.equals),
  );
  const get = /** @type {Computed<T>} */ (() => /** @type {T} */ (node.read()));
  get.peek = () => untrack(get);
  Object.defineProperty(get, SIGNAL, { value: true });
  return get;
}

/**
 * Runs fn now and again whenever what it read changes. Returns its disposer.
 * @param {() => void} fn
 * @returns {() => void}
 */
export function effect(fn) {
  const node = new Reaction(undefined, fn, true);
  node.update();
  return () => node.dispose();
}

/**
 * Calls cb when source's value changes, like Vue's watch. cb is not tracked;
 * onCleanup inside it runs before the next call.
 * @template T
 * @param {() => T} source
 * @param {(value: T, old: T | undefined) => void} cb
 * @param {{ immediate?: boolean }} [options]
 */
export function watch(source, cb, options) {
  let first = true;
  /** @type {T | undefined} */
  let old;
  return effect(() => {
    const value = source();
    if (!first || options?.immediate) untrack(() => cb(value, old));
    first = false;
    old = value;
  });
}

/**
 * Runs fn in a scope of its own, which lives until the disposer it is given is called.
 * @template T
 * @param {(dispose: () => void) => T} fn
 * @returns {T}
 */
export function createRoot(fn) {
  const root = new Owner(false);
  const prevOwner = owner;
  const prevListener = listener;
  owner = root;
  listener = null;
  try {
    return fn(() => root.dispose());
  } finally {
    owner = prevOwner;
    listener = prevListener;
  }
}

/**
 * Runs fn when the current scope reruns or is disposed.
 * @param {() => void} fn
 */
export function onCleanup(fn) {
  if (owner) (owner.cleanups ??= []).push(fn);
}

/**
 * Reads values without subscribing to them.
 * @template T
 * @param {() => T} fn
 * @returns {T}
 */
export function untrack(fn) {
  const prev = listener;
  listener = null;
  try {
    return fn();
  } finally {
    listener = prev;
  }
}

/**
 * Makes several writes, then runs the effects once.
 * @template T
 * @param {() => T} fn
 * @returns {T}
 */
export function batch(fn) {
  batchDepth++;
  try {
    return fn();
  } finally {
    batchDepth--;
    if (!batchDepth) flush();
  }
}

/**
 * Whether v is a signal or computed (rather than a plain function).
 * @param {unknown} v
 * @returns {v is (() => unknown)}
 */
export const isSignal = (v) => typeof v === 'function' && SIGNAL in v;

/**
 * The value of a getter or a plain value, like Vue's toValue.
 * @template T
 * @param {MaybeGetter<T>} v
 * @returns {T}
 */
export const read = (v) =>
  typeof v === 'function' ? /** @type {() => T} */ (v)() : /** @type {T} */ (v);
