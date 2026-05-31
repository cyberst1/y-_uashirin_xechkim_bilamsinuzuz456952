'use strict';

/* =========================================================================
   CyberStudy — Renderer
   ========================================================================= */

const NEWTAB = new URL('newtab.html', location.href).href;
const SEARCH = 'https://www.google.com/search?q=';
const SUGGEST_API = 'https://suggestqueries.google.com/complete/search?client=firefox&q=';

// ---- DOM ----
const $ = (id) => document.getElementById(id);
const tabstrip = $('tabstrip');
const views = $('views');
const omniInput = $('omniInput');
const omniIcon = $('omniIcon');
const suggestionsEl = $('suggestions');
const progressbar = $('progressbar');
const bookmarksBar = $('bookmarksBar');

// ---- Holat ----
let tabs = [];
let activeId = null;
let tabSeq = 0;
let settings = { theme: 'dark', homepage: NEWTAB };
let history = [];
let bookmarks = [];
let downloads = [];
let suggestItems = [];
let suggestSel = -1;

/* =========================================================================
   YORDAMCHI FUNKSIYALAR
   ========================================================================= */
function isNewTab(url) {
  return !url || url === NEWTAB || url === 'about:blank';
}

function faviconFor(url) {
  try {
    const u = new URL(url);
    return `https://www.google.com/s2/favicons?domain=${u.hostname}&sz=32`;
  } catch {
    return '';
  }
}

function prettyUrl(url) {
  if (isNewTab(url)) return '';
  return url;
}

// Kiritilgan matn URL mi yoki qidiruv so'rovimi?
function resolveQuery(text) {
  const t = text.trim();
  if (!t) return NEWTAB;
  // to'liq sxema bilan
  if (/^(https?|file|about|data):/i.test(t)) return t;
  if (/^localhost(:\d+)?(\/.*)?$/i.test(t)) return 'http://' + t;
  // domen ko'rinishi (bo'shliqsiz, nuqtali)
  const looksDomain = /^[^\s]+\.[^\s]{2,}(\/.*)?$/.test(t) && !/\s/.test(t);
  if (looksDomain) return 'https://' + t;
  // aks holda qidiruv
  return SEARCH + encodeURIComponent(t);
}

function toast(msg) {
  const el = $('toast');
  el.textContent = msg;
  el.classList.remove('hidden');
  requestAnimationFrame(() => el.classList.add('show'));
  clearTimeout(toast._t);
  toast._t = setTimeout(() => {
    el.classList.remove('show');
    setTimeout(() => el.classList.add('hidden'), 250);
  }, 2200);
}

function activeTab() {
  return tabs.find((t) => t.id === activeId);
}

/* =========================================================================
   TAB BOSHQARUVI
   ========================================================================= */
function createTab(url = NEWTAB, { activate = true } = {}) {
  const id = ++tabSeq;

  // webview
  const wv = document.createElement('webview');
  wv.setAttribute('src', url);
  wv.setAttribute('allowpopups', 'true');
  wv.setAttribute('partition', 'persist:cyberstudy');
  wv.dataset.id = id;
  views.appendChild(wv);

  // tab element
  const el = document.createElement('div');
  el.className = 'tab';
  el.dataset.id = id;
  el.innerHTML = `
    <span class="favicon"><svg viewBox="0 0 24 24" width="14" height="14"><circle cx="12" cy="12" r="9" stroke="currentColor" stroke-width="1.6" fill="none"/></svg></span>
    <span class="tab-title">Yangi tab</span>
    <span class="tab-close" title="Tabni yopish">
      <svg viewBox="0 0 24 24" width="12" height="12"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>
    </span>`;
  tabstrip.appendChild(el);

  const tab = { id, wv, el, url, title: 'Yangi tab', favicon: '', loading: false };
  tabs.push(tab);

  // tab bosish
  el.addEventListener('click', (e) => {
    if (e.target.closest('.tab-close')) { closeTab(id); return; }
    activateTab(id);
  });
  el.addEventListener('auxclick', (e) => { if (e.button === 1) closeTab(id); });

  wireWebview(tab);
  if (activate) activateTab(id);
  return tab;
}

