import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const CLIENT_JS = fs.readFileSync(path.join(REPO_ROOT, "src/Jellyfin.Plugin.Discover/Web/client.js"), "utf8");
const DHS_PATH = path.join(REPO_ROOT, "assets/discover-home-sections.js");
const DHS_JS = fs.existsSync(DHS_PATH) ? fs.readFileSync(DHS_PATH, "utf8") : null;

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
    toArray: () => [...set]
  };
}

function makeElement(tagName, ownerDocument) {
  const listeners = new Map();
  const children = [];
  const el = {
    tagName: tagName.toUpperCase(),
    ownerDocument,
    children,
    childNodes: children,
    parentNode: null,
    parentElement: null,
    dataset: {},
    style: {},
    attributes: {},
    className: "",
    id: "",
    type: "",
    value: "",
    checked: false,
    hidden: false,
    textContent: "",
    isConnected: true,
    classList: makeClassList(),
    get childElementCount() { return children.length; },
    setAttribute(k, v) {
      this.attributes[k] = String(v);
      if (k === "id") this.id = String(v);
      if (k === "type") this.type = String(v);
      if (k === "class") {
        this.className = String(v);
        this.classList = makeClassList(String(v).split(/\s+/).filter(Boolean));
      }
    },
    getAttribute(k) {
      if (k === "id" && this.id) return this.id;
      return Object.prototype.hasOwnProperty.call(this.attributes, k) ? this.attributes[k] : null;
    },
    removeAttribute(k) { delete this.attributes[k]; },
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, []);
      listeners.get(type).push(fn);
    },
    dispatchEvent(evt) {
      evt.target = evt.target || this;
      evt.preventDefault = evt.preventDefault || (() => {});
      for (const fn of listeners.get(evt.type) || []) fn(evt);
    },
    appendChild(child) {
      child.parentNode = this;
      child.parentElement = this;
      children.push(child);
      return child;
    },
    append(...nodes) { nodes.forEach((n) => this.appendChild(n)); },
    insertBefore(newNode, refNode) {
      newNode.parentNode = this;
      newNode.parentElement = this;
      const idx = refNode ? children.indexOf(refNode) : -1;
      if (idx >= 0) children.splice(idx, 0, newNode);
      else children.push(newNode);
      return newNode;
    },
    remove() {
      if (this.parentNode) {
        const i = this.parentNode.children.indexOf(this);
        if (i >= 0) this.parentNode.children.splice(i, 1);
        this.parentNode = null;
        this.parentElement = null;
      }
    },
    replaceChildren(...nodes) {
      children.length = 0;
      this.append(...nodes);
    },
    closest(selector) {
      let cur = this;
      while (cur) {
        if (matchesSimple(cur, selector)) return cur;
        cur = cur.parentElement;
      }
      return null;
    },
    querySelector(selector) {
      return this.querySelectorAll(selector)[0] || null;
    },
    querySelectorAll(selector) {
      const out = [];
      const walk = (node) => {
        for (const c of node.children || []) {
          if (matchesSimple(c, selector)) out.push(c);
          walk(c);
        }
      };
      walk(this);
      return out;
    },
    set innerHTML(html) {
      this._innerHTML = html;
      children.length = 0;
      // Parse minimal tag structure for checkbox tests
      const labelMatch = html.match(/<label[^>]*>([\s\S]*?)<\/label>/i);
      if (labelMatch) {
        const label = makeElement("label", ownerDocument);
        const lClass = labelMatch[0].match(/class="([^"]*)"/i);
        if (lClass) label.setAttribute("class", lClass[1]);
        const inputMatch = labelMatch[1].match(/<input([^>]*)\/?>/i);
        if (inputMatch) {
          const inp = makeElement("input", ownerDocument);
          const idM = inputMatch[1].match(/id="([^"]*)"/i);
          const typeM = inputMatch[1].match(/type="([^"]*)"/i);
          const isM = inputMatch[1].match(/is="([^"]*)"/i);
          if (idM) inp.setAttribute("id", idM[1]);
          if (typeM) inp.setAttribute("type", typeM[1]);
          if (isM) inp.setAttribute("is", isM[1]);
          label.appendChild(inp);
        }
        const spanMatch = labelMatch[1].match(/<span>([\s\S]*?)<\/span>/i);
        if (spanMatch) {
          const sp = makeElement("span", ownerDocument);
          sp.textContent = spanMatch[1];
          label.appendChild(sp);
        }
        this.appendChild(label);
      }
      const descMatch = html.match(/<div class="([^"]*fieldDescription[^"]*)">([\s\S]*?)<\/div>/i);
      if (descMatch) {
        const d = makeElement("div", ownerDocument);
        d.setAttribute("class", descMatch[1]);
        d.textContent = descMatch[2];
        this.appendChild(d);
      }
    },
    get innerHTML() { return this._innerHTML || ""; }
  };
  return el;
}

