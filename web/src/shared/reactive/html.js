// @ts-check
// Templates as tagged literals, without a virtual DOM. A template's static
// HTML is parsed once; each use clones it and binds its holes:
//
//   html`<p class=${cls}>${() => count()} items</p>`
//
// Child holes take text, numbers, nodes, templates, arrays, each() and
// functions. A function (signals are functions) becomes an effect that
// re-renders only that hole. In a tag, a hole must be a whole attribute value:
//
//   name=${v}    attribute; null, undefined and false remove it; class and
//                style also take objects; a function is reactive
//   ?name=${v}   boolean attribute, reactive if a function
//   .name=${v}   property; on a native element a function is reactive. On a
//                component only signals and computeds are, so a plain function
//                (a callback or render function) is passed as it is: wrap a
//                value that depends on signals in computed()
//   @name=${fn}  event listener
//   ref=${fn}    called with the element (or a signal is set to it)
//
// Text is always set as text. Static style="" attributes are not allowed: the
// page's CSP blocks them. Bind style=${...} instead, which goes through CSSOM.
import { computed, createRoot, effect, isSignal, onCleanup, untrack } from './signals.js';

const TEMPLATE = Symbol('template');
const EACH = Symbol('each');
const MARK = 'x-bind:';
const ATTR_MARK = 'data-x-bind-';

/**
 * @typedef {{ [TEMPLATE]: true, strings: TemplateStringsArray, values: unknown[], svg: boolean }} TemplateResult
 * @typedef {{ type: 'child' | 'attr' | 'bool' | 'prop' | 'event' | 'ref', index: number, name: string }} Part
 * @typedef {{ template: HTMLTemplateElement, parts: Part[] }} Prepared
 * @typedef {{ start: Comment, end: Comment }} Range
 */

/**
 * @param {TemplateStringsArray} strings
 * @param {...unknown} values
 * @returns {TemplateResult}
 */
export const html = (strings, ...values) => ({ [TEMPLATE]: true, strings, values, svg: false });

/**
 * A template of SVG elements, for use inside an <svg>.
 * @param {TemplateStringsArray} strings
 * @param {...unknown} values
 * @returns {TemplateResult}
 */
export const svg = (strings, ...values) => ({ [TEMPLATE]: true, strings, values, svg: true });

/**
 * @param {unknown} v
 * @returns {v is TemplateResult}
 */
const isTemplate = (v) => typeof v === 'object' && v !== null && TEMPLATE in v;

/**
 * @template T
 * @typedef {{ [EACH]: true, list: (() => readonly T[] | null | undefined) | readonly T[], key: (item: T, index: number) => unknown, render: (item: T, index: number) => unknown }} Each
 */

/**
 * A keyed list. A row is kept while its key and item stay the same (the query
 * cache keeps unchanged items identical) and re-rendered when the item changes.
 * Rows are moved, not rebuilt, when the order changes.
 * @template T
 * @param {(() => readonly T[] | null | undefined) | readonly T[]} list
 * @param {(item: T, index: number) => unknown} key
 * @param {(item: T, index: number) => unknown} render
 * @returns {Each<T>}
 */
export const each = (list, key, render) => ({ [EACH]: true, list, key, render });

/**
 * Renders then or otherwise as cond turns true or false. The branch is built
 * again only when the condition flips, not each time its inputs change.
 * @param {() => unknown} cond
 * @param {() => unknown} then
 * @param {() => unknown} [otherwise]
 */
export function when(cond, then, otherwise) {
  const on = computed(() => !!cond());
  return () => (on() ? untrack(then) : otherwise ? untrack(otherwise) : null);
}