function wireWebview(tab) {
  const { wv } = tab;

  wv.addEventListener('did-start-loading', () => {
    tab.loading = true;
    updateTabEl(tab);
    if (tab.id === activeId) setProgress(0.15);
  });
  wv.addEventListener('did-stop-loading', () => {
    tab.loading = false;
    updateTabEl(tab);
    if (tab.id === activeId) { setProgress(1); updateNavButtons(); }
  });
  wv.addEventListener('did-navigate', (e) => {
    tab.url = e.url;
    if (tab.id === activeId) { syncOmnibox(); updateNavButtons(); }
  });
  wv.addEventListener('did-navigate-in-page', (e) => {
    if (e.isMainFrame) {
      tab.url = e.url;
      if (tab.id === activeId) { syncOmnibox(); updateNavButtons(); }
    }
  });
  wv.addEventListener('page-title-updated', (e) => {
    tab.title = e.title || tab.title;
    updateTabEl(tab);
    recordHistory(tab);
  });
  wv.addEventListener('page-favicon-updated', (e) => {
    if (e.favicons && e.favicons.length) {
      tab.favicon = e.favicons[0];
      updateTabEl(tab);
      recordHistory(tab);
    }
  });
  wv.addEventListener('did-fail-load', (e) => {
    if (e.errorCode === -3) return; // bekor qilingan
    if (e.isMainFrame && tab.id === activeId) setProgress(1);
  });
  // zoom yangilanishi
  wv.addEventListener('dom-ready', () => {
    if (tab.id === activeId) updateZoomLabel();
  });
}

function activateTab(id) {
  activeId = id;
  tabs.forEach((t) => {
    const on = t.id === id;
    t.el.classList.toggle('active', on);
    t.wv.classList.toggle('active', on);
  });
  const t = activeTab();
  if (t) {
    syncOmnibox();
    updateNavButtons();
    updateZoomLabel();
    setProgress(t.loading ? 0.3 : 1);
  }
  closeFindbar();
}

function closeTab(id) {
  const idx = tabs.findIndex((t) => t.id === id);
  if (idx === -1) return;
  const tab = tabs[idx];
  tab.el.remove();
  tab.wv.remove();
  tabs.splice(idx, 1);

  if (tabs.length === 0) {
    createTab(NEWTAB);
    return;
  }
  if (activeId === id) {
    const next = tabs[Math.min(idx, tabs.length - 1)];
    activateTab(next.id);
  }
}

function updateTabEl(tab) {
  const fav = tab.el.querySelector('.favicon');
  const title = tab.el.querySelector('.tab-title');
  title.textContent = tab.title || prettyUrl(tab.url) || 'Yangi tab';
  if (tab.loading) {
    fav.innerHTML = '<span class="spinner"></span>';
  } else if (tab.favicon) {
    fav.innerHTML = '';
    fav.style.backgroundImage = `url("${tab.favicon}")`;
  } else if (isNewTab(tab.url)) {
    fav.style.backgroundImage = '';
    fav.innerHTML = '<svg viewBox="0 0 24 24" width="13" height="13"><path d="M4 11l8-7 8 7M6 10v9h12v-9" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  } else {
    fav.style.backgroundImage = '';
    fav.innerHTML = '<svg viewBox="0 0 24 24" width="13" height="13"><circle cx="12" cy="12" r="9" stroke="currentColor" stroke-width="1.6" fill="none"/></svg>';
  }
}

/* =========================================================================
   NAVIGATSIYA
   ========================================================================= */
function navigate(url) {
  const t = activeTab();
  if (!t) return;
  t.wv.src = url;
}

function goHome() { navigate(settings.homepage || NEWTAB); }

function updateNavButtons() {
  const t = activeTab();
  if (!t) return;
  let back = false, fwd = false;
  try {
    back = t.wv.canGoBack();
    fwd = t.wv.canGoForward();
  } catch {}
  $('backBtn').disabled = !back;
  $('fwdBtn').disabled = !fwd;
  // xatcho'p holati
  const isMarked = bookmarks.some((b) => b.url === t.url);
  $('bookmarkBtn').classList.toggle('active', isMarked);
}