function matchesSimple(el, selector) {
  return selector.split(",").some((part) => {
    const s = part.trim();
    if (!s) return false;
    if (s === ".page.hide") return (el.classList.contains("page") || el.className.split(/\s+/).includes("page")) && (el.classList.contains("hide") || el.className.split(/\s+/).includes("hide"));
    if (s === "[data-role=\"page\"].hide") return el.getAttribute("data-role") === "page" && (el.classList.contains("hide") || el.className.split(/\s+/).includes("hide"));
    if (s.startsWith("#")) return el.id === s.slice(1);
    if (s.startsWith(".")) return el.classList.contains(s.slice(1)) || el.className.split(/\s+/).includes(s.slice(1));
    if (s === "select[id^=\"selectHomeSection\"]") return el.tagName === "SELECT" && el.id.startsWith("selectHomeSection");
    if (s.startsWith("[") && s.endsWith("]")) {
      const inner = s.slice(1, -1);
      const eq = inner.indexOf("=");
      if (eq >= 0) {
        const attr = inner.slice(0, eq);
        const val = inner.slice(eq + 1).replace(/^"|"$/g, "");
        return el.getAttribute(attr) === val;
      }
      return el.getAttribute(inner) !== null;
    }
    return el.tagName.toLowerCase() === s.toLowerCase();
  });
}

function buildSandbox({
  hash = "#/home",
  localStorageInit = {},
  apiUserId = "u1",
  publicConfig = { configured: true, hideFavoritesLink: false },
  serverDisplayPrefsByUser = {}
} = {}) {
  const store = new Map(Object.entries(localStorageInit));
  const localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k)
  };

  const doc = {
    documentElement: null,
    head: null,
    body: null,
    addEventListener: () => {},
    createElement: (tag) => makeElement(tag, doc),
    getElementById: (id) => doc.documentElement.querySelector("#" + id),
    querySelector: (sel) => doc.documentElement.querySelector(sel),
    querySelectorAll: (sel) => doc.documentElement.querySelectorAll(sel)
  };
  doc.documentElement = makeElement("html", doc);
  doc.head = makeElement("head", doc);
  doc.body = makeElement("body", doc);
  doc.documentElement.append(doc.head, doc.body);

  const prefsCalls = [];
  let currentUserId = apiUserId;

  const ApiClient = {
    getCurrentUserId: () => currentUserId,
    accessToken: () => (currentUserId ? "tok-" + currentUserId : null),
    getUrl: (pathStr, params) => {
      const qs = params ? "?" + new URLSearchParams(params).toString() : "";
      return "http://localhost:8096/" + pathStr + qs;
    },
    updateDisplayPreferences(id, obj, uid, clientApp) {
      prefsCalls.push({ kind: "ApiClient.updateDisplayPreferences", id, uid, obj: JSON.parse(JSON.stringify(obj)) });
      const cur = serverDisplayPrefsByUser[uid] || { Id: id, CustomPrefs: {} };
      serverDisplayPrefsByUser[uid] = JSON.parse(JSON.stringify(obj));
      return Promise.resolve();
    }
  };

  const fetchCalls = [];
  async function fetchMock(url, opts = {}) {
    const method = (opts.method || "GET").toUpperCase();
    fetchCalls.push({ url, method, body: opts.body });
    if (url.includes("Discover/public-config")) {
      return { ok: true, json: async () => publicConfig };
    }
    if (url.includes("Discover/curated")) {
      return { ok: true, json: async () => ({ shelves: [] }) };
    }
    if (url.includes("DisplayPreferences/usersettings")) {
      const parsed = new URL(url);
      const uid = parsed.searchParams.get("userId") || currentUserId;
      if (method === "GET") {
        const data = serverDisplayPrefsByUser[uid] || { Id: "usersettings", CustomPrefs: {} };
        return { ok: true, json: async () => JSON.parse(JSON.stringify(data)) };
      }
      if (method === "POST") {
        const body = JSON.parse(opts.body);
        serverDisplayPrefsByUser[uid] = body;
        prefsCalls.push({ kind: "fetch.POST", uid, body });
        return { ok: true, json: async () => ({}) };
      }
    }
    return { ok: false, json: async () => ({}) };
  }

  const windowObj = {
    location: { hash },
    history: { pushState: () => {}, replaceState: () => {} },
    localStorage,
    ApiClient,
    addEventListener: () => {},
    scrollTo: () => {},
    matchMedia: () => ({ matches: false })
  };

  const timers = [];
  const context = vm.createContext({
    window: windowObj,
    document: doc,
    localStorage,
    fetch: fetchMock,
    URL,
    URLSearchParams,
    CSS: { escape: (s) => s },
    MutationObserver: class { observe() {} },
    IntersectionObserver: undefined,
    requestAnimationFrame: (fn) => fn(),
    setTimeout: (fn, ms) => {
      const t = { fn, ms, cleared: false };
      timers.push(t);
      return t;
    },
    clearTimeout: (t) => { if (t) t.cleared = true; },
    console
  });
  windowObj.window = windowObj;

  return {
    context,
    window: windowObj,
    document: doc,
    localStorage,
    store,
    prefsCalls,
    fetchCalls,
    timers,
    setUserId: (uid) => { currentUserId = uid; },
    mountHomePrefsForm() {
      const form = doc.createElement("form");
      const latestSection = doc.createElement("div");
      latestSection.setAttribute("class", "verticalSection verticalSection-extrabottompadding");
      const latestLabel = doc.createElement("label");
      latestLabel.setAttribute("class", "checkboxContainer");
      const latestInp = doc.createElement("input");
      latestInp.setAttribute("class", "chkHidePlayedFromLatest");
      latestInp.setAttribute("type", "checkbox");
      latestLabel.appendChild(latestInp);
      latestSection.appendChild(latestLabel);
      form.appendChild(latestSection);

      for (let i = 1; i <= 10; i++) {
        const wrap = doc.createElement("div");
        wrap.setAttribute("class", "selectContainer");
        const sel = doc.createElement("select");
        sel.setAttribute("id", "selectHomeSection" + i);
        const noneOpt = doc.createElement("option");
        noneOpt.value = "none";
        sel.appendChild(noneOpt);
        sel.value = "none";
        wrap.appendChild(sel);
        form.appendChild(wrap);
      }
      doc.body.replaceChildren(form);
      return form;
    },
    async flushTimersAndMicrotasks() {
      for (let pass = 0; pass < 4; pass++) {
        await Promise.resolve();
        await new Promise((r) => setTimeout(r, 0));
        for (const t of timers.splice(0)) {
          if (!t.cleared) t.fn();
        }
        await new Promise((r) => setTimeout(r, 0));
      }
    }
  };
}

