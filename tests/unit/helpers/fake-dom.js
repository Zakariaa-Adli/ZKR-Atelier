// Minimal DOM stand-in for unit-testing modules that only create elements and
// set textContent. It intentionally has no innerHTML support: tests assert
// that production code never uses innerHTML for user-controlled values.

class FakeClassList {
  constructor() { this.items = new Set(); }
  add(...names) { names.forEach(n => this.items.add(n)); }
  remove(...names) { names.forEach(n => this.items.delete(n)); }
  contains(name) { return this.items.has(name); }
  toggle(name, force) {
    const on = force === undefined ? !this.items.has(name) : !!force;
    if (on) this.items.add(name); else this.items.delete(name);
    return on;
  }
}

export class FakeElement {
  constructor(tagName = 'div', id = '') {
    this.tagName = tagName.toUpperCase();
    this.id = id;
    this.className = '';
    this._text = '';
    this.children = [];
    this.dataset = {};
    this.classList = new FakeClassList();
    this.attributes = {};
    this.listeners = {};
    this.innerHTMLWrites = 0;
    this.parent = null;
  }
  get textContent() {
    return this._text + this.children.map(c => c.textContent).join('');
  }
  set textContent(v) { this._text = String(v); this.children = []; }
  get innerHTML() { return this._text; }
  set innerHTML(v) { this.innerHTMLWrites++; this._text = String(v); this.children = []; }
  appendChild(el) { el.parent = this; this.children.push(el); return el; }
  replaceChildren(...els) { this.children = []; els.forEach(el => this.appendChild(el)); }
  setAttribute(name, value) { this.attributes[name] = String(value); }
  addEventListener(type, fn) { (this.listeners[type] ||= []).push(fn); }
  querySelector(selector) {
    const match = /^\[data-f="(.+)"\]$/.exec(selector);
    for (const child of this.children) {
      if (match && child.dataset.f === match[1]) return child;
      if (!match && child.tagName.toLowerCase() === selector.toLowerCase()) return child;
      const nested = child.querySelector(selector);
      if (nested) return nested;
    }
    return null;
  }
  querySelectorAll(selector) {
    const out = [];
    for (const child of this.children) {
      if (child.tagName.toLowerCase() === selector.toLowerCase()) out.push(child);
      out.push(...child.querySelectorAll(selector));
    }
    return out;
  }
  click() { (this.listeners.click || []).forEach(fn => fn({ target: this })); }
}

export function createFakeDom(ids = []) {
  const registry = new Map();
  ids.forEach(id => registry.set(id, new FakeElement('div', id)));
  const app = new FakeElement('div');
  app.className = 'app';
  const documentStub = {
    getElementById: (id) => registry.get(id) || null,
    createElement: (tag) => new FakeElement(tag),
    querySelector: (sel) => (sel === '.app' ? app : null),
    querySelectorAll: () => [],
    body: new FakeElement('body'),
    documentElement: { style: { setProperty() {} }, dir: 'ltr' },
  };
  const windowStub = {
    dispatchEvent() {},
    requestAnimationFrame() { return 0; },
    setTimeout,
    clearTimeout,
    location: { search: '' },
  };
  globalThis.document = documentStub;
  globalThis.window = windowStub;
  return { document: documentStub, window: windowStub, get: (id) => registry.get(id), app };
}

export function resetFakeDom() {
  delete globalThis.document;
  delete globalThis.window;
}