function syncOmnibox() {
  const t = activeTab();
  if (!t) return;
  if (document.activeElement === omniInput) return;
  omniInput.value = prettyUrl(t.url);
  // xavfsizlik belgisi
  const secure = /^https:/i.test(t.url);
  omniIcon.classList.toggle('secure', secure);
  if (secure) {
    omniIcon.innerHTML = '<svg viewBox="0 0 24 24" width="14" height="14"><rect x="5" y="11" width="14" height="9" rx="2" stroke="currentColor" stroke-width="1.8" fill="none"/><path d="M8 11V8a4 4 0 0 1 8 0v3" stroke="currentColor" stroke-width="1.8" fill="none"/></svg>';
  } else {
    omniIcon.innerHTML = '<svg viewBox="0 0 24 24" width="15" height="15"><circle cx="11" cy="11" r="7" stroke="currentColor" stroke-width="2" fill="none"/><path d="M16 16l4 4" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
  }
}

function setProgress(p) {
  if (p >= 1) {
    progressbar.style.width = '100%';
    setTimeout(() => {
      progressbar.classList.remove('active');
      progressbar.style.width = '0';
    }, 300);
  } else {
    progressbar.classList.add('active');
    progressbar.style.width = Math.max(8, p * 100) + '%';
  }
}

/* =========================================================================
   OMNIBOX + SUGGESTIONS
   ========================================================================= */
omniInput.addEventListener('focus', () => omniInput.select());
omniInput.addEventListener('input', onOmniInput);
omniInput.addEventListener('keydown', onOmniKey);
omniInput.addEventListener('blur', () => setTimeout(hideSuggestions, 150));

function onOmniKey(e) {
  if (e.key === 'Enter') {
    if (suggestSel >= 0 && suggestItems[suggestSel]) {
      applySuggestion(suggestItems[suggestSel]);
    } else {
      navigate(resolveQuery(omniInput.value));
    }
    hideSuggestions();
    activeTab() && activeTab().wv.focus();
  } else if (e.key === 'Escape') {
    syncOmnibox();
    hideSuggestions();
    omniInput.blur();
  } else if (e.key === 'ArrowDown') {
    e.preventDefault();
    moveSuggestion(1);
  } else if (e.key === 'ArrowUp') {
    e.preventDefault();
    moveSuggestion(-1);
  }
}

let suggestTimer = null;
function onOmniInput() {
  const q = omniInput.value.trim();
  if (!q) { hideSuggestions(); return; }

  // mahalliy mosliklar (tarix + xatcho'p)
  const local = [];
  const seen = new Set();
  const lq = q.toLowerCase();
  for (const b of bookmarks) {
    if ((b.url.toLowerCase().includes(lq) || (b.title || '').toLowerCase().includes(lq)) && !seen.has(b.url)) {
      local.push({ type: 'bookmark', text: b.title || b.url, url: b.url });
      seen.add(b.url);
    }
    if (local.length >= 3) break;
  }
  for (const h of history) {
    if (local.length >= 5) break;
    if ((h.url.toLowerCase().includes(lq) || (h.title || '').toLowerCase().includes(lq)) && !seen.has(h.url)) {
      local.push({ type: 'history', text: h.title || h.url, url: h.url });
      seen.add(h.url);
    }
  }

  renderSuggestions(q, local, []);

  // onlayn takliflar (debounce)
  clearTimeout(suggestTimer);
  suggestTimer = setTimeout(() => fetchSuggest(q, local), 120);
}

async function fetchSuggest(q, local) {
  try {
    const res = await fetch(SUGGEST_API + encodeURIComponent(q));
    const data = await res.json();
    const sugg = (data[1] || []).slice(0, 6).map((s) => ({ type: 'search', text: s }));
    if (omniInput.value.trim() === q) renderSuggestions(q, local, sugg);
  } catch {
    /* tarmoq yo'q — mahalliy yetarli */
  }
}

