import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const CLIENT_JS = fs.readFileSync(path.join(REPO_ROOT, "src/Jellyfin.Plugin.Discover/Web/client.js"), "utf8");

function makeClassList(initial = []) {
  const set = new Set(initial);
  return {
    add: (...cls) => cls.forEach((c) => set.add(c)),
    remove: (...cls) => cls.forEach((c) => set.delete(c)),
    toggle: (c, force) => {
      if (force === undefined) {
        if (set.has(c)) { set.delete(c); return false; }
        set.add(c); return true;
      }
      if (force) set.add(c); else set.delete(c);
      return Boolean(force);
    },
    contains: (c) => set.has(c),
    toArray: () => Array.from(set),
  };
}

function makeEl(tag, opts = {}) {
  const attrs = new Map(Object.entries(opts.attrs || {}));
  const listeners = new Map();
  const el = {
    tagName: tag.toUpperCase(),
    id: opts.id || "",
    value: opts.value || "",
    type: opts.type || "",
    checked: Boolean(opts.checked),
    hidden: false,
    textContent: opts.textContent || "",
    style: {},
    dataset: {},
    classList: makeClassList(opts.classes || []),
    children: [],
    parentNode: null,
    get className() { return el.classList.toArray().join(" "); },
    set className(v) {
      el.classList = makeClassList(String(v || "").split(/\s+/).filter(Boolean));
    },
    get previousElementSibling() {
      if (!el.parentNode) return null;
      const idx = el.parentNode.children.indexOf(el);
      return idx > 0 ? el.parentNode.children[idx - 1] : null;
    },
    get nextElementSibling() {
      if (!el.parentNode) return null;
      const idx = el.parentNode.children.indexOf(el);
      return idx >= 0 && idx + 1 < el.parentNode.children.length ? el.parentNode.children[idx + 1] : null;
    },
    get childElementCount() { return el.children.length; },
    getAttribute: (k) => (attrs.has(k) ? attrs.get(k) : null),
    setAttribute: (k, v) => attrs.set(k, String(v)),
    removeAttribute: (k) => attrs.delete(k),
    hasAttribute: (k) => attrs.has(k),
    appendChild(child) {
      if (child.parentNode) child.parentNode.removeChild(child);
      child.parentNode = el;
      el.children.push(child);
      return child;
    },
    append(...nodes) {
      for (const n of nodes) {
        if (typeof n !== "string") el.appendChild(n);
      }
    },
    removeChild(child) {
      const idx = el.children.indexOf(child);
      if (idx >= 0) el.children.splice(idx, 1);
      child.parentNode = null;
      return child;
    },
    remove() {
      if (el.parentNode) el.parentNode.removeChild(el);
    },
    insertBefore(newNode, refNode) {
      if (newNode.parentNode) newNode.parentNode.removeChild(newNode);
      newNode.parentNode = el;
      if (!refNode) {
        el.children.push(newNode);
        return newNode;
      }
      const idx = el.children.indexOf(refNode);
      if (idx < 0) el.children.push(newNode);
      else el.children.splice(idx, 0, newNode);
      return newNode;
    },
    cloneNode() {
      const copy = makeEl(tag, { classes: el.classList.toArray() });
      for (const [k, v] of attrs.entries()) copy.setAttribute(k, v);
      return copy;
    },
    addEventListener(type, fn, capture = false) {
      const key = type + (capture ? ":cap" : "");
      if (!listeners.has(key)) listeners.set(key, []);
      listeners.get(key).push(fn);
    },
    dispatchEvent(evt) {
      evt.target = evt.target || el;
      evt.preventDefault = evt.preventDefault || (() => { evt.defaultPrevented = true; });
      evt.stopPropagation = evt.stopPropagation || (() => { evt._stopped = true; });
      const chain = [];
      let cur = el;
      while (cur) { chain.unshift(cur); cur = cur.parentNode; }
      for (const node of chain) {
        for (const fn of (node._listeners?.get(evt.type + ":cap") || [])) fn(evt);
        if (evt._stopped) return !evt.defaultPrevented;
      }
      for (let i = chain.length - 1; i >= 0; i--) {
        for (const fn of (chain[i]._listeners?.get(evt.type) || [])) fn(evt);
        if (evt._stopped) return !evt.defaultPrevented;
      }
      return !evt.defaultPrevented;
    },
    _listeners: listeners,
    matches(sel) {
      return sel.split(",").map((s) => s.trim()).some((part) => {
        if (part.startsWith("#")) return el.id === part.slice(1);
        if (part.startsWith("[")) {
          const m = /^\[([^=\]]+)(?:="([^"]*)")?\]$/.exec(part);
          if (!m) return false;
          if (m[2] !== undefined) return el.getAttribute(m[1]) === m[2];
          return el.hasAttribute(m[1]);
        }
        if (part.startsWith("select[id^=\"selectHomeSection\"]")) {
          return el.tagName === "SELECT" && el.id.startsWith("selectHomeSection");
        }
        if (part === "form") return el.tagName === "FORM";
        if (part === "a, button" || part === "a") return el.tagName === "A";
        if (part === "button") return el.tagName === "BUTTON";
        if (part === "a.MuiButton-root:not(:first-child)") {
          return el.tagName === "A" && el.classList.contains("MuiButton-root") && el.parentNode?.children[0] !== el;
        }
        if (part === "a.MuiButton-root") return el.tagName === "A" && el.classList.contains("MuiButton-root");
        const dotClasses = part.match(/\.[A-Za-z0-9_-]+/g);
        if (dotClasses) return dotClasses.every((c) => el.classList.contains(c.slice(1)));
        return false;
      });
    },
    closest(sel) {
      let cur = el;
      while (cur) {
        if (cur.matches(sel)) return cur;
        cur = cur.parentNode;
      }
      return null;
    },
    querySelectorAll(sel) {
      const out = [];
      const walk = (node) => {
        for (const c of node.children) {
          if (c.matches(sel)) out.push(c);
          walk(c);
        }
      };
      walk(el);
      return out;
    },
    querySelector(sel) {
      return el.querySelectorAll(sel)[0] || null;
    },
    set innerHTML(html) {
      el.children = [];
      if (html.includes("btnViewItemUp")) {
        const up = makeEl("button", { classes: ["btnViewItemUp", "btnViewItemMove", "autoSize"] });
        const down = makeEl("button", { classes: ["btnViewItemDown", "btnViewItemMove", "autoSize"] });
        const body = makeEl("div", { classes: ["listItemBody"], textContent: "Discover" });
        el.append(body, up, down);
      } else if (html.includes("jfHideFavorites")) {
        const inp = makeEl("input", { id: "jfHideFavorites", type: "checkbox" });
        el.append(inp);
      }
    },
    get innerHTML() { return ""; },
  };
  return el;
}