/** @type {WeakMap<TemplateStringsArray, Prepared>} */
const cache = new WeakMap();
const NAMED_HOLE = /([^\s"'<>/=]+)\s*=\s*(["']?)$/;

/**
 * @param {TemplateResult} result
 * @returns {Prepared}
 */
function prepare(result) {
  const hit = cache.get(result.strings);
  if (hit) return hit;
  const { strings } = result;
  /** @type {Part[]} */
  const parts = [];
  let out = '';
  let inTag = false;
  let quote = '';
  let comment = false;
  let closeQuote = '';
  for (let i = 0; i < strings.length; i++) {
    let s = strings[i];
    if (closeQuote) {
      if (s[0] !== closeQuote) throw new Error(`bind a whole attribute value: …${s.slice(0, 20)}`);
      s = s.slice(1);
      closeQuote = '';
    }
    for (let j = 0; j < s.length; j++) {
      const c = s[j];
      if (comment) {
        if (s.startsWith('-->', j)) (comment = false), (j += 2);
      } else if (quote) {
        if (c === quote) quote = '';
      } else if (inTag) {
        if (c === '"' || c === "'") quote = c;
        else if (c === '>') inTag = false;
      } else if (c === '<') {
        if (s.startsWith('<!--', j)) (comment = true), (j += 3);
        else if (/[a-zA-Z/]/.test(s[j + 1] ?? '')) inTag = true;
      }
    }
    if (i === strings.length - 1) {
      out += s;
      break;
    }
    if (comment) throw new Error('a template cannot bind inside a comment');
    if (!inTag) {
      out += `${s}<!--${MARK}${i}-->`;
      parts.push({ type: 'child', index: i, name: '' });
      continue;
    }
    const m = NAMED_HOLE.exec(s);
    if (!m) throw new Error(`a hole in a tag needs a name=: …${s.slice(-30)}`);
    if (m[2]) {
      quote = '';
      closeQuote = m[2];
    } else if (quote) throw new Error(`bind a whole attribute value: …${s.slice(-30)}`);
    const raw = m[1];
    const sigil = raw[0];
    /** @type {Part['type']} */
    const type =
      sigil === '@'
        ? 'event'
        : sigil === '.'
          ? 'prop'
          : sigil === '?'
            ? 'bool'
            : raw === 'ref'
              ? 'ref'
              : 'attr';
    const name = type === 'attr' || type === 'ref' ? raw : raw.slice(1);
    out += `${s.slice(0, m.index)}${ATTR_MARK}${i}=""`;
    parts.push({ type, index: i, name });
  }
  const template = document.createElement('template');
  template.innerHTML = result.svg ? `<svg>${out}</svg>` : out;
  const prepared = { template, parts };
  cache.set(result.strings, prepared);
  return prepared;
}

/**
 * Builds the DOM for a template and binds its holes in the current scope.
 * @param {TemplateResult} result
 * @returns {DocumentFragment}
 */
function instantiate(result) {
  const { template, parts } = prepare(result);
  let fragment = document.importNode(template.content, true);
  if (result.svg) {
    const inner = document.createDocumentFragment();
    inner.append(.../** @type {Element} */ (fragment.firstChild).childNodes);
    fragment = inner;
  }
  /** @type {Node[]} */
  const found = new Array(result.values.length);
  const walker = document.createTreeWalker(fragment, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_COMMENT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    if (n.nodeType === Node.COMMENT_NODE) {
      const data = /** @type {Comment} */ (n).data;
      if (data.startsWith(MARK)) found[Number(data.slice(MARK.length))] = n;
      continue;
    }
    const el = /** @type {Element} */ (n);
    for (const a of [...el.attributes])
      if (a.name.startsWith(ATTR_MARK)) {
        found[Number(a.name.slice(ATTR_MARK.length))] = el;
        el.removeAttribute(a.name);
      }
  }
  for (const part of parts) bind(part, found[part.index], result.values[part.index]);
  return fragment;
}

/**
 * @param {Part} part
 * @param {Node} node
 * @param {unknown} value
 */
function bind(part, node, value) {
  if (part.type === 'child') {
    childPart(/** @type {Comment} */ (node), value);
    return;
  }
  const el = /** @type {HTMLElement & Record<string, unknown>} */ (node);
  const { name } = part;
  switch (part.type) {
    case 'attr':
      reactive(value, (v) => setAttribute(el, name, v));
      break;
    case 'bool':
      reactive(value, (v) => el.toggleAttribute(name, !!v));
      break;
    case 'prop':
      // A component's function props are callbacks or render functions, so only
      // signals are reactive there; a native element has no such props.
      if (isSignal(value) || (typeof value === 'function' && !el.localName.includes('-')))
        effect(() => (el[name] = value()));
      else el[name] = value;
      break;
    case 'event':
      if (value) el.addEventListener(name, /** @type {EventListener} */ (value));
      break;
    case 'ref':
      if (isSignal(value) && 'set' in value)
        /** @type {{ set(v: unknown): void }} */ (value).set(el);
      else if (typeof value === 'function') value(el);
      break;
  }
}

/**
 * @param {unknown} value
 * @param {(v: unknown) => void} apply
 */
function reactive(value, apply) {
  if (typeof value === 'function') effect(() => apply(value()));
  else apply(value);
}

/**
 * Sets attributes on an element as a template's attribute holes would: class
 * and style take objects, and a function is reactive. Components use it for
 * their own element, which is their outer box.
 * @param {Element} el
 * @param {Record<string, unknown>} attrs
 */
export function attrs(el, attrs) {
  for (const [name, value] of Object.entries(attrs))
    reactive(value, (v) => setAttribute(/** @type {HTMLElement} */ (el), name, v));
}

/**
 * @param {HTMLElement} el
 * @param {string} name
 * @param {unknown} v
 */
function setAttribute(el, name, v) {
  if (name === 'class' && typeof v === 'object' && v !== null) v = classes(v);
  if (v == null || v === false || (name === 'class' && v === '')) {
    el.removeAttribute(name);
  } else if (name === 'style') {
    el.style.cssText =
      typeof v === 'object'
        ? Object.entries(v)
            .filter(([, x]) => x != null && x !== false)
            .map(([k, x]) => `${k}:${x}`)
            .join(';')
        : String(v);
  } else {
    el.setAttribute(name, v === true ? '' : String(v));
  }
}

/**
 * class={a: true, b: false} or ['a', cond && 'b'].
 * @param {object} v
 * @returns {string}
 */
const classes = (v) =>
  Array.isArray(v)
    ? v.filter(Boolean).join(' ')
    : Object.entries(v)
        .filter(([, on]) => on)
        .map(([k]) => k)
        .join(' ');

/**
 * Binds a child hole: everything between a start marker and end.
 * @param {Comment} end
 * @param {unknown} value
 */
function childPart(end, value) {
  const start = document.createComment('');
  /** @type {ParentNode} */ (end.parentNode).insertBefore(start, end);
  fill({ start, end }, value);
}

/**
 * @param {Range} range
 * @param {unknown} value
 */
function fill(range, value) {
  if (typeof value === 'function') {
    effect(() => {
      const v = value();
      untrack(() => fill(range, v));
    });
    return;
  }
  if (typeof value === 'object' && value !== null && EACH in value) {
    eachPart(range, /** @type {Each<unknown>} */ (value));
    return;
  }
  if (value == null || typeof value === 'boolean') {
    clear(range);
    return;
  }
  if (typeof value !== 'object') {
    const text = String(value);
    const only = range.start.nextSibling;
    if (only && only.nodeType === Node.TEXT_NODE && only.nextSibling === range.end) {
      if (/** @type {Text} */ (only).data !== text) /** @type {Text} */ (only).data = text;
    } else {
      clear(range);
      insert(range, document.createTextNode(text));
    }
    return;
  }
  clear(range);
  insert(range, toNode(value));
}

/**
 * @param {object} value
 * @returns {Node}
 */
function toNode(value) {
  if (isTemplate(value)) return instantiate(value);
  if (value instanceof Node) return value;
  if (Array.isArray(value)) {
    const fragment = document.createDocumentFragment();
    for (const item of value) {
      const end = document.createComment('');
      fragment.append(end);
      childPart(end, item);
    }
    return fragment;
  }
  return document.createTextNode(String(value));
}

/**
 * @param {Range} range
 * @param {Node} node
 */
function insert(range, node) {
  /** @type {ParentNode} */ (range.end.parentNode).insertBefore(node, range.end);
}

/** @param {Range} range */
function clear(range) {
  const parent = range.end.parentNode;
  if (!parent) return;
  while (range.start.nextSibling && range.start.nextSibling !== range.end)
    parent.removeChild(range.start.nextSibling);
}

/**
 * The nodes of a range, its markers included.
 * @param {Range} range
 * @returns {Node[]}
 */
function nodesOf(range) {
  /** @type {Node[]} */
  const nodes = [];
  for (let n = /** @type {Node | null} */ (range.start); n; n = n.nextSibling) {
    nodes.push(n);
    if (n === range.end) break;
  }
  return nodes;
}

/**
 * @typedef {Range & { item: unknown, dispose: () => void }} Row
 */

/**
 * @param {Range} range
 * @param {Each<unknown>} spec
 */
function eachPart(range, spec) {
  /** @type {Map<unknown, Row>} */
  let rows = new Map();
  const drop = (/** @type {Row} */ row) => {
    row.dispose();
    for (const n of nodesOf(row)) n.parentNode?.removeChild(n);
  };
  onCleanup(() => rows.forEach((row) => row.dispose()));
  effect(() => {
    const items = (typeof spec.list === 'function' ? spec.list() : spec.list) ?? [];
    untrack(() => {
      /** @type {Map<unknown, Row>} */
      const next = new Map();
      /** @type {Node} */
      let cursor = range.start;
      const parent = /** @type {ParentNode} */ (range.end.parentNode);
      items.forEach((item, index) => {
        const key = spec.key(item, index);
        if (next.has(key)) throw new Error(`each(): the key ${String(key)} is used twice`);
        let row = rows.get(key);
        if (row) {
          rows.delete(key);
          if (!Object.is(row.item, item)) {
            drop(row);
            row = undefined;
          }
        }
        row ??= createRow(item, index, spec.render);
        if (cursor.nextSibling !== row.start) {
          const before = cursor.nextSibling;
          for (const n of nodesOf(row)) parent.insertBefore(n, before);
        }
        cursor = row.end;
        next.set(key, row);
      });
      rows.forEach(drop);
      rows = next;
    });
  });
}

/**
 * @param {unknown} item
 * @param {number} index
 * @param {(item: any, index: number) => unknown} render
 * @returns {Row}
 */
function createRow(item, index, render) {
  const fragment = document.createDocumentFragment();
  const start = document.createComment('');
  const end = document.createComment('');
  fragment.append(start, end);
  return createRoot((dispose) => {
    fill({ start, end }, render(item, index));
    return { start, end, item, dispose };
  });
}

/**
 * Renders a value at the end of a container, in the current scope.
 * @param {unknown} value
 * @param {ParentNode} container
 */
export function render(value, container) {
  const end = document.createComment('');
  container.append(end);
  childPart(end, value);
}