function renderSuggestions(q, local, online) {
  const items = [];
  // birinchi: kiritilgan matnni bevosita ochish
  const direct = resolveQuery(q);
  const isUrl = direct !== SEARCH + encodeURIComponent(q);
  items.push({ type: isUrl ? 'url' : 'search', text: q, url: isUrl ? direct : null, primary: true });

  for (const l of local) items.push(l);
  for (const o of online) {
    if (!items.some((i) => i.text.toLowerCase() === o.text.toLowerCase())) items.push(o);
  }

  suggestItems = items.slice(0, 9);
  suggestSel = -1;

  const iconFor = (t) => {
    if (t === 'bookmark') return '<svg viewBox="0 0 24 24" width="15" height="15"><path d="M6 4h12v16l-6-4-6 4z" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linejoin="round"/></svg>';
    if (t === 'history') return '<svg viewBox="0 0 24 24" width="15" height="15"><path d="M12 7v5l3 2" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linecap="round"/><circle cx="12" cy="12" r="8.5" stroke="currentColor" stroke-width="1.8" fill="none"/></svg>';
    if (t === 'url') return '<svg viewBox="0 0 24 24" width="15" height="15"><circle cx="12" cy="12" r="9" stroke="currentColor" stroke-width="1.7" fill="none"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18" stroke="currentColor" stroke-width="1.4" fill="none"/></svg>';
    return '<svg viewBox="0 0 24 24" width="15" height="15"><circle cx="11" cy="11" r="7" stroke="currentColor" stroke-width="2" fill="none"/><path d="M16 16l4 4" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
  };

  suggestionsEl.innerHTML = suggestItems.map((it, i) => `
    <div class="suggestion" data-i="${i}">
      <span class="s-icon">${iconFor(it.type)}</span>
      <span class="s-text">${escapeHtml(it.text)}</span>
      ${it.url && it.type !== 'url' ? `<span class="s-sub">${escapeHtml(shortUrl(it.url))}</span>` : ''}
    </div>`).join('');

  suggestionsEl.querySelectorAll('.suggestion').forEach((node) => {
    node.addEventListener('mousedown', (e) => {
      e.preventDefault();
      applySuggestion(suggestItems[+node.dataset.i]);
      hideSuggestions();
    });
  });
  suggestionsEl.classList.remove('hidden');
}

function applySuggestion(it) {
  if (!it) return;
  if (it.url) navigate(it.url);
  else if (it.type === 'search') navigate(SEARCH + encodeURIComponent(it.text));
  else navigate(resolveQuery(it.text));
}

function moveSuggestion(dir) {
  const nodes = suggestionsEl.querySelectorAll('.suggestion');
  if (!nodes.length) return;
  suggestSel = (suggestSel + dir + nodes.length) % nodes.length;
  nodes.forEach((n, i) => n.classList.toggle('sel', i === suggestSel));
  const it = suggestItems[suggestSel];
  if (it) omniInput.value = it.url && it.type !== 'search' ? it.url : it.text;
}

function hideSuggestions() {
  suggestionsEl.classList.add('hidden');
  suggestSel = -1;
}

function shortUrl(url) {
  try { return new URL(url).hostname.replace('www.', ''); } catch { return url; }
}
function escapeHtml(s) {
  return String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
}

/* =========================================================================
   TARIX
   ========================================================================= */
function recordHistory(tab) {
  if (isNewTab(tab.url) || /^file:/.test(tab.url)) return;
  const last = history[0];
  if (last && last.url === tab.url) {
    last.title = tab.title;
    last.favicon = tab.favicon || last.favicon;
    last.time = Date.now();
  } else {
    history.unshift({ url: tab.url, title: tab.title, favicon: tab.favicon, time: Date.now() });
    if (history.length > 3000) history.length = 3000;
  }
  saveDebounced('history', history);
}

/* =========================================================================
   XATCHO'PLAR
   ========================================================================= */
function toggleBookmark() {
  const t = activeTab();
  if (!t || isNewTab(t.url)) { toast('Bu sahifani saqlab bo\'lmaydi'); return; }
  const idx = bookmarks.findIndex((b) => b.url === t.url);
  if (idx >= 0) {
    bookmarks.splice(idx, 1);
    toast('Xatcho\'plardan o\'chirildi');
  } else {
    bookmarks.unshift({ url: t.url, title: t.title || t.url, favicon: t.favicon, time: Date.now() });
    toast('Xatcho\'plarga qo\'shildi');
  }
  cyber.store.set('bookmarks', bookmarks);
  updateNavButtons();
  renderBookmarksBar();
}