function createEnv({ hash = "#/mypreferenceshome", initialStorage = {}, serverPrefs = {} } = {}) {
  const storage = new Map(Object.entries(initialStorage));
  const localStorage = {
    getItem: (k) => (storage.has(k) ? storage.get(k) : null),
    setItem: (k, v) => storage.set(k, String(v)),
    removeItem: (k) => storage.delete(k),
  };

  const muiStack = makeEl("div", { classes: ["MuiStack-root"] });
  const brandLink = makeEl("a", { classes: ["MuiButton-root"], textContent: "koltensserver", attrs: { href: "#/home" } });
  const moviesLink = makeEl("a", { classes: ["MuiButton-root"], textContent: "Movies", attrs: { href: "#/movies" } });
  const showsLink = makeEl("a", { classes: ["MuiButton-root"], textContent: "Shows", attrs: { href: "#/tv" } });
  muiStack.append(brandLink, moviesLink, showsLink);

  const page = makeEl("div", { classes: ["page"] });
  const form = makeEl("form");
  const sel1 = makeEl("select", { id: "selectHomeSection1", value: "smalllibrarytiles" });
  sel1.options = [];
  const viewOrderList = makeEl("div", { classes: ["paperList", "viewOrderList"] });
  const rowMovies = makeEl("div", { classes: ["listItem", "viewItem"], textContent: "Movies", attrs: { "data-viewid": "lib-movies" } });
  const rowShows = makeEl("div", { classes: ["listItem", "viewItem"], textContent: "Shows", attrs: { "data-viewid": "lib-shows" } });
  viewOrderList.append(rowMovies, rowShows);
  form.append(sel1, viewOrderList);
  page.append(form);

  const rootDoc = makeEl("html");
  const head = makeEl("head");
  const body = makeEl("body");
  body.append(muiStack, page);
  rootDoc.append(head, body);

  const savedCalls = [];
  const ApiClient = {
    getCurrentUserId: () => "u1",
    accessToken: () => "tok",
    getUrl: (p) => "http://localhost:8096/" + p,
    updateDisplayPreferences: (id, obj, uid, app) => {
      savedCalls.push({ id, customPrefs: { ...(obj.CustomPrefs || {}) }, uid, app });
      return Promise.resolve();
    },
  };

  const windowObj = {
    location: { hash, pathname: "/", href: "http://localhost:8096/" + hash },
    history: { pushState() {}, replaceState() {} },
    localStorage,
    ApiClient,
    addEventListener() {},
    scrollTo() {},
    requestAnimationFrame: (fn) => setTimeout(fn, 0),
    MutationObserver: class { observe() {} disconnect() {} },
    document: {
      documentElement: rootDoc,
      head,
      body,
      createElement: (tag) => makeEl(tag),
      getElementById: (id) => rootDoc.querySelector("#" + id),
      querySelector: (sel) => {
        if (sel.includes("MuiAppBar-root")) return muiStack;
        if (sel.includes(".headerTabs")) return null;
        return rootDoc.querySelector(sel);
      },
      querySelectorAll: (sel) => {
        if (sel === ".page, [data-role=\"page\"]") return [page];
        return rootDoc.querySelectorAll(sel);
      },
      addEventListener() {},
    },
    fetch: async (url) => {
      if (url.includes("DisplayPreferences/usersettings")) {
        return { ok: true, json: async () => ({ CustomPrefs: { ...serverPrefs } }) };
      }
      if (url.includes("/Discover/meta")) {
        return { ok: true, json: async () => ({ configured: true, hideFavoritesLink: false, curatedShelves: [] }) };
      }
      return { ok: true, json: async () => ({}) };
    },
    setTimeout,
    clearTimeout,
  };
  windowObj.window = windowObj;
  windowObj.globalThis = windowObj;

  const ctx = vm.createContext({
    ...windowObj,
    console,
    URLSearchParams,
    Date,
    Promise,
    JSON,
    Array,
    Object,
    Set,
    Map,
    Number,
    String,
    Boolean,
    Math,
  });
  vm.runInContext(CLIENT_JS, ctx);

  return { muiStack, viewOrderList, form, localStorage, ApiClient, savedCalls };
}