for (const [label, code] of [["client.js", CLIENT_JS], ...(DHS_JS ? [["discover-home-sections.js", DHS_JS]] : [])]) {
  test(`${label}: synchronous boot mirror toggles html.jf-discover-hide-favs before ApiClient loads`, async () => {
    const sb = buildSandbox({
      apiUserId: null,
      localStorageInit: {
        jellyfin_credentials: JSON.stringify({
          Servers: [
            { Id: "s1", UserId: "u_old", DateLastAccessed: 100 },
            { Id: "s2", UserId: "u_cur", DateLastAccessed: 200 }
          ]
        }),
        "jf-discover-hide-favs:u_cur": "true",
        "jf-discover-hide-favs:u_old": "false"
      }
    });
    vm.runInContext(code, sb.context);
    assert.equal(sb.document.documentElement.classList.contains("jf-discover-hide-favs"), true);
    assert.ok(sb.document.getElementById(label === "client.js" ? "jf-discover-plugin-styles" : "jf-discover-home-styles"));
  });

  test(`${label}: user explicit jfHideFavorites=false overrides server hideFavoritesLink=true`, async () => {
    const sb = buildSandbox({
      apiUserId: "u1",
      publicConfig: { configured: true, hideFavoritesLink: true },
      serverDisplayPrefsByUser: {
        u1: { Id: "usersettings", CustomPrefs: { jfHideFavorites: "false" } }
      }
    });
    vm.runInContext(code, sb.context);
    await sb.flushTimersAndMicrotasks();
    assert.equal(sb.document.documentElement.classList.contains("jf-discover-hide-favs"), false);
    assert.equal(sb.localStorage.getItem("jf-discover-hide-favs:u1"), "false");
  });

  test(`${label}: falls back to server hideFavoritesLink=true when user has no override`, async () => {
    const sb = buildSandbox({
      apiUserId: "u1",
      publicConfig: { configured: true, hideFavoritesLink: true },
      serverDisplayPrefsByUser: {
        u1: { Id: "usersettings", CustomPrefs: {} }
      }
    });
    vm.runInContext(code, sb.context);
    await sb.flushTimersAndMicrotasks();
    assert.equal(sb.document.documentElement.classList.contains("jf-discover-hide-favs"), true);
    assert.equal(sb.localStorage.getItem("jf-discover-hide-favs:u1"), "true");
  });

  test(`${label}: injects single native emby-checkbox on #/mypreferenceshome and persists on Save`, async () => {
    const sb = buildSandbox({
      hash: "#/mypreferenceshome",
      apiUserId: "u1",
      publicConfig: { configured: true, hideFavoritesLink: false },
      serverDisplayPrefsByUser: {
        u1: { Id: "usersettings", CustomPrefs: {} }
      }
    });
    const form = sb.mountHomePrefsForm();
    vm.runInContext(code, sb.context);
    await sb.flushTimersAndMicrotasks();

    const inputs = form.querySelectorAll("#jfHideFavorites");
    assert.equal(inputs.length, 1);
    assert.equal(inputs[0].getAttribute("is"), "emby-checkbox");
    assert.equal(inputs[0].checked, false);

    // User checks it and submits form
    inputs[0].checked = true;
    inputs[0].dispatchEvent({ type: "change" });
    form.dispatchEvent({ type: "submit" });

    assert.equal(sb.document.documentElement.classList.contains("jf-discover-hide-favs"), true);
    assert.equal(sb.localStorage.getItem("jf-discover-hide-favs:u1"), "true");

    await sb.flushTimersAndMicrotasks();
    assert.equal(sb.context.window.ApiClient ? undefined : undefined, undefined);
    const saved = sb.prefsCalls.find((c) => c.kind === "fetch.POST");
    assert.ok(saved, "Expected DisplayPreferences/usersettings POST");
    assert.equal(saved.body.CustomPrefs.jfHideFavorites, "true");
  });
}