function renderBookmarksBar() {
  if (bookmarks.length === 0) {
    bookmarksBar.innerHTML = '<span class="empty-hint">Hali xatcho\'plar yo\'q — manzil qatoridagi ★ orqali qo\'shing</span>';
    return;
  }
  bookmarksBar.innerHTML = bookmarks.map((b, i) => `
    <div class="bmk" data-i="${i}" title="${escapeHtml(b.url)}">
      <span class="favicon" style="background-image:url('${b.favicon || faviconFor(b.url)}')"></span>
      <span>${escapeHtml(b.title || shortUrl(b.url))}</span>
    </div>`).join('');
  bookmarksBar.querySelectorAll('.bmk').forEach((node) => {
    node.addEventListener('click', () => navigate(bookmarks[+node.dataset.i].url));
  });
}

/* =========================================================================
   SIDE PANEL (Tarix / Yuklamalar / Xatcho'plar)
   ========================================================================= */
let sideMode = null;

function openSide(mode) {
  sideMode = mode;
  $('sidePanel').classList.remove('hidden');
  $('overlay').classList.remove('hidden');
  $('sideSearch').value = '';
  const titles = { history: 'Tarix', downloads: 'Yuklamalar', bookmarks: "Xatcho'plar" };
  $('sideTitle').textContent = titles[mode];
  $('sideSearch').style.display = mode === 'downloads' ? 'none' : '';
  $('sideClear').style.display = mode === 'downloads' ? 'none' : '';
  renderSide();
}

function closeSide() {
  $('sidePanel').classList.add('hidden');
  $('overlay').classList.add('hidden');
  sideMode = null;
}

function renderSide() {
  const list = $('sideList');
  const q = $('sideSearch').value.trim().toLowerCase();

  if (sideMode === 'downloads') {
    if (downloads.length === 0) { list.innerHTML = '<div class="side-empty">Yuklamalar yo\'q</div>'; return; }
    list.innerHTML = downloads.map(renderDownload).join('');
    bindDownloadActions();
    return;
  }

  const data = sideMode === 'history' ? history : bookmarks;
  let filtered = data.filter((it) =>
    !q || (it.url || '').toLowerCase().includes(q) || (it.title || '').toLowerCase().includes(q));

  if (filtered.length === 0) {
    list.innerHTML = `<div class="side-empty">${q ? 'Hech narsa topilmadi' : 'Hozircha bo\'sh'}</div>`;
    return;
  }

  if (sideMode === 'history') {
    // sana bo'yicha guruhlash
    let html = '';
    let lastLabel = '';
    for (const it of filtered) {
      const label = dayLabel(it.time);
      if (label !== lastLabel) { html += `<div class="side-group-label">${label}</div>`; lastLabel = label; }
      html += sideItemHtml(it);
    }
    list.innerHTML = html;
  } else {
    list.innerHTML = filtered.map(sideItemHtml).join('');
  }
  bindSideItems(filtered);
}

function sideItemHtml(it) {
  return `
    <div class="side-item" data-url="${escapeHtml(it.url)}">
      <span class="favicon" style="background-image:url('${it.favicon || faviconFor(it.url)}')"></span>
      <div class="si-body">
        <div class="si-title">${escapeHtml(it.title || it.url)}</div>
        <div class="si-sub">${escapeHtml(shortUrl(it.url))}</div>
      </div>
      <span class="si-time">${timeLabel(it.time)}</span>
      <button class="si-del" title="O'chirish">
        <svg viewBox="0 0 24 24" width="14" height="14"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>
      </button>
    </div>`;
}

function bindSideItems() {
  $('sideList').querySelectorAll('.side-item').forEach((node) => {
    const url = node.dataset.url;
    node.addEventListener('click', (e) => {
      if (e.target.closest('.si-del')) {
        removeSideItem(url);
        return;
      }
      createTab(url);
      closeSide();
    });
  });
}

function removeSideItem(url) {
  if (sideMode === 'history') {
    history = history.filter((h) => h.url !== url);
    cyber.store.set('history', history);
  } else {
    bookmarks = bookmarks.filter((b) => b.url !== url);
    cyber.store.set('bookmarks', bookmarks);
    renderBookmarksBar();
    updateNavButtons();
  }
  renderSide();
}

/* =========================================================================
   YUKLAMALAR
   ========================================================================= */