test("Discover row injects into Library Order without .viewItem and reorders via Up/Down + Save", async () => {
  const { muiStack, viewOrderList, form, localStorage, ApiClient, savedCalls } = createEnv();
  await new Promise((r) => setTimeout(r, 40));

  assert.equal(viewOrderList.querySelectorAll(".viewItem").length, 2);
  assert.equal(viewOrderList.children.length, 3);
  const discoverRow = viewOrderList.querySelector("[data-jf-discover-order-item=\"1\"]");
  assert.ok(discoverRow, "Discover row injected into .viewOrderList");
  assert.equal(viewOrderList.children.indexOf(discoverRow), 0);

  assert.deepEqual(muiStack.children.map((n) => n.textContent), ["koltensserver", "Discover", "Movies", "Shows"]);

  const downBtn = discoverRow.querySelector(".btnViewItemDown");
  downBtn.dispatchEvent({ type: "click" });
  assert.equal(viewOrderList.children.indexOf(discoverRow), 1);
  downBtn.dispatchEvent({ type: "click" });
  assert.equal(viewOrderList.children.indexOf(discoverRow), 2);

  const upBtn = discoverRow.querySelector(".btnViewItemUp");
  upBtn.dispatchEvent({ type: "click" });
  assert.equal(viewOrderList.children.indexOf(discoverRow), 1);

  form.dispatchEvent({ type: "submit" });
  assert.equal(localStorage.getItem("u1-jfDiscoverNavOrder"), "1");
  assert.deepEqual(muiStack.children.map((n) => n.textContent), ["koltensserver", "Movies", "Discover", "Shows"]);

  await ApiClient.updateDisplayPreferences("usersettings", { CustomPrefs: {} }, "u1", "emby");
  assert.equal(savedCalls.length, 1);
  assert.equal(savedCalls[0].customPrefs.jfDiscoverNavOrder, "1");
});

test("Booting with saved localStorage jfDiscoverNavOrder=2 places Discover after Shows immediately", async () => {
  const { muiStack } = createEnv({
    hash: "#/home",
    initialStorage: { "u1-jfDiscoverNavOrder": "2" },
  });
  assert.deepEqual(muiStack.children.map((n) => n.textContent), ["koltensserver", "Movies", "Shows", "Discover"]);
});

test("Positioning Discover at the end (index >= libLinks.length) is idempotent and never triggers an infinite MutationObserver loop", async () => {
  const { muiStack } = createEnv({
    hash: "#/home",
    initialStorage: { "u1-jfDiscoverNavOrder": "2" },
  });
  let insertCount = 0;
  const origInsert = muiStack.insertBefore.bind(muiStack);
  muiStack.insertBefore = (newNode, refNode) => {
    insertCount++;
    assert.ok(insertCount < 10, "Infinite insertBefore loop detected!");
    return origInsert(newNode, refNode);
  };
  // Re-trigger positioning via a second boot simulation or synthetic check
  assert.deepEqual(muiStack.children.map((n) => n.textContent), ["koltensserver", "Movies", "Shows", "Discover"]);
  // Calling insertBefore with Discover already after Shows must not happen when ensureNavEntries runs again
  const env2 = createEnv({
    hash: "#/mypreferenceshome",
    initialStorage: { "u1-jfDiscoverNavOrder": "2" },
  });
  let moves = 0;
  const orig2 = env2.muiStack.insertBefore.bind(env2.muiStack);
  env2.muiStack.insertBefore = (a, b) => { moves++; return orig2(a, b); };
  await new Promise((r) => setTimeout(r, 40));
  env2.form.dispatchEvent({ type: "submit" });
  assert.equal(moves, 0, "Expected zero redundant DOM moves when Discover is already at index 2");
});