if (DHS_JS) test("Both scripts loaded together (discover-home-sections.js then client.js) do not duplicate checkbox or drop save", async () => {
  const sb = buildSandbox({
    hash: "#/mypreferenceshome",
    apiUserId: "u1",
    publicConfig: { configured: true, hideFavoritesLink: true },
    serverDisplayPrefsByUser: {
      u1: { Id: "usersettings", CustomPrefs: { jfHideFavorites: "true" } }
    }
  });
  const form = sb.mountHomePrefsForm();
  vm.runInContext(DHS_JS, sb.context);
  vm.runInContext(CLIENT_JS, sb.context);
  await sb.flushTimersAndMicrotasks();

  const inputs = form.querySelectorAll("#jfHideFavorites");
  assert.equal(inputs.length, 1);
  assert.equal(inputs[0].checked, true);

  inputs[0].checked = false;
  inputs[0].dispatchEvent({ type: "change" });
  form.dispatchEvent({ type: "submit" });
  await sb.flushTimersAndMicrotasks();

  assert.equal(sb.document.documentElement.classList.contains("jf-discover-hide-favs"), false);
  const saved = sb.prefsCalls.filter((c) => c.kind === "fetch.POST").pop();
  assert.ok(saved);
  assert.equal(saved.body.CustomPrefs.jfHideFavorites, "false");
});

test("client.js: admin disabling hideFavoritesLink updates user with no server override even if localStorage cached true", async () => {
  const sb = buildSandbox({
    apiUserId: "u1",
    localStorageInit: {
      jellyfin_credentials: JSON.stringify({ Servers: [{ Id: "s1", UserId: "u1", DateLastAccessed: 100 }] }),
      "jf-discover-hide-favs:u1": "true"
    },
    publicConfig: { configured: true, hideFavoritesLink: false },
    serverDisplayPrefsByUser: {
      u1: { Id: "usersettings", CustomPrefs: {} }
    }
  });
  vm.runInContext(CLIENT_JS, sb.context);
  assert.equal(sb.document.documentElement.classList.contains("jf-discover-hide-favs"), true);
  await sb.flushTimersAndMicrotasks();
  assert.equal(sb.document.documentElement.classList.contains("jf-discover-hide-favs"), false);
  assert.equal(sb.localStorage.getItem("jf-discover-hide-favs:u1"), "false");
});

