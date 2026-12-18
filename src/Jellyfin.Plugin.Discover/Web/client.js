(() => {
  if (window.__jfDiscoverPluginLoaded) return;
  window.__jfDiscoverPluginLoaded = true;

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
      #${PAGE_ID} {
        --jfd-bg: var(--jf-palette-background-default, #101010);
        --jfd-paper: var(--jf-palette-background-paper, #1c1c20);
        --jfd-text: var(--jf-palette-text-primary, inherit);
        --jfd-text-muted: var(--jf-palette-text-secondary, currentColor);
        --jfd-accent: var(--jf-palette-primary-main, #00a4dc);
        --jfd-accent-text: var(--jf-palette-primary-contrastText, #ffffff);
        --jfd-border: var(--jf-palette-divider, rgba(128, 128, 128, 0.24));
        --jfd-radius: var(--jf-card-borderRadius, 8px);
        --jfd-surface-tint: color-mix(in srgb, var(--jfd-text) 7%, transparent);
        --jfd-surface-hover: color-mix(in srgb, var(--jfd-text) 14%, transparent);

        position: fixed;
        inset: 0;
        z-index: 50;
        overflow-y: auto;
        overflow-x: hidden;
        background: var(--jfd-bg);
        color: var(--jfd-text);
        font-family: inherit;
        padding: 5.25rem 3.5% 5.5rem;
        box-sizing: border-box;
      }
      #${PAGE_ID}[hidden] { display: none !important; }
      #${PAGE_ID} * { box-sizing: border-box; }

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

  function isDiscoverRoute() {
    const h = (window.location.hash || '').toLowerCase();
    return h === ROUTE_HASH || h.startsWith(ROUTE_HASH + '?');
  }

  let pageEl = null;
  let shelvesWrap = null;
  let footerBar = null;
  let statusBanner = null;
  let dialog = null;
  let account = null;
  let curatedShelves = [];
  let shelfObserver = null;
  let renderSeq = 0;
  let configLoadedFor = null;

  const hiddenKey = () => 'jf-discover:' + account;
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

  function ensurePageDom() {
    if (pageEl) return;
    pageEl = el('main');
    pageEl.id = PAGE_ID;
    pageEl.hidden = true;

    statusBanner = el('p', 'jf-shelf-msg');
    statusBanner.role = 'status';
    statusBanner.hidden = true;
    shelvesWrap = el('div', 'jf-shelves');
    footerBar = el('div', 'jf-discover-footer');
    dialog = el('dialog', 'jf-dialog');
    dialog.addEventListener('click', (e) => {
      if (e.target === dialog) dialog.close();
    });

    pageEl.append(statusBanner, shelvesWrap, footerBar, dialog);
    document.body.appendChild(pageEl);
  }

  function updateFooter() {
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
    for (const card of shelvesWrap.querySelectorAll(`[data-item-key="${CSS.escape(itemKey)}"]`)) {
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
    const client = getApiClient();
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

  async function syncPublicConfig() {
    const client = getApiClient();
    const uid = client?.getCurrentUserId?.();
    if (!uid || configLoadedFor === uid) return;
    configLoadedFor = uid;
    try {
      const cfg = await api('public-config');
      document.documentElement.classList.toggle('jf-discover-hide-favs', Boolean(cfg.hideFavoritesLink));
    } catch {
      configLoadedFor = null;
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
      const cfg = await api('public-config');
      if (!cfg.configured) {
        shelvesWrap.replaceChildren();
        statusBanner.hidden = false;
        statusBanner.textContent =
          'Discover is not configured yet. Open Dashboard → Plugins → Discover and enter your Seerr URL and API key.';
        return;
      }
      const res = await api('curated').catch(() => ({ shelves: [] }));
      curatedShelves = Array.isArray(res?.shelves) ? res.shelves : [];
      renderAll();
    } catch (err) {
      statusBanner.hidden = false;
      statusBanner.textContent = err.message;
    }
  }

  function closeDiscoverView() {
    if (pageEl) {
      pageEl.hidden = true;
      if (dialog?.open) dialog.close();
    }
    document.documentElement.classList.remove('jf-discover-active');
    updateNavActiveState();
  }

  function syncRoute() {
    syncPublicConfig();
    if (isDiscoverRoute()) {
      openDiscoverView();
    } else {
      closeDiscoverView();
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

  function ensureNavEntries() {
    // 1. Jellyfin 12 modern MUI top bar
    const muiBar = document.querySelector('header.MuiAppBar-root .MuiToolbar-root .MuiStack-root:first-of-type');
    if (muiBar && !muiBar.querySelector(`[${NAV_ATTR}]`)) {
      // Avoid duplicating if Custom Tabs already created a Discover link
      const existing = Array.from(muiBar.querySelectorAll('a, button')).find(
        (n) => n.textContent?.trim().toLowerCase() === 'discover'
      );
      if (!existing) {
        const template = muiBar.querySelector('a.MuiButton-root:not(:first-child)') || muiBar.querySelector('a.MuiButton-root');
        if (template) {
          const link = template.cloneNode(false);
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
          muiBar.appendChild(link);
          updateNavActiveState();
        }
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
  const domObserver = new MutationObserver(() => {
    ensureNavEntries();
    syncPublicConfig();
  });
  domObserver.observe(document.documentElement, { childList: true, subtree: true });

  window.addEventListener('hashchange', syncRoute);
  window.addEventListener('popstate', syncRoute);
  ensureNavEntries();
  syncRoute();
})();