function renderDownload(d) {
  const pct = d.totalBytes ? Math.round((d.receivedBytes / d.totalBytes) * 100) : 0;
  let status = '';
  if (d.state === 'completed') status = 'Yakunlandi';
  else if (d.state === 'cancelled') status = 'Bekor qilindi';
  else if (d.state === 'interrupted') status = 'Uzilib qoldi';
  else status = `${fmtBytes(d.receivedBytes)} / ${d.totalBytes ? fmtBytes(d.totalBytes) : '?'}`;

  return `
    <div class="dl-item" data-id="${d.id}">
      <div class="dl-top">
        <svg viewBox="0 0 24 24" width="18" height="18"><path d="M14 3v6h5l-7 8-7-8h5V3z" fill="currentColor" opacity="0.85"/></svg>
        <span class="dl-name" title="${escapeHtml(d.filename)}">${escapeHtml(d.filename)}</span>
      </div>
      ${d.state === 'progressing' ? `<div class="dl-bar"><i style="width:${pct}%"></i></div>` : ''}
      <div class="dl-meta">${status}</div>
      <div class="dl-actions">
        ${d.state === 'progressing'
          ? `<button data-act="${d.paused ? 'resume' : 'pause'}">${d.paused ? 'Davom ettirish' : 'Pauza'}</button>
             <button data-act="cancel">Bekor qilish</button>`
          : d.state === 'completed'
            ? `<button data-act="show">Papkada ko'rsatish</button>`
            : ''}
      </div>
    </div>`;
}

function bindDownloadActions() {
  $('sideList').querySelectorAll('.dl-item').forEach((node) => {
    const id = +node.dataset.id;
    const d = downloads.find((x) => x.id === id);
    node.querySelectorAll('[data-act]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const act = btn.dataset.act;
        if (act === 'show') cyber.downloads.showInFolder(d.savePath);
        else cyber.downloads.control(id, act);
      });
    });
  });
}

function fmtBytes(b) {
  if (!b) return '0 B';
  const u = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(b) / Math.log(1024));
  return (b / Math.pow(1024, i)).toFixed(i ? 1 : 0) + ' ' + u[i];
}

cyber.downloads.onStarted((d) => {
  d.receivedBytes = 0;
  downloads.unshift(d);
  updateDlBadge();
  if (sideMode === 'downloads') renderSide();
  toast('Yuklab olish boshlandi: ' + d.filename);
});
cyber.downloads.onUpdated((u) => {
  const d = downloads.find((x) => x.id === u.id);
  if (!d) return;
  Object.assign(d, u);
  if (sideMode === 'downloads') renderSide();
});
cyber.downloads.onDone((u) => {
  const d = downloads.find((x) => x.id === u.id);
  if (!d) return;
  d.state = u.state;
  d.savePath = u.savePath;
  updateDlBadge();
  if (sideMode === 'downloads') renderSide();
  if (u.state === 'completed') toast('Yuklab olindi: ' + u.filename);
});

function updateDlBadge() {
  const active = downloads.filter((d) => d.state === 'progressing').length;
  const badge = $('dlBadge');
  if (active > 0) { badge.textContent = active; badge.classList.remove('hidden'); }
  else badge.classList.add('hidden');
}

/* =========================================================================
   FIND IN PAGE
   ========================================================================= */
let findResults = { active: 0, total: 0 };

function openFindbar() {
  $('findbar').classList.remove('hidden');
  $('findInput').focus();
  $('findInput').select();
}
function closeFindbar() {
  $('findbar').classList.add('hidden');
  const t = activeTab();
  if (t) try { t.wv.stopFindInPage('clearSelection'); } catch {}
  $('findInput').value = '';
  $('findCount').textContent = '0/0';
}
function doFind(forward = true) {
  const t = activeTab();
  const text = $('findInput').value;
  if (!t || !text) { $('findCount').textContent = '0/0'; return; }
  try { t.wv.findInPage(text, { forward, findNext: false }); } catch {}
}

$('findInput').addEventListener('input', () => doFind(true));
$('findInput').addEventListener('keydown', (e) => {
  if (e.key === 'Enter') doFind(!e.shiftKey);
  else if (e.key === 'Escape') closeFindbar();
});
$('findNext').addEventListener('click', () => doFind(true));
$('findPrev').addEventListener('click', () => doFind(false));
$('findClose').addEventListener('click', closeFindbar);

// found-in-page natijasini har bir webview uchun tinglash uchun delegatsiya
views.addEventListener('found-in-page', (e) => {
  if (e.result) $('findCount').textContent = `${e.result.activeMatchOrdinal}/${e.result.matches}`;
}, true);

/* =========================================================================
   ZOOM
   ========================================================================= */
function setZoom(delta) {
  const t = activeTab();
  if (!t) return;
  let z = 0;
  try { z = t.wv.getZoomFactor(); } catch {}
  if (delta === 0) z = 1;
  else z = Math.min(3, Math.max(0.4, z + delta));
  try { t.wv.setZoomFactor(z); } catch {}
  updateZoomLabel(z);
}
function updateZoomLabel(z) {
  const t = activeTab();
  if (!t) return;
  if (z == null) { try { z = t.wv.getZoomFactor(); } catch { z = 1; } }
  $('zoomLevel').textContent = Math.round(z * 100) + '%';
}

/* =========================================================================
   MAVZU
   ========================================================================= */
function setTheme(mode) {
  settings.theme = mode;
  if (mode === 'system') {
    document.body.dataset.theme = matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
  } else {
    document.body.dataset.theme = mode;
  }
  cyber.theme.set(mode);
  document.querySelectorAll('.theme-btn').forEach((b) =>
    b.classList.toggle('active', b.dataset.theme === mode));
  cyber.store.set('settings', settings);
}

/* =========================================================================
   MENYU
   ========================================================================= */
function toggleMenu() {
  const p = $('menuPanel');
  const show = p.classList.contains('hidden');
  closeAllPopups();
  if (show) { p.classList.remove('hidden'); $('overlay').classList.remove('hidden'); }
}
function closeAllPopups() {
  $('menuPanel').classList.add('hidden');
  if ($('sidePanel').classList.contains('hidden')) $('overlay').classList.add('hidden');
}

$('menuPanel').addEventListener('click', (e) => {
  const item = e.target.closest('[data-action]');
  const themeBtn = e.target.closest('.theme-btn');
  if (themeBtn) { setTheme(themeBtn.dataset.theme); return; }
  if (!item) return;
  const act = item.dataset.action;
  const map = {
    newtab: () => createTab(NEWTAB),
    newwindow: () => toast('Yangi oyna hozircha bitta nusxada'),
    history: () => openSide('history'),
    downloads: () => openSide('downloads'),
    bookmarks: () => openSide('bookmarks'),
    find: () => openFindbar(),
    print: () => { const t = activeTab(); if (t) try { t.wv.print(); } catch {} },
    zoomin: () => setZoom(0.1),
    zoomout: () => setZoom(-0.1),
    about: () => showAbout(),
  };
  if (map[act]) map[act]();
  if (act !== 'zoomin' && act !== 'zoomout') closeAllPopups();
});

async function showAbout() {
  const v = await cyber.app.version();
  toast(`CyberStudy v${v} — Chromium asosida qurilgan`);
}

/* =========================================================================
   HODISALARNI BOG'LASH
   ========================================================================= */
$('newTabBtn').addEventListener('click', () => createTab(NEWTAB));
$('backBtn').addEventListener('click', () => { const t = activeTab(); if (t && t.wv.canGoBack()) t.wv.goBack(); });
$('fwdBtn').addEventListener('click', () => { const t = activeTab(); if (t && t.wv.canGoForward()) t.wv.goForward(); });
$('reloadBtn').addEventListener('click', () => { const t = activeTab(); if (t) t.wv.reload(); });
$('homeBtn').addEventListener('click', goHome);
$('bookmarkBtn').addEventListener('click', toggleBookmark);
$('bookmarksBarToggle').addEventListener('click', () => {
  bookmarksBar.classList.toggle('hidden');
  settings.bookmarksBar = !bookmarksBar.classList.contains('hidden');
  cyber.store.set('settings', settings);
});
$('downloadsBtn').addEventListener('click', () => openSide('downloads'));
$('historyBtn').addEventListener('click', () => openSide('history'));
$('menuBtn').addEventListener('click', toggleMenu);
$('sideClose').addEventListener('click', closeSide);
$('sideSearch').addEventListener('input', renderSide);
$('sideClear').addEventListener('click', () => {
  if (sideMode === 'history') { history = []; cyber.store.set('history', history); }
  else if (sideMode === 'bookmarks') { bookmarks = []; cyber.store.set('bookmarks', bookmarks); renderBookmarksBar(); }
  renderSide();
  updateNavButtons();
});
$('overlay').addEventListener('click', () => { closeAllPopups(); closeSide(); });

// Oyna boshqaruvi
$('winMin').addEventListener('click', () => cyber.win.minimize());
$('winMax').addEventListener('click', () => cyber.win.maximize());
$('winClose').addEventListener('click', () => cyber.win.close());

// webview ichidan yangi tab so'rovi
cyber.onOpenUrl((url) => createTab(url));

/* =========================================================================
   KLAVIATURA YORLIQLARI
   ========================================================================= */
window.addEventListener('keydown', (e) => {
  const mod = e.ctrlKey || e.metaKey;
  if (mod && e.key.toLowerCase() === 't') { e.preventDefault(); createTab(NEWTAB); }
  else if (mod && e.key.toLowerCase() === 'w') { e.preventDefault(); if (activeId) closeTab(activeId); }
  else if (mod && e.key.toLowerCase() === 'l') { e.preventDefault(); omniInput.focus(); omniInput.select(); }
  else if (mod && e.key.toLowerCase() === 'r') { e.preventDefault(); const t = activeTab(); if (t) t.wv.reload(); }
  else if (mod && e.key.toLowerCase() === 'd') { e.preventDefault(); toggleBookmark(); }
  else if (mod && e.key.toLowerCase() === 'f') { e.preventDefault(); openFindbar(); }
  else if (mod && e.key.toLowerCase() === 'j') { e.preventDefault(); openSide('downloads'); }
  else if (mod && e.key.toLowerCase() === 'h') { e.preventDefault(); openSide('history'); }
  else if (mod && e.key.toLowerCase() === 'n') { e.preventDefault(); }
  else if (mod && e.key === '+') { e.preventDefault(); setZoom(0.1); }
  else if (mod && e.key === '-') { e.preventDefault(); setZoom(-0.1); }
  else if (mod && e.key === '0') { e.preventDefault(); setZoom(0); }
  else if (mod && /^[1-9]$/.test(e.key)) {
    e.preventDefault();
    const i = e.key === '9' ? tabs.length - 1 : +e.key - 1;
    if (tabs[i]) activateTab(tabs[i].id);
  }
  else if (e.altKey && e.key === 'ArrowLeft') { const t = activeTab(); if (t && t.wv.canGoBack()) t.wv.goBack(); }
  else if (e.altKey && e.key === 'ArrowRight') { const t = activeTab(); if (t && t.wv.canGoForward()) t.wv.goForward(); }
  else if (e.key === 'F5') { e.preventDefault(); const t = activeTab(); if (t) t.wv.reload(); }
  else if (mod && e.shiftKey && e.key.toLowerCase() === 't') { e.preventDefault(); reopenLastClosed(); }
  else if (e.key === 'Escape') { closeAllPopups(); }
});

// Oyna holati (maximize tugmasi ikonkasi)
cyber.win.onState(() => {});

/* =========================================================================
   SAQLASH (debounce)
   ========================================================================= */
const saveTimers = {};
function saveDebounced(key, value) {
  clearTimeout(saveTimers[key]);
  saveTimers[key] = setTimeout(() => cyber.store.set(key, value), 600);
}

let lastClosed = [];
const _origClose = closeTab;
closeTab = function (id) {
  const t = tabs.find((x) => x.id === id);
  if (t && !isNewTab(t.url)) lastClosed.push(t.url);
  _origClose(id);
};
function reopenLastClosed() {
  const url = lastClosed.pop();
  if (url) createTab(url);
}

/* =========================================================================
   ISHGA TUSHIRISH
   ========================================================================= */
async function init() {
  const all = await cyber.store.get();
  settings = Object.assign({ theme: 'dark', homepage: NEWTAB, bookmarksBar: false }, all.settings || {});
  history = all.history || [];
  bookmarks = all.bookmarks || [];

  setTheme(settings.theme);
  renderBookmarksBar();
  if (settings.bookmarksBar) bookmarksBar.classList.remove('hidden');

  createTab(NEWTAB);

  // tizim mavzusi o'zgarsa
  matchMedia('(prefers-color-scheme: light)').addEventListener('change', () => {
    if (settings.theme === 'system') setTheme('system');
  });
}

init();