test("client.js: admin editing another user (?userId=u2) does not flip active u1 header class", async () => {
  const sb = buildSandbox({
    hash: "#/mypreferenceshome?userId=u2",
    apiUserId: "u1",
    publicConfig: { configured: true, hideFavoritesLink: false },
    serverDisplayPrefsByUser: {
      u1: { Id: "usersettings", CustomPrefs: { jfHideFavorites: "false" } },
      u2: { Id: "usersettings", CustomPrefs: { jfHideFavorites: "true" } }
    }
  });
  const form = sb.mountHomePrefsForm();
  vm.runInContext(CLIENT_JS, sb.context);
  await sb.flushTimersAndMicrotasks();

  const cb = form.querySelector("#jfHideFavorites");
  assert.ok(cb);
  assert.equal(cb.checked, true);
  assert.equal(sb.document.documentElement.classList.contains("jf-discover-hide-favs"), false);

  cb.checked = false;
  cb.dispatchEvent({ type: "change" });
  form.dispatchEvent({ type: "submit" });
  await sb.flushTimersAndMicrotasks();

  assert.equal(sb.localStorage.getItem("jf-discover-hide-favs:u2"), "false");
  assert.equal(sb.document.documentElement.classList.contains("jf-discover-hide-favs"), false);
  const saved = sb.prefsCalls.find((c) => c.kind === "fetch.POST" && c.uid === "u2");
  assert.ok(saved);
  assert.equal(saved.body.CustomPrefs.jfHideFavorites, "false");
});

test("client.js: ApiClient.updateDisplayPreferences preserves jfHideFavorites and discoverHomeSections when stale cache writes", async () => {
  const serverPrefs = {
    u1: { Id: "usersettings", CustomPrefs: {} }
  };
  const sb = buildSandbox({
    hash: "#/mypreferenceshome",
    apiUserId: "u1",
    publicConfig: { configured: true, hideFavoritesLink: false },
    serverDisplayPrefsByUser: serverPrefs
  });
  const form = sb.mountHomePrefsForm();
  vm.runInContext(CLIENT_JS, sb.context);
  await sb.flushTimersAndMicrotasks();

  const cb = form.querySelector("#jfHideFavorites");
  cb.checked = true;
  cb.dispatchEvent({ type: "change" });
  form.dispatchEvent({ type: "submit" });

  // Simulate Jellyfin userSettings calling updateDisplayPreferences with stale cached CustomPrefs AFTER submit
  await sb.window.ApiClient.updateDisplayPreferences("usersettings", { Id: "usersettings", CustomPrefs: { homesection0: "resume" } }, "u1", "emby");
  assert.equal(serverPrefs.u1.CustomPrefs.jfHideFavorites, "true");
});

test("client.js: delayed ApiClient initialization still syncs hideFavorites without DOM mutation", async () => {
  const sb = buildSandbox({
    apiUserId: null,
    publicConfig: { configured: true, hideFavoritesLink: true },
    serverDisplayPrefsByUser: {
      u1: { Id: "usersettings", CustomPrefs: {} }
    }
  });
  vm.runInContext(CLIENT_JS, sb.context);
  assert.equal(sb.document.documentElement.classList.contains("jf-discover-hide-favs"), false);

  // Simulate ApiClient authenticating later without triggering MutationObserver or hashchange
  sb.setUserId("u1");
  await sb.flushTimersAndMicrotasks();
  assert.equal(sb.document.documentElement.classList.contains("jf-discover-hide-favs"), true);
  assert.equal(sb.localStorage.getItem("jf-discover-hide-favs:u1"), "true");
});

test("client.js: fast uncheck and Save is not reverted by pending 750ms reapplyAfterLoad timer", async () => {
  const sb = buildSandbox({
    hash: "#/mypreferenceshome",
    apiUserId: "u1",
    publicConfig: { configured: true, hideFavoritesLink: true },
    serverDisplayPrefsByUser: {
      u1: { Id: "usersettings", CustomPrefs: { jfHideFavorites: "true" } }
    }
  });
  const form = sb.mountHomePrefsForm();
  vm.runInContext(CLIENT_JS, sb.context);

  // Flush only the immediate promise microtasks (before 250ms/750ms reapplyAfterLoad timers fire)
  await new Promise((r) => setTimeout(r, 5));

  const cb = form.querySelector("#jfHideFavorites");
  assert.equal(cb.checked, true);

  // User unchecks and submits BEFORE the 250ms / 750ms timers fire
  cb.checked = false;
  cb.dispatchEvent({ type: "change" });
  form.dispatchEvent({ type: "submit" });

  // Now let all timers (including the 250ms / 750ms reapplyAfterLoad timers) run
  await sb.flushTimersAndMicrotasks();
  assert.equal(cb.checked, false, "checkbox must stay unchecked after Save even when older reapplyAfterLoad timers elapse");
});
