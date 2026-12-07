// @ts-check
// The base of every custom element. Components render into the light DOM, so
// the app's stylesheet, focus and forms work as they do anywhere else.
//
//   class UiCounter extends Component {
//     static props = { label: '', start: 0 };
//     setup() {
//       const n = signal(this.props.start.peek());
//       return html`<button @click=${() => n.update((v) => v + 1)}>
//         ${this.props.label}: ${n}</button>`;
//     }
//   }
//   define('ui-counter', UiCounter);
//
// Each prop is a signal on this.props, set through the element's property of
// the same name (any value) or its kebab-case attribute (a string, a number or
// a boolean, after its default's type). setup() runs once, when the element is
// first connected, and its effects end when it is removed for good.
//
// Children given to an element are its slots: this.slot() returns those
// without a slot attribute, this.slot('name') those with slot="name".
import { createRoot, signal } from './signals.js';
import { render } from './html.js';

/** @typedef {import('./signals.js').Signal<any>} AnySignal */

/** @param {string} s */
const kebab = (s) => s.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
/** @param {string} s */
const camel = (s) => s.replace(/-([a-z])/g, (_, c) => c.toUpperCase());

export class Component extends HTMLElement {
  /** @type {Record<string, unknown>} Each prop's name and default. */
  static props = {};

  static get observedAttributes() {
    return Object.keys(this.props).map(kebab);
  }

  /** @type {Record<string, AnySignal>} */
  props = {};
  /** @type {(() => void) | null} */
  #dispose = null;
  /** @type {Map<string, Node[]>} */
  #slots = new Map();

  constructor() {
    super();
    const self = /** @type {Record<string, unknown>} */ (/** @type {unknown} */ (this));
    const defaults = /** @type {typeof Component} */ (this.constructor).props;
    for (const [name, value] of Object.entries(defaults)) {
      this.props[name] = signal(value);
      // A property set before the element was defined shadows the accessor.
      if (Object.hasOwn(this, name)) {
        const own = self[name];
        delete self[name];
        self[name] = own;
      }
    }
  }

  /**
   * @param {string} attribute
   * @param {string | null} _old
   * @param {string | null} value
   */
  attributeChangedCallback(attribute, _old, value) {
    const name = camel(attribute);
    const fallback = /** @type {typeof Component} */ (this.constructor).props[name];
    const prop = this.props[name];
    if (!prop) return;
    if (typeof fallback === 'boolean') prop.set(value !== null);
    else if (typeof fallback === 'number') prop.set(value === null ? fallback : Number(value));
    else prop.set(value ?? fallback);
  }

  connectedCallback() {
    // A node added and removed within one task is connected no longer when its callback runs.
    if (this.#dispose || !this.isConnected) return;
    this.#slots = new Map();
    for (const node of [...this.childNodes]) {
      const name = node instanceof Element ? (node.getAttribute('slot') ?? '') : '';
      if (!this.#slots.has(name)) this.#slots.set(name, []);
      /** @type {Node[]} */ (this.#slots.get(name)).push(node);
      node.remove();
    }
    this.#dispose = createRoot((dispose) => {
      render(this.setup(), this);
      return dispose;
    });
  }

  disconnectedCallback() {
    // Moving an element disconnects and reconnects it at once; only an element
    // still out of the document a moment later is gone.
    queueMicrotask(() => {
      if (this.isConnected || !this.#dispose) return;
      this.#dispose();
      this.#dispose = null;
      this.replaceChildren(...[...this.#slots.values()].flat());
    });
  }

  /**
   * What the element renders. Runs once.
   * @returns {unknown}
   */
  setup() {
    return null;
  }

  /**
   * The children given for a slot.
   * @param {string} [name]
   * @returns {Node[]}
   */
  slot(name = '') {
    return this.#slots.get(name) ?? [];
  }

  /**
   * Whether a slot was given any content.
   * @param {string} [name]
   */
  hasSlot(name = '') {
    return (this.#slots.get(name) ?? []).some((n) =>
      n.nodeType === Node.TEXT_NODE ? !!n.textContent?.trim() : n.nodeType === Node.ELEMENT_NODE,
    );
  }

  /**
   * Dispatches an event with detail. Like a Vue emit it does not bubble, so a
   * popover closing inside a modal never reaches the modal's own close handler.
   * @param {string} name
   * @param {unknown} [detail]
   */
  emit(name, detail) {
    return this.dispatchEvent(new CustomEvent(name, { detail }));
  }
}

/**
 * Registers a component under tag, with a property for each prop. Defining the
 * same tag again does nothing, so a module may be imported from several places.
 * @param {string} tag
 * @param {typeof Component} cls
 */
export function define(tag, cls) {
  const known = customElements.get(tag);
  if (known) {
    if (known !== cls) console.warn(`<${tag}> is already defined by another component`);
    return;
  }
  for (const name of Object.keys(cls.props)) {
    if (Object.hasOwn(cls.prototype, name)) continue;
    Object.defineProperty(cls.prototype, name, {
      get() {
        return this.props[name].peek();
      },
      set(value) {
        this.props[name].set(value);
      },
    });
  }
  customElements.define(tag, cls);
}
