(() => {
  if (window.__jfDiscoverPluginLoaded) return;
  window.__jfDiscoverPluginLoaded = true;
  const manageHomeSections = !window.__jfDiscoverHomeSectionsLoaded;
  window.__jfDiscoverHomeSectionsLoaded = true;

  const ROUTE_HASH = '#/discover';
  const PAGE_ID = 'jf-discover-page';
  const NAV_ATTR = 'data-jf-discover-nav';

  const SHELF_PLAN = [
    { type: 'movie', shelf: 'acclaimed', title: 'Top Rated Movies' },
    { type: 'tv', shelf: 'acclaimed', title: 'Top Rated Shows' },
    { type: 'movie', shelf: 'recent', title: 'New Releases' },
    { type: 'movie', shelf: 'gems', title: 'Hidden Gems' },
    { type: 'movie', shelf: 'scifi', title: 'Sci-Fi' },
    { type: 'tv', shelf: 'scifi', title: 'Sci-Fi Series' },
    { type: 'movie', shelf: 'thriller', title: 'Thrillers' },
    { type: 'movie', shelf: 'horror', title: 'Horror' },
    { type: 'movie', shelf: 'crime', title: 'Crime' },
    { type: 'tv', shelf: 'crime', title: 'Crime Series' },
    { type: 'movie', shelf: 'mystery', title: 'Mystery' },
    { type: 'tv', shelf: 'mystery', title: 'Mystery Series' },
    { type: 'movie', shelf: 'drama', title: 'Drama' },
    { type: 'tv', shelf: 'drama', title: 'Drama Series' },
    { type: 'movie', shelf: 'comedy', title: 'Comedy' },
    { type: 'tv', shelf: 'comedy', title: 'Comedy Series' },
    { type: 'movie', shelf: 'animation', title: 'Animation' },
    { type: 'tv', shelf: 'animation', title: 'Animated Series' },
    { type: 'movie', shelf: 'classics', title: 'Classics' },
    { type: 'movie', shelf: 'documentary', title: 'Documentaries' },
    { type: 'tv', shelf: 'recent', title: 'New Shows' }
  ];

  function injectStyles() {
    if (document.getElementById('jf-discover-plugin-styles')) return;
    const style = document.createElement('style');
    style.id = 'jf-discover-plugin-styles';
    style.textContent = `
      html.jf-discover-hide-favs body:has(#indexPage.homePage:not(.hide)) .headerTabs.sectionTabs .emby-tab-button[data-index="1"],
      html.jf-discover-hide-favs header.MuiAppBar-root a[href="#/home?tab=1"],
      html.jf-discover-hide-favs header.MuiAppBar-root a[href*="/favorites"],
      html.jf-discover-hide-favs .MuiDrawer-paper a[href="#/home?tab=1"],
      html.jf-discover-hide-favs .MuiDrawer-paper a[href*="/favorites"],
      html.jf-discover-hide-favs #favoritesTab {
        display: none !important;
      }

      html.jf-discover-active body {
        overflow: hidden !important;
      }

      /* Theme-adaptive tokens derived exclusively from Jellyfin's standard CSS variables */
      #${PAGE_ID},
      .jf-home-discover,
      .jf-dialog {
        --jfd-bg: var(--jf-palette-background-default, #101010);
        --jfd-paper: var(--jf-palette-background-paper, #1c1c20);
        --jfd-text: var(--jf-palette-text-primary, inherit);
        --jfd-text-muted: var(--jf-palette-text-secondary, currentColor);
        --jfd-accent: var(--jf-palette-primary-main, #00a4dc);
        --jfd-accent-text: var(--jf-palette-primary-contrastText, #ffffff);
        --jfd-border: var(--jf-palette-divider, rgba(128, 128, 128, 0.24));
        --jfd-radius: var(--jf-art, var(--jf-card-borderRadius, 8px));
        --jfd-surface-tint: color-mix(in srgb, var(--jfd-text) 7%, transparent);
        --jfd-surface-hover: color-mix(in srgb, var(--jfd-text) 14%, transparent);
      }

      #${PAGE_ID} {
        position: fixed;
        inset: 0;
        z-index: 900;
        overflow-y: auto;
        overflow-x: hidden;
        background: var(--jfd-bg);
        color: var(--jfd-text);
        font-family: inherit;
        padding: 5.25rem 3.5% 5.5rem;
        box-sizing: border-box;
      }
      #${PAGE_ID}[hidden] { display: none !important; }
      #${PAGE_ID} *,
      .jf-home-discover *,
      .jf-dialog * { box-sizing: border-box; }

      .jf-home-discover {
        position: relative;
        font-family: inherit;
      }
      .homeSectionsContainer .jf-home-discover {
        color: inherit;
      }
      .jf-home-discover .jf-rail-wrap { color: var(--jfd-text); }
      .jf-home-discover .sectionTitleTextButton {
        text-decoration: none;
        align-items: center;
      }
      .jf-home-discover .jf-rail {
        padding: 0.4rem 3.3% 0.75rem;
        scroll-padding-left: 3.3%;
        gap: 1.5rem;
      }
      .jf-home-discover .jf-arrow--prev { left: 12px; }
      .jf-home-discover .jf-arrow--next { right: 12px; }
      .jf-home-discover .jf-shelf-msg { padding: 0.75rem 3.3%; }

      .jf-shelf {
        margin-bottom: 2.15rem;
        position: relative;
      }
      .jf-shelf-head {
        display: flex;
        align-items: baseline;
        justify-content: space-between;
        gap: 1rem;
        margin-bottom: 0.7rem;
      }
      .jf-shelf-title {
        margin: 0;
        font-size: 1.32rem;
        font-weight: 600;
        color: var(--jfd-text);
      }
      .jf-rail-wrap { position: relative; }
      .jf-rail {
        display: flex;
        gap: 0.95rem;
        overflow-x: auto;
        overflow-y: visible;
        scroll-behavior: smooth;
        scroll-snap-type: x proximity;
        padding: 0.4rem 0.15rem 0.75rem;
        scrollbar-width: none;
        -ms-overflow-style: none;
      }
      .jf-rail::-webkit-scrollbar { display: none; }

      .jf-arrow {
        position: absolute;
        top: calc(50% - 2.2rem);
        z-index: 4;
        width: 40px;
        height: 40px;
        border-radius: 999px;
        border: 1px solid var(--jfd-border);
        background: color-mix(in srgb, var(--jfd-paper) 86%, transparent);
        backdrop-filter: blur(14px) saturate(150%);
        -webkit-backdrop-filter: blur(14px) saturate(150%);
        color: var(--jfd-text);
        font-size: 1.35rem;
        line-height: 1;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        cursor: pointer;
        opacity: 0;
        pointer-events: none;
        box-shadow: 0 8px 24px rgba(0, 0, 0, 0.35);
        transition: opacity 0.2s ease, transform 0.2s ease, background-color 0.2s ease;
      }
      .jf-arrow--prev { left: -10px; }
      .jf-arrow--next { right: -10px; }
      .jf-rail-wrap:hover .jf-arrow.is-visible,
      .jf-arrow:focus-visible {
        opacity: 1;
        pointer-events: auto;
      }
      .jf-arrow:hover {
        background: var(--jfd-paper);
        transform: scale(1.06);
      }
      @media (pointer: coarse) { .jf-arrow { display: none; } }

      .jf-card {
        flex: 0 0 clamp(134px, 13.5vw, 174px);
        scroll-snap-align: start;
        appearance: none;
        border: 0;
        background: transparent;
        padding: 0;
        text-align: left;
        color: inherit;
        cursor: pointer;
        display: flex;
        flex-direction: column;
        transition: transform 0.24s cubic-bezier(0.16, 1, 0.3, 1);
      }
      .jf-card:hover { transform: translateY(-4px); }
      .jf-card:focus-visible {
        outline: 2px solid var(--jfd-accent);
        outline-offset: 4px;
        border-radius: var(--jfd-radius);
      }
      .jf-poster-box {
        position: relative;
        width: 100%;
        aspect-ratio: 2 / 3;
        border-radius: var(--jfd-radius);
        overflow: hidden;
        background: var(--jfd-paper);
        border: 1px solid var(--jfd-border);
        box-shadow: 0 8px 24px rgba(0, 0, 0, 0.25);
        transition: border-color 0.24s ease, box-shadow 0.24s ease;
      }
      .jf-card:hover .jf-poster-box {
        border-color: color-mix(in srgb, var(--jfd-accent) 55%, var(--jfd-border));
        box-shadow: 0 14px 32px rgba(0, 0, 0, 0.42);
      }
      .jf-poster-box img { display: block; width: 100%; height: 100%; object-fit: cover; }
      .jf-poster-fallback {
        width: 100%;
        height: 100%;
        display: flex;
        align-items: center;
        justify-content: center;
        text-align: center;
        padding: 1rem;
        font-size: 0.9rem;
        font-weight: 600;
        color: var(--jfd-text-muted);
        background: var(--jfd-paper);
      }
      .jf-badge {
        position: absolute;
        font-size: 0.72rem;
        font-weight: 600;
        padding: 0.24rem 0.5rem;
        border-radius: 999px;
        background: rgba(12, 12, 16, 0.74);
        border: 1px solid rgba(255, 255, 255, 0.16);
        backdrop-filter: blur(10px);
        -webkit-backdrop-filter: blur(10px);
        color: #ffffff;
      }
      .jf-badge--rating { bottom: 8px; left: 8px; }
      .jf-badge--status { top: 8px; right: 8px; }
      .jf-badge--avail {
        background: var(--jfd-accent);
        color: var(--jfd-accent-text);
        border-color: transparent;
      }
      .jf-card-title {
        margin-top: 0.55rem;
        font-size: 0.9rem;
        font-weight: 500;
        line-height: 1.28;
        color: var(--jfd-text);
        display: -webkit-box;
        -webkit-line-clamp: 2;
        -webkit-box-orient: vertical;
        overflow: hidden;
      }
      .jf-card-meta { margin-top: 0.2rem; font-size: 0.78rem; color: var(--jfd-text-muted); opacity: 0.78; }

      .jf-more-card {
        flex: 0 0 clamp(120px, 11vw, 152px);
        aspect-ratio: 2 / 3;
        align-self: flex-start;
        border-radius: var(--jfd-radius);
        border: 1px solid var(--jfd-border);
        background: var(--jfd-surface-tint);
        color: var(--jfd-text);
        font: 600 0.88rem/1.3 inherit;
        cursor: pointer;
        display: flex;
        align-items: center;
        justify-content: center;
        transition: background-color 0.2s ease, border-color 0.2s ease, transform 0.2s ease;
      }
      .jf-more-card:hover { background: var(--jfd-surface-hover); transform: translateY(-2px); }
      .jf-more-card:disabled { opacity: 0.5; cursor: default; transform: none; }

      @keyframes jf-shimmer {
        0% { background-position: 200% 0; }
        100% { background-position: -200% 0; }
      }
      .jf-skel {
        flex: 0 0 clamp(134px, 13.5vw, 174px);
        aspect-ratio: 2 / 3;
        border-radius: var(--jfd-radius);
        background: linear-gradient(90deg, var(--jfd-surface-tint) 25%, var(--jfd-surface-hover) 50%, var(--jfd-surface-tint) 75%);
        background-size: 200% 100%;
        animation: jf-shimmer 1.6s infinite linear;
        border: 1px solid var(--jfd-border);
      }
      .jf-shelf-msg { font-size: 0.9rem; color: var(--jfd-text-muted); padding: 0.75rem 0; }
      .jf-ghost-btn {
        appearance: none;
        border: 1px solid var(--jfd-border);
        background: var(--jfd-surface-tint);
        color: var(--jfd-text);
        font: 500 0.84rem/1 inherit;
        padding: 0.58rem 1rem;
        border-radius: 999px;
        cursor: pointer;
        transition: background-color 0.2s ease;
      }
      .jf-ghost-btn:hover { background: var(--jfd-surface-hover); }
      .jf-discover-footer { margin-top: 1.5rem; }

      .jf-dialog {
        padding: 0;
        margin: auto;
        width: min(580px, 92vw);
        max-height: 88vh;
        overflow-y: auto;
        color: var(--jfd-text);
        background: color-mix(in srgb, var(--jfd-paper) 92%, transparent);
        border: 1px solid var(--jfd-border);
        border-radius: calc(var(--jfd-radius) + 6px);
        box-shadow: 0 24px 64px rgba(0, 0, 0, 0.55);
        backdrop-filter: blur(22px) saturate(160%);
        -webkit-backdrop-filter: blur(22px) saturate(160%);
      }
      .jf-dialog::backdrop {
        background: rgba(0, 0, 0, 0.65);
        backdrop-filter: blur(6px);
        -webkit-backdrop-filter: blur(6px);
      }
      .jf-modal-hero {
        position: relative;
        height: 210px;
        background: var(--jfd-paper);
        overflow: hidden;
      }
      .jf-modal-hero img { width: 100%; height: 100%; object-fit: cover; display: block; }
      .jf-modal-hero::after {
        content: '';
        position: absolute;
        inset: 0;
        background: linear-gradient(to top, var(--jfd-paper) 4%, transparent 72%);
      }
      .jf-modal-close {
        position: absolute;
        top: 14px;
        right: 14px;
        z-index: 3;
        width: 34px;
        height: 34px;
        border-radius: 999px;
        border: 1px solid rgba(255, 255, 255, 0.2);
        background: rgba(14, 14, 18, 0.68);
        color: #fff;
        font-size: 1rem;
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        justify-content: center;
      }
      .jf-modal-close:hover { background: rgba(14, 14, 18, 0.88); }
      .jf-modal-body { padding: 0 1.5rem 1.5rem; margin-top: -54px; position: relative; z-index: 2; }
      .jf-modal-top { display: flex; gap: 1rem; align-items: flex-end; margin-bottom: 1rem; }
      .jf-modal-thumb {
        width: 86px;
        aspect-ratio: 2 / 3;
        border-radius: var(--jfd-radius);
        object-fit: cover;
        border: 1px solid var(--jfd-border);
        box-shadow: 0 10px 26px rgba(0, 0, 0, 0.4);
        flex-shrink: 0;
        background: var(--jfd-paper);
      }
      .jf-modal-title { margin: 0; font-size: 1.45rem; font-weight: 600; line-height: 1.2; color: var(--jfd-text); }
      .jf-modal-meta { margin-top: 0.35rem; font-size: 0.86rem; color: var(--jfd-text-muted); }
      .jf-modal-overview { margin: 0 0 1.2rem; font-size: 0.92rem; line-height: 1.58; color: var(--jfd-text-muted); }
      .jf-seasons { display: flex; flex-wrap: wrap; gap: 0.45rem; margin-bottom: 1rem; }
      .jf-season-chip {
        display: inline-flex;
        align-items: center;
        gap: 0.4rem;
        padding: 0.45rem 0.85rem;
        border-radius: 999px;
        border: 1px solid var(--jfd-border);
        background: var(--jfd-surface-tint);
        color: var(--jfd-text);
        font-size: 0.84rem;
        font-weight: 500;
        cursor: pointer;
        user-select: none;
      }
      .jf-season-chip:has(input:checked) {
        background: var(--jfd-accent);
        color: var(--jfd-accent-text);
        border-color: transparent;
      }
      .jf-season-chip input { margin: 0; accent-color: var(--jfd-accent); }
      .jf-modal-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 0.6rem; }
      .jf-btn-primary {
        appearance: none;
        border: 0;
        text-decoration: none;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        padding: 0.72rem 1.35rem;
        border-radius: 999px;
        background: var(--jfd-accent);
        color: var(--jfd-accent-text);
        font: 600 0.9rem/1 inherit;
        cursor: pointer;
        box-shadow: 0 4px 16px rgba(0, 0, 0, 0.25);
        transition: opacity 0.18s ease, transform 0.18s ease;
      }
      .jf-btn-primary:hover { opacity: 0.92; transform: scale(1.02); }
      .jf-btn-primary:disabled { opacity: 0.55; cursor: default; transform: none; }
      .jf-modal-status { margin: 0.8rem 0 0; font-size: 0.85rem; color: var(--jfd-text-muted); min-height: 1.2em; }
    `;
    document.head.appendChild(style);
  }

  const el = (tag, className, text) => {
    const n = document.createElement(tag);
    if (className) n.className = className;
    if (text !== undefined) n.textContent = text;
    return n;
  };

  function getApiClient() {
    return window.ApiClient || null;
  }

  const HOME_VALUE_PREFIX = 'discover:';
  const HOME_OPTGROUP_ATTR = 'data-jf-discover-optgroup';
  const CUSTOM_PREF_KEY = 'discoverHomeSections';
  const HIDE_FAVS_PREF_KEY = 'jfHideFavorites';
  const HIDE_FAVS_CLASS = 'jf-discover-hide-favs';
  const HIDE_FAVS_INPUT_ID = 'jfHideFavorites';
  const NAV_ORDER_PREF_KEY = 'jfDiscoverNavOrder';
  const NAV_ORDER_ITEM_ATTR = 'data-jf-discover-order-item';
  const sharedPrefsState = (window.__jfDiscoverPrefsSync = window.__jfDiscoverPrefsSync || {
    recentSaveByUid: {},
    explicitHideFavsByUid: {},
    discoverMapByUid: {},
    navOrderByUid: {}
  });
  sharedPrefsState.recentSaveByUid = sharedPrefsState.recentSaveByUid || {};
  sharedPrefsState.explicitHideFavsByUid = sharedPrefsState.explicitHideFavsByUid || {};
  sharedPrefsState.discoverMapByUid = sharedPrefsState.discoverMapByUid || {};
  sharedPrefsState.navOrderByUid = sharedPrefsState.navOrderByUid || {};

  function isDiscoverRoute() {
    const h = (window.location.hash || '').toLowerCase();
    return h === ROUTE_HASH || h.startsWith(ROUTE_HASH + '?');
  }

  function isHomeRoute() {
    if (isDiscoverRoute()) return false;
    const h = (window.location.hash || '').toLowerCase();
    if (!h || h === '#' || h === '#/' || h === '#/home' || h === '#/home/' || h === '#/home.html') return true;
    if (h.startsWith('#/home?') || h.startsWith('#/home/?') || h.startsWith('#/home.html?')) {
      return !/[?&]tab=1(?:&|$)/.test(h);
    }
    return false;
  }

  function getActiveHomePrefsRoot() {
    const pages = document.querySelectorAll('.page, [data-role="page"]');
    for (const p of pages) {
      if (!p.classList.contains('hide') && p.querySelector('select[id^="selectHomeSection"]')) {
        return p;
      }
    }
    const sel = document.getElementById('selectHomeSection1');
    if (sel && !sel.closest('.page.hide, [data-role="page"].hide')) {
      return sel.closest('.page, [data-role="page"]') || document;
    }
    return null;
  }

  function isHomePrefsRoute() {
    const h = (window.location.hash || '').toLowerCase();
    if (h === '#/mypreferenceshome' || h.startsWith('#/mypreferenceshome?')) return true;
    if (h && h !== '#' && h !== '#/') return false;
    return Boolean(getActiveHomePrefsRoot());
  }

  function getPrefsTargetUserId() {
    const hash = window.location.hash || '';
    const qIdx = hash.indexOf('?');
    if (qIdx >= 0) {
      const params = new URLSearchParams(hash.slice(qIdx + 1));
      const fromUrl = params.get('userId');
      if (fromUrl) return fromUrl;
    }
    return getApiClient()?.getCurrentUserId?.() || null;
  }

  function buildHomeOptionList(curatedList) {
    const options = [];
    for (const shelf of curatedList || []) {
      if (!shelf?.id || !shelf?.title) continue;
      options.push({
        value: HOME_VALUE_PREFIX + 'curated:' + shelf.id,
        dropdownLabel: 'Discover: ' + shelf.title,
        shelfTitle: shelf.title,
        kind: 'curated',
        id: shelf.id
      });
    }
    for (const def of SHELF_PLAN) {
      options.push({
        value: HOME_VALUE_PREFIX + def.type + ':' + def.shelf,
        dropdownLabel: 'Discover: ' + def.title,
        shelfTitle: def.title,
        kind: 'dynamic',
        type: def.type,
        shelf: def.shelf
      });
    }
    return options;
  }

  function parseHomeValue(val) {
    if (!val || typeof val !== 'string' || !val.startsWith(HOME_VALUE_PREFIX)) return null;
    if (val.startsWith(HOME_VALUE_PREFIX + 'curated:')) {
      const id = val.slice((HOME_VALUE_PREFIX + 'curated:').length);
      return id ? { kind: 'curated', id, value: val } : null;
    }
    const parts = val.slice(HOME_VALUE_PREFIX.length).split(':');
    if (parts.length !== 2) return null;
    const def = SHELF_PLAN.find((d) => d.type === parts[0] && d.shelf === parts[1]);
    if (!def) return null;
    return { kind: 'dynamic', type: def.type, shelf: def.shelf, title: def.title, value: val };
  }

  let pageEl = null;
  let shelvesWrap = null;
  let footerBar = null;
  let statusBanner = null;
  let dialog = null;
  let account = null;
  let curatedShelves = [];
  let shelfObserver = null;
  let homeShelfObserver = null;
  let renderSeq = 0;
  let homeRenderSeq = 0;
  let configLoadedFor = null;
  let discoverMetaState = { uid: null, promise: null, data: null };
  let homePrefsCache = { uid: null, fetchedAt: 0, prefs: null, hideFavs: null, promise: null };
  let recentSavedPrefs = { uid: null, savedAt: 0, prefs: null, hideFavs: null };
  let homeSyncScheduled = false;
  let homePrefsSyncScheduled = false;

  const hiddenKey = () => 'jf-discover:' + (account || getApiClient()?.getCurrentUserId?.() || '');
  const getHidden = () => {
    try {
      return new Set(JSON.parse(localStorage.getItem(hiddenKey()) || '[]'));
    } catch {
      return new Set();
    }
  };
  const saveHidden = (set) => {
    try {
      localStorage.setItem(hiddenKey(), JSON.stringify([...set]));
    } catch {}
  };

  async function api(path, body) {
    const client = getApiClient();
    if (!client || !client.accessToken?.() || !client.getCurrentUserId?.()) {
      throw new Error('Sign in to Jellyfin.');
    }
    const token = client.accessToken();
    const url = client.getUrl('Discover/' + path);
    const resp = await fetch(url, {
      method: body ? 'POST' : 'GET',
      redirect: 'error',
      headers: {
        Authorization: 'MediaBrowser Token="' + token + '"',
        'X-Emby-Token': token,
        'Content-Type': 'application/json',
        Accept: 'application/json'
      },
      body: body ? JSON.stringify(body) : undefined
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok) throw new Error(data.message || 'Could not load Discover.');
    return data;
  }

  function ensureDialog() {
    if (dialog) return dialog;
    dialog = el('dialog', 'jf-dialog');
    dialog.addEventListener('click', (e) => {
      if (e.target === dialog) dialog.close();
    });
    document.body.appendChild(dialog);
    return dialog;
  }

  function ensurePageDom() {
    ensureDialog();
    if (pageEl) return;
    pageEl = el('main');
    pageEl.id = PAGE_ID;
    pageEl.hidden = true;

    statusBanner = el('p', 'jf-shelf-msg');
    statusBanner.role = 'status';
    statusBanner.hidden = true;
    shelvesWrap = el('div', 'jf-shelves');
    footerBar = el('div', 'jf-discover-footer');

    pageEl.append(statusBanner, shelvesWrap, footerBar);
    document.body.appendChild(pageEl);
  }

  function updateFooter() {
    if (!footerBar) return;
    footerBar.replaceChildren();
    const skipped = getHidden();
    if (skipped.size > 0) {
      const btn = el('button', 'jf-ghost-btn', `Restore hidden (${skipped.size})`);
      btn.type = 'button';
      btn.onclick = () => {
        localStorage.removeItem(hiddenKey());
        renderAll();
      };
      footerBar.append(btn);
    }
  }

  function statusLabel(status) {
    return { 2: 'Requested', 3: 'Processing', 4: 'Partial', 5: 'In Library' }[status] || null;
  }

  function removeItemFromDom(itemKey) {
    for (const card of document.querySelectorAll(`[data-item-key="${CSS.escape(itemKey)}"]`)) {
      card.remove();
    }
    updateFooter();
  }

  function createCard(item) {
    const key = item.type + ':' + item.id;
    const card = el('button', 'jf-card');
    card.type = 'button';
    card.dataset.itemKey = key;

    const box = el('div', 'jf-poster-box');
    if (item.poster) {
      const img = el('img');
      img.alt = '';
      img.loading = 'lazy';
      img.src = 'https://image.tmdb.org/t/p/w342' + item.poster;
      box.append(img);
    } else {
      box.append(el('div', 'jf-poster-fallback', item.title));
    }

    if (item.rating > 0) {
      box.append(el('span', 'jf-badge jf-badge--rating', '★ ' + item.rating.toFixed(1)));
    }
    const st = statusLabel(item.status);
    if (st) {
      const cls =
        item.status === 5 ? 'jf-badge jf-badge--status jf-badge--avail' : 'jf-badge jf-badge--status';
      box.append(el('span', cls, st));
    }

    card.append(
      box,
      el('div', 'jf-card-title', item.title),
      el(
        'div',
        'jf-card-meta',
        [item.year, item.type === 'tv' ? 'Series' : 'Movie'].filter(Boolean).join(' · ')
      )
    );
    card.onclick = () => openModal(item, card);
    return card;
  }

  function openModal(item, cardEl) {
    ensureDialog();
    const client = getApiClient();
    if (!account && client?.getCurrentUserId?.()) {
      account = client.getCurrentUserId();
    }
    const key = item.type + ':' + item.id;
    const isTv = item.type === 'tv';
    dialog.replaceChildren();

    const hero = el('div', 'jf-modal-hero');
    const heroImg = item.backdrop || item.poster;
    if (heroImg) {
      const img = el('img');
      img.alt = '';
      img.src = 'https://image.tmdb.org/t/p/' + (item.backdrop ? 'w780' : 'w342') + heroImg;
      hero.append(img);
    }
    const closeBtn = el('button', 'jf-modal-close', '✕');
    closeBtn.type = 'button';
    closeBtn.setAttribute('aria-label', 'Close');
    closeBtn.onclick = () => dialog.close();
    hero.append(closeBtn);

    const body = el('div', 'jf-modal-body');
    const top = el('div', 'jf-modal-top');
    if (item.poster) {
      const thumb = el('img', 'jf-modal-thumb');
      thumb.alt = '';
      thumb.src = 'https://image.tmdb.org/t/p/w185' + item.poster;
      top.append(thumb);
    }
    const headText = el('div');
    headText.append(
      el('h2', 'jf-modal-title', item.title),
      el(
        'div',
        'jf-modal-meta',
        [item.year, item.rating > 0 ? '★ ' + item.rating.toFixed(1) + ' / 10' : '', isTv ? 'Series' : 'Movie']
          .filter(Boolean)
          .join(' · ')
      )
    );
    top.append(headText);
    body.append(top);
    if (item.overview) body.append(el('p', 'jf-modal-overview', item.overview));

    const seasonsWrap = el('div', 'jf-seasons');
    const actions = el('div', 'jf-modal-actions');
    const statusMsg = el('p', 'jf-modal-status');
    statusMsg.role = 'status';
    body.append(seasonsWrap, actions, statusMsg);
    dialog.append(hero, body);
    dialog.showModal();

    const addHideBtn = () => {
      const hideBtn = el('button', 'jf-ghost-btn', 'Hide on this device');
      hideBtn.type = 'button';
      hideBtn.onclick = () => {
        const set = getHidden();
        set.add(key);
        saveHidden(set);
        dialog.close();
        removeItemFromDom(key);
      };
      actions.append(hideBtn);
    };

    const renderActions = ({ status, libraryId, seasons }) => {
      seasonsWrap.replaceChildren();
      actions.replaceChildren();

      if (libraryId && client) {
        const playLink = el('a', 'jf-btn-primary', '▶ Open in Jellyfin');
        playLink.href =
          '#/details?id=' + libraryId + '&serverId=' + encodeURIComponent(client.serverId());
        playLink.onclick = () => dialog.close();
        actions.append(playLink);
      }

      if (status === 5) {
        statusMsg.textContent = libraryId ? '' : 'Available in your library.';
        addHideBtn();
        return;
      }
      if (!isTv && [2, 3].includes(status)) {
        statusMsg.textContent =
          status === 3 ? 'Currently processing in Seerr.' : 'Already requested in Seerr.';
        addHideBtn();
        return;
      }

      if (isTv) {
        if (!Array.isArray(seasons) || seasons.length === 0) {
          statusMsg.textContent = 'No aired seasons left to request.';
          addHideBtn();
          return;
        }
        statusMsg.textContent = '';
        for (const num of seasons) {
          const lbl = el('label', 'jf-season-chip');
          const chk = el('input');
          chk.type = 'checkbox';
          chk.value = String(num);
          lbl.append(chk, 'Season ' + num);
          seasonsWrap.append(lbl);
        }
      } else {
        statusMsg.textContent = '';
      }

      const reqBtn = el(
        'button',
        'jf-btn-primary',
        isTv ? '+ Request Selected Seasons' : '+ Request Movie'
      );
      reqBtn.type = 'button';
      reqBtn.onclick = async () => {
        const selected = Array.from(seasonsWrap.querySelectorAll(':checked'), (c) => Number(c.value));
        if (isTv && !selected.length) {
          statusMsg.textContent = 'Select at least one season first.';
          return;
        }
        reqBtn.disabled = true;
        statusMsg.textContent = 'Sending request to Seerr…';
        try {
          await api(item.type + '/' + item.id, isTv ? { seasons: selected } : {});
          statusMsg.textContent = 'Request sent to Seerr.';
          item.status = 2;
          if (cardEl?.isConnected) {
            const box = cardEl.querySelector('.jf-poster-box');
            box?.querySelector('.jf-badge--status')?.remove();
            box?.append(el('span', 'jf-badge jf-badge--status', 'Requested'));
          }
        } catch (err) {
          reqBtn.disabled = false;
          statusMsg.textContent = err.message + ' Check Seerr before retrying.';
        }
      };
      actions.append(reqBtn);
      addHideBtn();
    };

    statusMsg.textContent = isTv ? 'Loading seasons…' : 'Checking availability…';
    api('status/' + item.type + '/' + item.id)
      .then((live) => {
        if (!dialog.open) return;
        if (live.backdrop && !item.backdrop) {
          item.backdrop = live.backdrop;
          const img = hero.querySelector('img');
          if (img) img.src = 'https://image.tmdb.org/t/p/w780' + live.backdrop;
        }
        renderActions(live);
      })
      .catch((err) => {
        statusMsg.textContent = err.message;
        addHideBtn();
      });
  }

  function wireScrollArrows(wrap, rail) {
    const prev = el('button', 'jf-arrow jf-arrow--prev', '‹');
    prev.type = 'button';
    prev.setAttribute('aria-label', 'Scroll left');
    const next = el('button', 'jf-arrow jf-arrow--next', '›');
    next.type = 'button';
    next.setAttribute('aria-label', 'Scroll right');

    const update = () => {
      prev.classList.toggle('is-visible', rail.scrollLeft > 12);
      next.classList.toggle('is-visible', rail.scrollWidth - rail.clientWidth - rail.scrollLeft > 12);
    };
    prev.onclick = () => rail.scrollBy({ left: -Math.max(320, rail.clientWidth * 0.8), behavior: 'smooth' });
    next.onclick = () => rail.scrollBy({ left: Math.max(320, rail.clientWidth * 0.8), behavior: 'smooth' });
    rail.addEventListener('scroll', update, { passive: true });
    wrap.append(prev, next);
    requestAnimationFrame(update);
    return update;
  }

  function mountCuratedShelf(shelf) {
    const skipped = getHidden();
    const visible = shelf.items.filter((it) => !skipped.has(it.type + ':' + it.id));
    if (!visible.length) return null;

    const section = el('section', 'jf-shelf');
    const head = el('div', 'jf-shelf-head');
    head.append(el('h2', 'sectionTitle sectionTitle-cards jf-shelf-title', shelf.title));

    const wrap = el('div', 'jf-rail-wrap');
    const rail = el('div', 'jf-rail');
    for (const item of visible) rail.append(createCard(item));
    wrap.append(rail);
    wireScrollArrows(wrap, rail);

    section.append(head, wrap);
    return section;
  }

  function mountDynamicShelf(def, seq) {
    const section = el('section', 'jf-shelf');
    const head = el('div', 'jf-shelf-head');
    head.append(el('h2', 'sectionTitle sectionTitle-cards jf-shelf-title', def.title));

    const wrap = el('div', 'jf-rail-wrap');
    const rail = el('div', 'jf-rail');
    for (let i = 0; i < 7; i++) rail.append(el('div', 'jf-skel'));
    wrap.append(rail);
    const updateArrows = wireScrollArrows(wrap, rail);
    section.append(head, wrap);

    let page = 1;
    let started = false;
    const seenIds = new Set();

    const loadPage = async (moreBtn) => {
      if (moreBtn) {
        moreBtn.disabled = true;
        moreBtn.textContent = 'Loading…';
      }
      try {
        const data = await api(
          'browse?' + new URLSearchParams({ type: def.type, shelf: def.shelf, page: String(page) })
        );
        if (seq !== renderSeq) return;
        if (page === 1) rail.replaceChildren();
        moreBtn?.remove();

        const skipped = getHidden();
        let added = 0;
        for (const item of data.items) {
          const key = item.type + ':' + item.id;
          if (seenIds.has(key) || skipped.has(key)) continue;
          seenIds.add(key);
          rail.append(createCard(item));
          added++;
        }

        if (page === 1 && added === 0) {
          if (data.more) {
            page++;
            return loadPage(null);
          }
          section.remove();
          return;
        }

        if (data.more && page < 5) {
          const btn = el('button', 'jf-more-card', '+ Load more');
          btn.type = 'button';
          btn.onclick = () => {
            page++;
            loadPage(btn);
          };
          rail.append(btn);
        }
        requestAnimationFrame(updateArrows);
      } catch (err) {
        if (seq !== renderSeq) return;
        if (page === 1) {
          rail.replaceChildren(el('p', 'jf-shelf-msg', err.message));
        } else if (moreBtn) {
          moreBtn.disabled = false;
          moreBtn.textContent = 'Retry';
        }
      }
    };

    section._triggerLoad = () => {
      if (started) return;
      started = true;
      loadPage(null);
    };
    return section;
  }

  function renderAll() {
    const seq = ++renderSeq;
    shelfObserver?.disconnect();
    updateFooter();
    shelvesWrap.replaceChildren();
    statusBanner.hidden = true;

    const dynamicNodes = [];
    for (const shelf of curatedShelves) {
      const sec = mountCuratedShelf(shelf);
      if (sec) shelvesWrap.append(sec);
    }
    for (const def of SHELF_PLAN) {
      const sec = mountDynamicShelf(def, seq);
      shelvesWrap.append(sec);
      dynamicNodes.push(sec);
    }

    for (const sec of dynamicNodes.slice(0, 3)) sec._triggerLoad();

    shelfObserver = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            entry.target._triggerLoad?.();
            shelfObserver.unobserve(entry.target);
          }
        }
      },
      { root: pageEl, rootMargin: '450px 0px' }
    );
    for (const sec of dynamicNodes.slice(3)) shelfObserver.observe(sec);
  }

  async function ensureDiscoverMeta(uid) {
    if (!uid) return { configured: false, hideFavoritesLink: false, curatedShelves: [] };
    if (discoverMetaState.uid === uid && discoverMetaState.data) {
      return discoverMetaState.data;
    }
    if (discoverMetaState.uid === uid && discoverMetaState.promise) {
      return discoverMetaState.promise;
    }
    discoverMetaState = { uid, data: null, promise: null };
    const promise = (async () => {
      const cfg = await api('public-config');
      let curated = [];
      if (cfg.configured) {
        const res = await api('curated').catch(() => ({ shelves: [] }));
        curated = Array.isArray(res?.shelves) ? res.shelves : [];
      }
      const data = {
        configured: Boolean(cfg.configured),
        hideFavoritesLink: Boolean(cfg.hideFavoritesLink),
        curatedShelves: curated
      };
      if (discoverMetaState.uid === uid) {
        discoverMetaState.data = data;
        curatedShelves = curated;
      }
      return data;
    })().catch((err) => {
      if (discoverMetaState.uid === uid) {
        discoverMetaState = { uid: null, data: null, promise: null };
      }
      throw err;
    });
    discoverMetaState.promise = promise;
    return promise;
  }

  function localDiscoverHomeKey(uid) {
    return 'jf-discover-home:' + uid;
  }

  function readLocalDiscoverMap(uid) {
    if (!uid) return {};
    try {
      const raw = localStorage.getItem(localDiscoverHomeKey(uid));
      const parsed = raw ? JSON.parse(raw) : null;
      if (parsed && typeof parsed === 'object') {
        const clean = {};
        for (let i = 0; i < 10; i++) {
          const v = parsed[String(i)];
          if (typeof v === 'string' && v.startsWith(HOME_VALUE_PREFIX)) {
            clean[String(i)] = v;
          }
        }
        return clean;
      }
    } catch {}
    return {};
  }

  function writeLocalDiscoverMap(uid, map) {
    if (!uid) return;
    try {
      localStorage.setItem(localDiscoverHomeKey(uid), JSON.stringify(map || {}));
    } catch {}
  }

  function getBootUserId() {
    const liveUid = getApiClient()?.getCurrentUserId?.();
    if (liveUid) return liveUid;
    try {
      const raw = localStorage.getItem('jellyfin_credentials');
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      const servers = Array.isArray(parsed?.Servers) ? parsed.Servers : [];
      const sorted = servers
        .filter((s) => s && typeof s.UserId === 'string' && s.UserId)
        .sort((a, b) => (b.DateLastAccessed || 0) - (a.DateLastAccessed || 0));
      return sorted[0]?.UserId || null;
    } catch {
      return null;
    }
  }

  function localHideFavsKey(uid) {
    return 'jf-discover-hide-favs:' + uid;
  }

  function readLocalHideFavs(uid) {
    if (!uid) return null;
    try {
      const raw = localStorage.getItem(localHideFavsKey(uid));
      if (raw === 'true') return true;
      if (raw === 'false') return false;
    } catch {}
    return null;
  }

  function writeLocalHideFavs(uid, hidden) {
    if (!uid || typeof hidden !== 'boolean') return;
    try {
      localStorage.setItem(localHideFavsKey(uid), hidden ? 'true' : 'false');
    } catch {}
  }

  function applyHideFavoritesClass(hidden) {
    document.documentElement.classList.toggle(HIDE_FAVS_CLASS, Boolean(hidden));
  }

  function applyBootHideFavorites() {
    const uid = getBootUserId();
    if (!uid) {
      applyHideFavoritesClass(false);
      return;
    }
    const localVal = readLocalHideFavs(uid);
    if (localVal !== null) {
      applyHideFavoritesClass(localVal);
    }
  }

  function parseHideFavsPref(customPrefs) {
    if (!customPrefs || typeof customPrefs !== 'object') return null;
    const raw = customPrefs[HIDE_FAVS_PREF_KEY];
    if (raw === 'true') return true;
    if (raw === 'false') return false;
    return null;
  }

  function resolveEffectiveHideFavorites(userHideFavs, meta) {
    if (userHideFavs === true || userHideFavs === false) return userHideFavs;
    return Boolean(meta?.hideFavoritesLink);
  }

  function localNavOrderKey(uid) {
    return uid + '-' + NAV_ORDER_PREF_KEY;
  }

  function parseNavOrderValue(raw) {
    if (typeof raw === 'number' && Number.isInteger(raw) && raw >= 0) return raw;
    if (typeof raw === 'string' && /^\d+$/.test(raw.trim())) {
      const n = Number(raw.trim());
      if (Number.isInteger(n) && n >= 0) return n;
    }
    return null;
  }

  function readLocalNavOrder(uid) {
    if (!uid) return null;
    try {
      return parseNavOrderValue(localStorage.getItem(localNavOrderKey(uid)));
    } catch {}
    return null;
  }

  function writeLocalNavOrder(uid, order) {
    const clean = parseNavOrderValue(order);
    if (!uid || clean === null) return;
    try {
      localStorage.setItem(localNavOrderKey(uid), String(clean));
    } catch {}
  }

  function parseNavOrderPref(customPrefs) {
    if (!customPrefs || typeof customPrefs !== 'object') return null;
    return parseNavOrderValue(customPrefs[NAV_ORDER_PREF_KEY]);
  }

  function getEffectiveNavOrder() {
    const uid = getApiClient()?.getCurrentUserId?.() || getBootUserId();
    if (uid) {
      const mem = parseNavOrderValue(sharedPrefsState.navOrderByUid[uid]);
      if (mem !== null) return mem;
      const local = readLocalNavOrder(uid);
      if (local !== null) return local;
    }
    return 0;
  }

  function normalizeDiscoverPayloadMap(rawMap) {
    const clean = {};
    if (!rawMap || typeof rawMap !== 'object') return clean;
    for (let i = 0; i < 10; i++) {
      const k = String(i);
      const v = rawMap[k];
      if (typeof v === 'string' && v.startsWith(HOME_VALUE_PREFIX)) {
        clean[k] = v;
      }
    }
    return clean;
  }

  function applyDiscoverMapToCustomPrefs(customPrefs, uid, mapObj) {
    const clean = normalizeDiscoverPayloadMap(mapObj);
    for (const k of Object.keys(clean)) {
      customPrefs['homesection' + k] = 'none';
      try { localStorage.setItem(uid + '-homesection' + k, 'none'); } catch {}
    }
    customPrefs[CUSTOM_PREF_KEY] = JSON.stringify(clean);
    sharedPrefsState.discoverMapByUid[uid] = clean;
  }

  function ensureUpdatePrefsHook() {
    const client = getApiClient();
    if (!client || typeof client.updateDisplayPreferences !== 'function' || client.__jfDiscoverPrefsHooked) {
      return;
    }
    client.__jfDiscoverPrefsHooked = true;
    const origUpdate = client.updateDisplayPreferences;
    client.updateDisplayPreferences = function (displayPreferencesId, obj, userId, clientApp) {
      if (
        displayPreferencesId === 'usersettings' &&
        (!clientApp || clientApp === 'emby') &&
        obj &&
        typeof obj === 'object'
      ) {
        const uid = userId || client.getCurrentUserId?.();
        if (uid) {
          obj.CustomPrefs = obj.CustomPrefs && typeof obj.CustomPrefs === 'object' ? obj.CustomPrefs : {};
          const recent = sharedPrefsState.recentSaveByUid[uid];
          if (recent && Date.now() - recent.savedAt < 10000) {
            if (recent.prefs && typeof recent.prefs === 'object') {
              applyDiscoverMapToCustomPrefs(obj.CustomPrefs, uid, recent.prefs);
            }
            if (typeof recent.hideFavs === 'boolean') {
              obj.CustomPrefs[HIDE_FAVS_PREF_KEY] = recent.hideFavs ? 'true' : 'false';
            }
            if (parseNavOrderValue(recent.navOrder) !== null) {
              obj.CustomPrefs[NAV_ORDER_PREF_KEY] = String(recent.navOrder);
            }
            recent.flushedByHook = true;
          } else {
            if (typeof obj.CustomPrefs[CUSTOM_PREF_KEY] !== 'string') {
              const knownMap = sharedPrefsState.discoverMapByUid[uid];
              if (knownMap && typeof knownMap === 'object') {
                applyDiscoverMapToCustomPrefs(obj.CustomPrefs, uid, knownMap);
              } else {
                const localMap = readLocalDiscoverMap(uid);
                if (Object.keys(localMap).length > 0) {
                  applyDiscoverMapToCustomPrefs(obj.CustomPrefs, uid, localMap);
                }
              }
            }
            if (
              typeof sharedPrefsState.explicitHideFavsByUid[uid] === 'boolean' &&
              obj.CustomPrefs[HIDE_FAVS_PREF_KEY] !== 'true' &&
              obj.CustomPrefs[HIDE_FAVS_PREF_KEY] !== 'false'
            ) {
              obj.CustomPrefs[HIDE_FAVS_PREF_KEY] = sharedPrefsState.explicitHideFavsByUid[uid] ? 'true' : 'false';
            }
            if (
              parseNavOrderValue(sharedPrefsState.navOrderByUid[uid]) !== null &&
              parseNavOrderValue(obj.CustomPrefs[NAV_ORDER_PREF_KEY]) === null
            ) {
              obj.CustomPrefs[NAV_ORDER_PREF_KEY] = String(sharedPrefsState.navOrderByUid[uid]);
            }
          }
        }
      }
      return origUpdate.apply(this, arguments);
    };
  }

  function parseDiscoverCustomPref(customPrefs) {
    if (!customPrefs || typeof customPrefs !== 'object') return null;
    const raw = customPrefs[CUSTOM_PREF_KEY];
    if (typeof raw !== 'string') return null;
    try {
      const obj = JSON.parse(raw);
      if (!obj || typeof obj !== 'object') return {};
      const clean = {};
      for (let i = 0; i < 10; i++) {
        const v = obj[String(i)];
        if (typeof v === 'string' && v.startsWith(HOME_VALUE_PREFIX)) {
          clean[String(i)] = v;
        }
      }
      return clean;
    } catch {
      return {};
    }
  }

  async function fetchUserHomePrefs(uid, force = false) {
    if (!uid) return { discoverMap: {}, hideFavorites: null, navOrder: null };
    const sharedRecent = sharedPrefsState.recentSaveByUid[uid];
    if (sharedRecent && Date.now() - sharedRecent.savedAt < 8000) {
      return {
        discoverMap: { ...(sharedRecent.prefs || {}) },
        hideFavorites: typeof sharedRecent.hideFavs === 'boolean' ? sharedRecent.hideFavs : null,
        navOrder: parseNavOrderValue(sharedRecent.navOrder)
      };
    }
    if (
      recentSavedPrefs.uid === uid &&
      recentSavedPrefs.prefs &&
      Date.now() - recentSavedPrefs.savedAt < 8000
    ) {
      return {
        discoverMap: { ...recentSavedPrefs.prefs },
        hideFavorites: typeof recentSavedPrefs.hideFavs === 'boolean' ? recentSavedPrefs.hideFavs : null,
        navOrder: parseNavOrderValue(recentSavedPrefs.navOrder)
      };
    }
    if (
      !force &&
      homePrefsCache.uid === uid &&
      homePrefsCache.prefs &&
      Date.now() - homePrefsCache.fetchedAt < 15000
    ) {
      return {
        discoverMap: { ...homePrefsCache.prefs },
        hideFavorites: homePrefsCache.hideFavs,
        navOrder: parseNavOrderValue(homePrefsCache.navOrder)
      };
    }
    if (
      force &&
      homePrefsCache.uid === uid &&
      homePrefsCache.prefs &&
      Date.now() - homePrefsCache.fetchedAt < 1500
    ) {
      return {
        discoverMap: { ...homePrefsCache.prefs },
        hideFavorites: homePrefsCache.hideFavs,
        navOrder: parseNavOrderValue(homePrefsCache.navOrder)
      };
    }
    if (homePrefsCache.uid === uid && homePrefsCache.promise) {
      return homePrefsCache.promise;
    }

    const client = getApiClient();
    const localMap = readLocalDiscoverMap(uid);
    const localHideFavs = readLocalHideFavs(uid);
    const localNavOrder = readLocalNavOrder(uid);
    if (!client || !client.accessToken?.()) {
      return { discoverMap: localMap, hideFavorites: localHideFavs, navOrder: localNavOrder };
    }

    const promise = (async () => {
      let resolved = localMap;
      let resolvedHideFavs = localHideFavs;
      let resolvedNavOrder = localNavOrder;
      let fetchedOk = false;
      try {
        const token = client.accessToken();
        const url = client.getUrl('DisplayPreferences/usersettings', {
          userId: uid,
          client: 'emby'
        });
        const resp = await fetch(url, {
          method: 'GET',
          headers: {
            Authorization: 'MediaBrowser Token="' + token + '"',
            'X-Emby-Token': token,
            Accept: 'application/json'
          }
        });
        if (resp.ok) {
          fetchedOk = true;
          const data = await resp.json().catch(() => null);
          const fromServer = parseDiscoverCustomPref(data?.CustomPrefs);
          if (fromServer !== null) {
            resolved = fromServer;
            writeLocalDiscoverMap(uid, resolved);
            sharedPrefsState.discoverMapByUid[uid] = { ...resolved };
          }
          const fromServerHide = parseHideFavsPref(data?.CustomPrefs);
          resolvedHideFavs = fromServerHide;
          if (fromServerHide !== null) {
            sharedPrefsState.explicitHideFavsByUid[uid] = fromServerHide;
          }
          const fromServerNavOrder = parseNavOrderPref(data?.CustomPrefs);
          if (fromServerNavOrder !== null) {
            resolvedNavOrder = fromServerNavOrder;
            writeLocalNavOrder(uid, fromServerNavOrder);
            sharedPrefsState.navOrderByUid[uid] = fromServerNavOrder;
            const activeUid = getApiClient()?.getCurrentUserId?.() || getBootUserId();
            if (activeUid === uid) ensureNavEntries();
          }
        }
      } catch {}
      homePrefsCache = {
        uid: fetchedOk ? uid : null,
        fetchedAt: fetchedOk ? Date.now() : 0,
        prefs: fetchedOk ? resolved : null,
        hideFavs: fetchedOk ? resolvedHideFavs : null,
        navOrder: fetchedOk ? resolvedNavOrder : null,
        promise: null
      };
      return { discoverMap: { ...resolved }, hideFavorites: resolvedHideFavs, navOrder: resolvedNavOrder };
    })();

    homePrefsCache = { uid, fetchedAt: 0, prefs: homePrefsCache.prefs, hideFavs: homePrefsCache.hideFavs, navOrder: homePrefsCache.navOrder, promise };
    return promise;
  }

  async function fetchDiscoverHomeMap(uid, force = false) {
    const res = await fetchUserHomePrefs(uid, force);
    return res.discoverMap;
  }

  async function persistDiscoverHomeMap(uid, discoverMap, hideFavorites, navOrder) {
    const client = getApiClient();
    if (!uid || !client || !client.accessToken?.()) return;
    try {
      const token = client.accessToken();
      const url = client.getUrl('DisplayPreferences/usersettings', {
        userId: uid,
        client: 'emby'
      });
      const getResp = await fetch(url, {
        method: 'GET',
        headers: {
          Authorization: 'MediaBrowser Token="' + token + '"',
          'X-Emby-Token': token,
          Accept: 'application/json'
        }
      });
      if (!getResp.ok) return;
      const prefs = await getResp.json().catch(() => null);
      if (!prefs || typeof prefs !== 'object') return;
      prefs.CustomPrefs = prefs.CustomPrefs && typeof prefs.CustomPrefs === 'object' ? prefs.CustomPrefs : {};

      const clean = {};
      for (let i = 0; i < 10; i++) {
        const key = String(i);
        const v = discoverMap[key];
        if (typeof v === 'string' && v.startsWith(HOME_VALUE_PREFIX)) {
          clean[key] = v;
          prefs.CustomPrefs['homesection' + i] = 'none';
          try { localStorage.setItem(uid + '-homesection' + i, 'none'); } catch {}
        }
      }
      prefs.CustomPrefs[CUSTOM_PREF_KEY] = JSON.stringify(clean);
      sharedPrefsState.discoverMapByUid[uid] = { ...clean };
      if (typeof hideFavorites === 'boolean') {
        prefs.CustomPrefs[HIDE_FAVS_PREF_KEY] = hideFavorites ? 'true' : 'false';
      }
      const cleanNavOrder = parseNavOrderValue(navOrder);
      if (cleanNavOrder !== null) {
        prefs.CustomPrefs[NAV_ORDER_PREF_KEY] = String(cleanNavOrder);
        sharedPrefsState.navOrderByUid[uid] = cleanNavOrder;
      }

      await fetch(url, {
        method: 'POST',
        headers: {
          Authorization: 'MediaBrowser Token="' + token + '"',
          'X-Emby-Token': token,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(prefs)
      });
      homePrefsCache = {
        uid,
        fetchedAt: Date.now(),
        prefs: clean,
        hideFavs: typeof hideFavorites === 'boolean' ? hideFavorites : homePrefsCache.hideFavs,
        navOrder: cleanNavOrder !== null ? cleanNavOrder : homePrefsCache.navOrder,
        promise: null
      };
    } catch {}
  }

  function injectHideFavoritesCheckbox(form) {
    if (!form) return null;
    const existing = form.querySelector('#' + HIDE_FAVS_INPUT_ID);
    if (existing) return existing;

    const wrap = document.createElement('div');
    wrap.className = 'checkboxContainer checkboxContainer-withDescription';
    wrap.dataset.jfHideFavsWrap = '1';
    wrap.innerHTML =
      '<label class="emby-checkbox-label">' +
        '<input id="' + HIDE_FAVS_INPUT_ID + '" type="checkbox" is="emby-checkbox" />' +
        '<span>Hide Favorites in navigation</span>' +
      '</label>' +
      '<div class="fieldDescription checkboxFieldDescription">' +
        'Hides the Favorites link from the top bar and sidebar across your devices.' +
      '</div>';

    const latestCheckbox = form.querySelector('.chkHidePlayedFromLatest');
    const latestSection = latestCheckbox?.closest('.verticalSection');
    if (latestSection) {
      latestSection.appendChild(wrap);
    } else {
      const firstSelectWrap = form.querySelector('#selectHomeSection1')?.closest('.selectContainer');
      if (firstSelectWrap?.parentNode) {
        firstSelectWrap.parentNode.insertBefore(wrap, firstSelectWrap);
      } else {
        form.appendChild(wrap);
      }
    }

    const input = wrap.querySelector('#' + HIDE_FAVS_INPUT_ID);
    if (input && !input.dataset.jfDiscoverBound) {
      input.dataset.jfDiscoverBound = '1';
      input.addEventListener('change', () => {
        input.dataset.jfDiscoverUserEdited = '1';
      });
    }
    return input;
  }

  function injectDiscoverLibraryOrderItem(root, savedNavOrder) {
    if (!root) return null;
    const list = root.querySelector('.viewOrderList');
    if (!list) return null;
    const nativeItems = Array.from(list.querySelectorAll('.viewItem'));
    if (!nativeItems.length) return null;

    if (!list.dataset.jfDiscoverOrderBound) {
      list.dataset.jfDiscoverOrderBound = '1';
      list.addEventListener('click', (e) => {
        const upBtn = e.target?.closest?.('.btnViewItemUp');
        const downBtn = e.target?.closest?.('.btnViewItemDown');
        if (!upBtn && !downBtn) return;
        const discoverRow = e.target?.closest?.(`[${NAV_ORDER_ITEM_ATTR}="1"]`);
        if (discoverRow && discoverRow.parentNode === list) {
          e.preventDefault();
          e.stopPropagation();
          if (upBtn && discoverRow.previousElementSibling) {
            list.insertBefore(discoverRow, discoverRow.previousElementSibling);
          } else if (downBtn && discoverRow.nextElementSibling) {
            list.insertBefore(discoverRow.nextElementSibling, discoverRow);
          }
          list.dataset.jfDiscoverNavOrderEdited = '1';
          return;
        }
        // Native .viewItem moved via Jellyfin's handler; preserve Discover's new relative position until Save
        if (list.querySelector(`[${NAV_ORDER_ITEM_ATTR}="1"]`)) {
          list.dataset.jfDiscoverNavOrderEdited = '1';
        }
      }, true);
    }

    let row = list.querySelector(`[${NAV_ORDER_ITEM_ATTR}="1"]`);
    if (!row) {
      row = document.createElement('div');
      // Intentionally omit .viewItem so Jellyfin's native OrderedViews save ignores this synthetic row
      row.className = 'listItem jf-discover-view-item';
      row.setAttribute(NAV_ORDER_ITEM_ATTR, '1');
      row.innerHTML =
        '<span class="material-icons listItemIcon explore" aria-hidden="true"></span>' +
        '<div class="listItemBody"><div>Discover</div></div>' +
        '<button type="button" is="paper-icon-button-light" class="btnViewItemUp btnViewItemMove autoSize" title="Up">' +
          '<span class="material-icons keyboard_arrow_up" aria-hidden="true"></span>' +
        '</button>' +
        '<button type="button" is="paper-icon-button-light" class="btnViewItemDown btnViewItemMove autoSize" title="Down">' +
          '<span class="material-icons keyboard_arrow_down" aria-hidden="true"></span>' +
        '</button>';
    }

    if (list.dataset.jfDiscoverNavOrderEdited !== '1') {
      const targetIdx = parseNavOrderValue(savedNavOrder);
      const clampedIdx = targetIdx === null ? 0 : Math.min(targetIdx, nativeItems.length);
      const refNode = nativeItems[clampedIdx] || null;
      if (row.parentNode !== list || row.nextElementSibling !== refNode) {
        list.insertBefore(row, refNode);
      }
    }
    return row;
  }

  function injectHomePrefsOptions(selects, curatedList) {
    const options = buildHomeOptionList(curatedList);
    const sig = options.map((o) => o.value).join('|');

    for (const select of selects) {
      if (select.dataset.jfDiscoverSig === sig && select.querySelector(`[${HOME_OPTGROUP_ATTR}="1"]`)) {
        continue;
      }

      const prevValue = select.value;
      const existingGroup = select.querySelector(`[${HOME_OPTGROUP_ATTR}="1"]`);
      if (existingGroup) existingGroup.remove();

      const group = document.createElement('optgroup');
      group.label = 'Discover';
      group.setAttribute(HOME_OPTGROUP_ATTR, '1');
      for (const optDef of options) {
        const opt = document.createElement('option');
        opt.value = optDef.value;
        opt.textContent = optDef.dropdownLabel;
        group.appendChild(opt);
      }

      const noneOpt = Array.from(select.children).find(
        (n) => n.tagName === 'OPTION' && (n.value === 'none' || n.getAttribute('value') === 'none')
      );
      if (noneOpt) {
        select.insertBefore(group, noneOpt);
      } else {
        select.appendChild(group);
      }
      select.dataset.jfDiscoverSig = sig;

      if (prevValue && select.value !== prevValue) {
        const hasPrev = Array.from(select.options).some((o) => o.value === prevValue);
        if (hasPrev) select.value = prevValue;
      }

      if (!select.dataset.jfDiscoverBound) {
        select.dataset.jfDiscoverBound = '1';
        select.addEventListener('change', () => {
          select.dataset.jfDiscoverUserEdited = '1';
        });
      }
    }
  }

  function applySavedDiscoverHomePrefs(selects, discoverMap) {
    for (const select of selects) {
      if (select.dataset.jfDiscoverUserEdited === '1') continue;
      const match = /^selectHomeSection(\d+)$/.exec(select.id || '');
      if (!match) continue;
      const idx = String(Number(match[1]) - 1);
      const saved = discoverMap[idx];
      if (!saved || !saved.startsWith(HOME_VALUE_PREFIX)) continue;
      const hasOpt = Array.from(select.options).some((o) => o.value === saved);
      if (hasOpt && select.value !== saved) {
        select.value = saved;
      }
    }
  }

  let persistTimer = null;
  let prefsLoadSeq = 0;
  let prefsReapplyTimers = [];

  function clearPrefsReapplyTimers() {
    for (const id of prefsReapplyTimers) clearTimeout(id);
    prefsReapplyTimers = [];
  }

  function bindHomePrefsForm(selects, targetUid) {
    const form = selects[0]?.closest('form');
    if (!form || form.dataset.jfDiscoverSubmitBound) return;
    form.dataset.jfDiscoverSubmitBound = '1';
    form.addEventListener('submit', () => {
      prefsLoadSeq++;
      clearPrefsReapplyTimers();
      ensureUpdatePrefsHook();
      const discoverMap = {};
      for (let i = 1; i <= 10; i++) {
        const sel = form.querySelector('#selectHomeSection' + i);
        if (sel) {
          const v = sel.value || '';
          if (v.startsWith(HOME_VALUE_PREFIX)) {
            discoverMap[String(i - 1)] = v;
          }
          delete sel.dataset.jfDiscoverUserEdited;
        }
      }
      const hideFavInput = form.querySelector('#' + HIDE_FAVS_INPUT_ID);
      const hideFavs = hideFavInput ? Boolean(hideFavInput.checked) : null;
      if (hideFavInput) delete hideFavInput.dataset.jfDiscoverUserEdited;

      const orderList = form.querySelector('.viewOrderList');
      const orderRow = orderList?.querySelector(`[${NAV_ORDER_ITEM_ATTR}="1"]`);
      let navOrder = null;
      if (orderList && orderRow) {
        const idx = Array.from(orderList.children).indexOf(orderRow);
        if (idx >= 0) navOrder = idx;
        delete orderList.dataset.jfDiscoverNavOrderEdited;
      }

      const uid = getPrefsTargetUserId() || targetUid;
      if (uid) {
        writeLocalDiscoverMap(uid, discoverMap);
        const activeUid = getApiClient()?.getCurrentUserId?.() || getBootUserId();
        if (typeof hideFavs === 'boolean') {
          writeLocalHideFavs(uid, hideFavs);
          sharedPrefsState.explicitHideFavsByUid[uid] = hideFavs;
          if (activeUid === uid) {
            applyHideFavoritesClass(hideFavs);
          }
        }
        if (navOrder !== null) {
          writeLocalNavOrder(uid, navOrder);
          sharedPrefsState.navOrderByUid[uid] = navOrder;
          if (activeUid === uid) {
            ensureNavEntries();
          }
        }
        const now = Date.now();
        sharedPrefsState.discoverMapByUid[uid] = { ...discoverMap };
        const saveEntry = { savedAt: now, prefs: discoverMap, hideFavs, navOrder, flushedByHook: false };
        sharedPrefsState.recentSaveByUid[uid] = saveEntry;
        recentSavedPrefs = { uid, savedAt: now, prefs: discoverMap, hideFavs, navOrder };
        homePrefsCache = { uid: null, fetchedAt: 0, prefs: null, hideFavs: null, navOrder: null, promise: null };
        if (persistTimer) clearTimeout(persistTimer);
        // Prefer atomic injection via ensureUpdatePrefsHook during Jellyfin's own save;
        // fall back to direct persistence only if UserSettings skipped updateDisplayPreferences.
        persistTimer = setTimeout(() => {
          persistTimer = null;
          if (!saveEntry.flushedByHook) {
            persistDiscoverHomeMap(uid, discoverMap, hideFavs, navOrder);
          }
        }, 850);
      }
    });
  }

  async function enhanceHomePrefsPage() {
    if (!isHomePrefsRoute()) return;
    const activeRoot = getActiveHomePrefsRoot();
    if (!activeRoot) return;
    const selects = Array.from(activeRoot.querySelectorAll('select[id^="selectHomeSection"]'));
    if (!selects.length) return;

    const myLoadSeq = ++prefsLoadSeq;
    clearPrefsReapplyTimers();
    ensureUpdatePrefsHook();
    const form = selects[0]?.closest('form');
    const targetUid = getPrefsTargetUserId();
    const signedInUid = getApiClient()?.getCurrentUserId?.() || null;

    injectHomePrefsOptions(selects, curatedShelves);
    const hideFavInput = injectHideFavoritesCheckbox(form);
    injectDiscoverLibraryOrderItem(activeRoot, targetUid ? readLocalNavOrder(targetUid) : null);
    bindHomePrefsForm(selects, targetUid);
    if (targetUid) {
      applySavedDiscoverHomePrefs(selects, readLocalDiscoverMap(targetUid));
      if (hideFavInput && hideFavInput.dataset.jfDiscoverUserEdited !== '1') {
        const localHideFavs = readLocalHideFavs(targetUid);
        if (localHideFavs !== null) {
          hideFavInput.checked = localHideFavs;
        } else if (discoverMetaState.uid === signedInUid && discoverMetaState.data) {
          hideFavInput.checked = Boolean(discoverMetaState.data.hideFavoritesLink);
        }
      }
    }

    if (!signedInUid) return;
    try {
      const [meta, userPrefs] = await Promise.all([
        ensureDiscoverMeta(signedInUid).catch(() => ({ configured: false, hideFavoritesLink: false, curatedShelves: [] })),
        targetUid ? fetchUserHomePrefs(targetUid, true) : Promise.resolve({ discoverMap: {}, hideFavorites: null })
      ]);
      if (!isHomePrefsRoute()) return;
      const discoverMap = userPrefs.discoverMap || {};
      const effectiveHideFavs = resolveEffectiveHideFavorites(userPrefs.hideFavorites, meta);
      const resolvedNavOrder = parseNavOrderValue(userPrefs.navOrder) ?? (targetUid ? readLocalNavOrder(targetUid) : null);
      if (targetUid) {
        writeLocalHideFavs(targetUid, effectiveHideFavs);
        if (resolvedNavOrder !== null) writeLocalNavOrder(targetUid, resolvedNavOrder);
        if (targetUid === signedInUid) {
          applyHideFavoritesClass(effectiveHideFavs);
          ensureNavEntries();
        }
      }
      const freshRoot = getActiveHomePrefsRoot();
      if (!freshRoot) return;
      const freshSelects = Array.from(freshRoot.querySelectorAll('select[id^="selectHomeSection"]'));
      if (!freshSelects.length) return;
      const freshForm = freshSelects[0]?.closest('form');
      injectHomePrefsOptions(freshSelects, meta.curatedShelves || []);
      applySavedDiscoverHomePrefs(freshSelects, discoverMap);
      const freshHideFavInput = injectHideFavoritesCheckbox(freshForm);
      if (freshHideFavInput && freshHideFavInput.dataset.jfDiscoverUserEdited !== '1') {
        freshHideFavInput.checked = effectiveHideFavs;
      }
      injectDiscoverLibraryOrderItem(freshRoot, resolvedNavOrder);
      // Jellyfin's async loadData() may set select.value / .viewOrderList shortly after DOM insert; re-apply after it settles.
      const reapplyAfterLoad = () => {
        if (myLoadSeq !== prefsLoadSeq || !isHomePrefsRoute()) return;
        const r = getActiveHomePrefsRoot();
        if (!r) return;
        const laterSelects = Array.from(r.querySelectorAll('select[id^="selectHomeSection"]'));
        if (laterSelects.length) applySavedDiscoverHomePrefs(laterSelects, discoverMap);
        const laterHideFavInput = r.querySelector('#' + HIDE_FAVS_INPUT_ID);
        if (laterHideFavInput && laterHideFavInput.dataset.jfDiscoverUserEdited !== '1') {
          laterHideFavInput.checked = effectiveHideFavs;
        }
        injectDiscoverLibraryOrderItem(r, resolvedNavOrder);
      };
      prefsReapplyTimers.push(setTimeout(reapplyAfterLoad, 250));
      prefsReapplyTimers.push(setTimeout(reapplyAfterLoad, 750));
    } catch {}
  }

  function scheduleHomePrefsSync() {
    if (homePrefsSyncScheduled || !isHomePrefsRoute()) return;
    homePrefsSyncScheduled = true;
    requestAnimationFrame(() => {
      homePrefsSyncScheduled = false;
      enhanceHomePrefsPage();
    });
  }

  function createHomeSectionHeader(title) {
    const head = el('div', 'sectionTitleContainer sectionTitleContainer-cards padded-left');
    const link = document.createElement('a');
    link.setAttribute('is', 'emby-linkbutton');
    link.className = 'button-flat button-flat-mini sectionTitleTextButton emby-button';
    link.href = ROUTE_HASH;
    link.addEventListener('click', (e) => {
      e.preventDefault();
      if (window.location.hash !== ROUTE_HASH) window.location.hash = ROUTE_HASH;
      else syncRoute();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
    link.append(el('h2', 'sectionTitle sectionTitle-cards', title));
    const chev = el('span', 'material-icons chevron_right');
    chev.setAttribute('aria-hidden', 'true');
    link.append(chev);
    head.append(link);
    return head;
  }

  function mountHomeDiscoverShelf(targetEl, parsed, curatedList, seq) {
    targetEl._jfHomeSeq = seq;
    targetEl.classList.add('verticalSection', 'jf-home-discover');
    targetEl.classList.remove('hide');
    targetEl.replaceChildren();

    if (parsed.kind === 'curated') {
      const shelf = (curatedList || []).find((s) => s.id === parsed.id);
      const skipped = getHidden();
      const visible = shelf ? shelf.items.filter((it) => !skipped.has(it.type + ':' + it.id)) : [];
      if (!shelf || !visible.length) {
        targetEl.classList.add('hide');
        return null;
      }

      const wrap = el('div', 'jf-rail-wrap');
      const rail = el('div', 'jf-rail');
      for (const item of visible) rail.append(createCard(item));
      wrap.append(rail);
      wireScrollArrows(wrap, rail);

      targetEl.append(createHomeSectionHeader(shelf.title), wrap);
      return null;
    }

    const wrap = el('div', 'jf-rail-wrap');
    const rail = el('div', 'jf-rail');
    for (let i = 0; i < 7; i++) rail.append(el('div', 'jf-skel'));
    wrap.append(rail);
    const updateArrows = wireScrollArrows(wrap, rail);
    targetEl.append(createHomeSectionHeader(parsed.title), wrap);

    let page = 1;
    let started = false;
    const seenIds = new Set();

    const loadPage = async (moreBtn) => {
      if (moreBtn) {
        moreBtn.disabled = true;
        moreBtn.textContent = 'Loading…';
      }
      try {
        const data = await api(
          'browse?' + new URLSearchParams({ type: parsed.type, shelf: parsed.shelf, page: String(page) })
        );
        if (targetEl._jfHomeSeq !== seq || !targetEl.isConnected) return;
        if (page === 1) rail.replaceChildren();
        moreBtn?.remove();

        const skipped = getHidden();
        let added = 0;
        for (const item of data.items) {
          const key = item.type + ':' + item.id;
          if (seenIds.has(key) || skipped.has(key)) continue;
          seenIds.add(key);
          rail.append(createCard(item));
          added++;
        }

        if (page === 1 && added === 0) {
          if (data.more) {
            page++;
            return loadPage(null);
          }
          targetEl.classList.add('hide');
          return;
        }

        if (data.more && page < 5) {
          const btn = el('button', 'jf-more-card', '+ Load more');
          btn.type = 'button';
          btn.onclick = () => {
            page++;
            loadPage(btn);
          };
          rail.append(btn);
        }
        requestAnimationFrame(updateArrows);
      } catch (err) {
        if (targetEl._jfHomeSeq !== seq || !targetEl.isConnected) return;
        if (page === 1) {
          rail.replaceChildren(el('p', 'jf-shelf-msg', err.message));
        } else if (moreBtn) {
          moreBtn.disabled = false;
          moreBtn.textContent = 'Retry';
        }
      }
    };

    targetEl._triggerHomeLoad = () => {
      if (started) return;
      started = true;
      loadPage(null);
    };
    return targetEl;
  }

  function findActiveHomeContainer() {
    const page = document.querySelector('#indexPage:not(.hide), .homePage:not(.hide)');
    if (!page) return null;
    if (page.querySelector('#favoritesTab.is-active, .pageTabContent[data-index="1"].is-active')) {
      return null;
    }
    return (
      page.querySelector('#homeTab.is-active .homeSectionsContainer') ||
      page.querySelector('#homeTab:not(.hide) .homeSectionsContainer') ||
      page.querySelector('.homeSectionsContainer')
    );
  }

  function clearHomeDiscoverSlot(slotEl) {
    slotEl.replaceChildren();
    slotEl.classList.remove('jf-home-discover');
    delete slotEl.dataset.jfDiscoverSlot;
    delete slotEl.dataset.jfDiscoverKey;
    delete slotEl.dataset.jfDiscoverUid;
    delete slotEl._triggerHomeLoad;
    delete slotEl._jfHomeSeq;
  }

  async function syncHomeDiscoverSections() {
    if (!isHomeRoute()) return;
    const client = getApiClient();
    const uid = client?.getCurrentUserId?.();
    if (!uid) return;
    const container = findActiveHomeContainer();
    if (!container) return;

    account = uid;
    let meta;
    let discoverMap;
    try {
      [meta, discoverMap] = await Promise.all([
        ensureDiscoverMeta(uid),
        fetchDiscoverHomeMap(uid)
      ]);
    } catch {
      return;
    }

    if (!isHomeRoute() || !container.isConnected) return;

    const activeSlots = [];
    if (meta.configured) {
      for (let i = 0; i < 10; i++) {
        const parsed = parseHomeValue(discoverMap[String(i)]);
        if (parsed) activeSlots.push({ index: i, parsed });
      }
    }

    const isHssActive = Boolean(container.querySelector(':scope > [data-page]'));
    const hasNativeSlots = !isHssActive && Boolean(container.querySelector(':scope > .section0'));

    if (!hasNativeSlots && !isHssActive) return;

    const toObserve = [];

    if (hasNativeSlots) {
      // Clean up any fallback HSS nodes if user disabled Home Screen Sections
      for (const stale of container.querySelectorAll(':scope > [data-jf-discover-hss-slot]')) {
        stale.remove();
      }
      const activeByIndex = new Map(activeSlots.map((s) => [s.index, s.parsed]));
      for (let i = 0; i < 10; i++) {
        const slotEl = container.querySelector(':scope > .section' + i);
        if (!slotEl) continue;
        const parsed = activeByIndex.get(i);
        if (!parsed) {
          if (slotEl.dataset.jfDiscoverSlot === String(i)) {
            clearHomeDiscoverSlot(slotEl);
          }
          continue;
        }
        if (
          slotEl.dataset.jfDiscoverKey === parsed.value &&
          slotEl.dataset.jfDiscoverUid === uid &&
          slotEl.childElementCount > 0
        ) {
          continue;
        }
        const slotSeq = ++homeRenderSeq;
        slotEl.dataset.jfDiscoverSlot = String(i);
        slotEl.dataset.jfDiscoverKey = parsed.value;
        slotEl.dataset.jfDiscoverUid = uid;
        const dynNode = mountHomeDiscoverShelf(slotEl, parsed, meta.curatedShelves, slotSeq);
        if (dynNode) toObserve.push(dynNode);
      }
    } else if (isHssActive) {
      // Home Screen Sections (Modular Home) is overriding Jellyfin's native slots:
      // never overwrite its [data-page] sections; insert our Discover shelves safely alongside them.
      const desiredMap = new Map(activeSlots.map((s) => [String(s.index), s.parsed]));
      for (const existing of container.querySelectorAll(':scope > [data-jf-discover-hss-slot]')) {
        const idxStr = existing.dataset.jfDiscoverHssSlot;
        const desired = desiredMap.get(idxStr);
        if (!desired || existing.dataset.jfDiscoverKey !== desired.value || existing.dataset.jfDiscoverUid !== uid) {
          existing.remove();
        }
      }
      for (const { index, parsed } of activeSlots) {
        const existing = container.querySelector(`:scope > [data-jf-discover-hss-slot="${index}"]`);
        if (existing) continue;
        const slotSeq = ++homeRenderSeq;
        const wrapper = el('div', 'verticalSection jf-home-discover');
        wrapper.dataset.jfDiscoverHssSlot = String(index);
        wrapper.dataset.jfDiscoverSlot = String(index);
        wrapper.dataset.jfDiscoverKey = parsed.value;
        wrapper.dataset.jfDiscoverUid = uid;
        const refNode = container.children[index] || null;
        container.insertBefore(wrapper, refNode);
        const dynNode = mountHomeDiscoverShelf(wrapper, parsed, meta.curatedShelves, slotSeq);
        if (dynNode) toObserve.push(dynNode);
      }
    }

    if (toObserve.length) {
      if (!homeShelfObserver && typeof IntersectionObserver === 'function') {
        homeShelfObserver = new IntersectionObserver(
          (entries) => {
            for (const entry of entries) {
              if (entry.isIntersecting) {
                entry.target._triggerHomeLoad?.();
                homeShelfObserver.unobserve(entry.target);
              }
            }
          },
          { root: null, rootMargin: '450px 0px' }
        );
      }
      for (let i = 0; i < toObserve.length; i++) {
        if (i < 3 || !homeShelfObserver) toObserve[i]._triggerHomeLoad?.();
        else homeShelfObserver.observe(toObserve[i]);
      }
    }
  }

  function scheduleHomeSync() {
    if (homeSyncScheduled || !isHomeRoute()) return;
    homeSyncScheduled = true;
    requestAnimationFrame(() => {
      homeSyncScheduled = false;
      syncHomeDiscoverSections();
    });
  }

  async function syncEffectiveHideFavorites(uid) {
    if (!uid) return;
    ensureUpdatePrefsHook();
    const [meta, userPrefs] = await Promise.all([
      ensureDiscoverMeta(uid).catch(() => ({ configured: false, hideFavoritesLink: false, curatedShelves: [] })),
      fetchUserHomePrefs(uid).catch(() => ({ discoverMap: {}, hideFavorites: readLocalHideFavs(uid) }))
    ]);
    const effective = resolveEffectiveHideFavorites(userPrefs.hideFavorites, meta);
    writeLocalHideFavs(uid, effective);
    const activeUid = getApiClient()?.getCurrentUserId?.() || getBootUserId();
    if (activeUid === uid) {
      applyHideFavoritesClass(effective);
    }
  }

  let authPollTimer = null;
  let authPollCount = 0;

  function scheduleAuthSync() {
    if (authPollTimer || configLoadedFor || authPollCount >= 40) return;
    authPollCount++;
    authPollTimer = setTimeout(() => {
      authPollTimer = null;
      syncPublicConfig();
      if (configLoadedFor) {
        if (isHomePrefsRoute()) scheduleHomePrefsSync();
        else if (isHomeRoute()) scheduleHomeSync();
      } else {
        scheduleAuthSync();
      }
    }, 250);
  }

  async function syncPublicConfig() {
    const client = getApiClient();
    const uid = client?.getCurrentUserId?.();
    if (!uid) {
      if (!getBootUserId()) {
        configLoadedFor = null;
        applyHideFavoritesClass(false);
      }
      scheduleAuthSync();
      return;
    }
    authPollCount = 0;
    if (authPollTimer) {
      clearTimeout(authPollTimer);
      authPollTimer = null;
    }
    if (configLoadedFor === uid) return;
    configLoadedFor = uid;
    const localVal = readLocalHideFavs(uid);
    if (localVal !== null) {
      applyHideFavoritesClass(localVal);
    }
    try {
      await syncEffectiveHideFavorites(uid);
    } catch {
      if (configLoadedFor === uid) configLoadedFor = null;
    }
  }

  async function openDiscoverView() {
    ensurePageDom();
    const client = getApiClient();
    const uid = client?.getCurrentUserId?.();
    pageEl.hidden = false;
    document.documentElement.classList.add('jf-discover-active');
    updateNavActiveState();

    if (!uid) {
      statusBanner.hidden = false;
      statusBanner.textContent = 'Sign in to Jellyfin to use Discover.';
      return;
    }

    if (account === uid && shelvesWrap.childElementCount > 0) {
      return;
    }

    account = uid;
    statusBanner.hidden = false;
    statusBanner.textContent = 'Loading Discover…';
    try {
      const meta = await ensureDiscoverMeta(uid);
      if (!meta.configured) {
        shelvesWrap.replaceChildren();
        statusBanner.hidden = false;
        statusBanner.replaceChildren();
        const msg = el('div', '', 'Discover is not configured yet. Open Dashboard, then Plugins, then Discover to enter your Seerr URL and API key, then click Run Setup Check.');
        const btnWrap = el('div', '');
        btnWrap.style.marginTop = '0.85rem';
        const settingsBtn = document.createElement('button');
        settingsBtn.type = 'button';
        settingsBtn.className = 'jf-btn jf-btn--primary';
        settingsBtn.textContent = 'Open Discover settings';
        settingsBtn.addEventListener('click', () => {
          closeDiscoverView();
          window.location.hash = '#/configurationpage?name=Discover';
        });
        btnWrap.append(settingsBtn);
        statusBanner.append(msg, btnWrap);
        return;
      }
      curatedShelves = meta.curatedShelves || [];
      renderAll();
    } catch (err) {
      statusBanner.hidden = false;
      statusBanner.textContent = err.message;
    }
  }

  function closeDiscoverView() {
    if (pageEl) {
      pageEl.hidden = true;
    }
    if (dialog?.open) dialog.close();
    document.documentElement.classList.remove('jf-discover-active');
    updateNavActiveState();
  }

  function syncRoute() {
    if (manageHomeSections) syncPublicConfig();
    if (isDiscoverRoute()) {
      openDiscoverView();
    } else {
      closeDiscoverView();
      if (manageHomeSections) {
        if (isHomePrefsRoute()) {
          homePrefsCache = { uid: null, fetchedAt: 0, prefs: null, hideFavs: null, promise: null };
          scheduleHomePrefsSync();
        } else if (isHomeRoute()) {
          // Invalidate cached prefs on navigation to Home so freshly saved settings apply immediately.
          homePrefsCache = { uid: null, fetchedAt: 0, prefs: null, hideFavs: null, promise: null };
          scheduleHomeSync();
        }
      }
    }
  }

  function updateNavActiveState() {
    const active = isDiscoverRoute();
    const navLinks = document.querySelectorAll(`[${NAV_ATTR}]`);
    for (const link of navLinks) {
      link.classList.toggle('MuiButton-colorPrimary', active);
      link.classList.toggle('emby-tab-button-active', active);
      if (active) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    }
  }

  function positionDiscoverInMuiBar(muiBar, link) {
    if (!muiBar || !link) return;
    const directBtns = Array.from(muiBar.children).filter(
      (n) => (n.tagName === 'A' || n.tagName === 'BUTTON') && !n.hasAttribute(NAV_ATTR)
    );
    // Index 0 is the server brand / Home link; library links follow it (excluding Favorites)
    const libLinks = directBtns.slice(1).filter((n) => {
      const href = (n.getAttribute('href') || '').toLowerCase();
      return href !== '#/home?tab=1' && !href.includes('/favorites');
    });
    const desiredIdx = getEffectiveNavOrder();
    if (!libLinks.length) {
      if (link.parentNode !== muiBar) muiBar.appendChild(link);
      return;
    }
    const clampedIdx = Math.min(Math.max(0, desiredIdx), libLinks.length);
    if (clampedIdx < libLinks.length) {
      const ref = libLinks[clampedIdx];
      if (ref !== link && (link.parentNode !== muiBar || link.nextElementSibling !== ref)) {
        muiBar.insertBefore(link, ref);
      }
    } else {
      const lastLib = libLinks[libLinks.length - 1];
      if (link.parentNode !== muiBar || link.previousElementSibling !== lastLib) {
        const afterLast = lastLib.nextElementSibling === link ? link.nextElementSibling : lastLib.nextElementSibling;
        muiBar.insertBefore(link, afterLast);
      }
    }
  }

  function ensureNavEntries() {
    // 1. Jellyfin 12 modern MUI top bar
    const muiBar = document.querySelector('header.MuiAppBar-root .MuiToolbar-root .MuiStack-root:first-of-type');
    if (muiBar) {
      let link = muiBar.querySelector(`[${NAV_ATTR}]`);
      if (!link) {
        // Avoid duplicating if Custom Tabs already created a Discover link
        const existing = Array.from(muiBar.querySelectorAll('a, button')).find(
          (n) => n.textContent?.trim().toLowerCase() === 'discover'
        );
        if (!existing) {
          const template = muiBar.querySelector('a.MuiButton-root:not(:first-child)') || muiBar.querySelector('a.MuiButton-root');
          if (template) {
            link = template.cloneNode(false);
            link.setAttribute(NAV_ATTR, 'mui');
            link.setAttribute('href', ROUTE_HASH);
            link.classList.remove('MuiButton-colorPrimary');
            link.removeAttribute('aria-current');
            link.textContent = 'Discover';
            link.addEventListener('click', (e) => {
              e.preventDefault();
              if (window.location.hash !== ROUTE_HASH) window.location.hash = ROUTE_HASH;
              else syncRoute();
            });
            positionDiscoverInMuiBar(muiBar, link);
            updateNavActiveState();
          }
        }
      } else {
        positionDiscoverInMuiBar(muiBar, link);
      }
    }

    // 2. Jellyfin 10.11 legacy header tabs
    const legacySlider = document.querySelector('.headerTabs.sectionTabs .emby-tabs-slider');
    if (legacySlider && !legacySlider.querySelector(`[${NAV_ATTR}]`)) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.setAttribute(NAV_ATTR, 'legacy');
      btn.className = 'emby-tab-button emby-button';
      btn.innerHTML = '<div class="emby-button-foreground">Discover</div>';
      btn.onclick = () => {
        window.location.hash = ROUTE_HASH;
      };
      legacySlider.appendChild(btn);
      updateNavActiveState();
    }
  }

  injectStyles();
  if (manageHomeSections) applyBootHideFavorites();
  let lastHash = window.location.hash;
  const checkHashAndSync = () => {
    const h = window.location.hash;
    if (h !== lastHash) {
      lastHash = h;
      syncRoute();
    }
  };
  for (const fnName of ['pushState', 'replaceState']) {
    const orig = window.history[fnName];
    if (typeof orig === 'function') {
      window.history[fnName] = function (...args) {
        const ret = orig.apply(this, args);
        checkHashAndSync();
        return ret;
      };
    }
  }
  const domObserver = new MutationObserver(() => {
    ensureNavEntries();
    checkHashAndSync();
    if (manageHomeSections) {
      syncPublicConfig();
      if (isHomePrefsRoute()) scheduleHomePrefsSync();
      else if (isHomeRoute()) scheduleHomeSync();
    }
  });
  domObserver.observe(document.documentElement, { childList: true, subtree: true });

  window.addEventListener('hashchange', syncRoute);
  window.addEventListener('popstate', syncRoute);
  if (manageHomeSections) document.addEventListener('viewshow', syncRoute);
  ensureNavEntries();
  syncRoute();
})();
