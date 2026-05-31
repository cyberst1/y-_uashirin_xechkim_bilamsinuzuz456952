'use strict';

/* =========================================================================
   CyberStudy — Yangi tab sahifasi mantig'i
   (webview ichida ishlaydi, navigatsiyani window.location orqali bajaradi)
   ========================================================================= */

const SEARCH = 'https://www.google.com/search?q=';

const DEFAULT_SHORTCUTS = [
  { name: 'YouTube', url: 'https://youtube.com', color: '#ff0000' },
  { name: 'Gmail', url: 'https://mail.google.com', color: '#ea4335' },
  { name: 'GitHub', url: 'https://github.com', color: '#24292e' },
  { name: 'Wikipedia', url: 'https://wikipedia.org', color: '#000000' },
  { name: 'ChatGPT', url: 'https://chat.openai.com', color: '#10a37f' },
  { name: 'Telegram', url: 'https://web.telegram.org', color: '#2aabee' },
];

// ---- Soat va salomlashish ----
function tick() {
  const now = new Date();
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  document.getElementById('clock').textContent = `${hh}:${mm}`;

  const h = now.getHours();
  let g = 'Xayrli tun';
  if (h >= 5 && h < 12) g = 'Xayrli tong';
  else if (h >= 12 && h < 17) g = 'Xayrli kun';
  else if (h >= 17 && h < 22) g = 'Xayrli kech';
  document.getElementById('greeting').textContent = g;

  const days = ['Yakshanba', 'Dushanba', 'Seshanba', 'Chorshanba', 'Payshanba', 'Juma', 'Shanba'];
  const months = ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avgust', 'sentabr', 'oktabr', 'noyabr', 'dekabr'];
  document.getElementById('dateLabel').textContent =
    `${days[now.getDay()]}, ${now.getDate()}-${months[now.getMonth()]}`;
}
tick();
setInterval(tick, 1000 * 10);

// ---- Qidiruv ----
function resolveQuery(text) {
  const t = text.trim();
  if (!t) return null;
  if (/^(https?|file|about|data):/i.test(t)) return t;
  if (/^localhost(:\d+)?(\/.*)?$/i.test(t)) return 'http://' + t;
  const looksDomain = /^[^\s]+\.[^\s]{2,}(\/.*)?$/.test(t) && !/\s/.test(t);
  if (looksDomain) return 'https://' + t;
  return SEARCH + encodeURIComponent(t);
}

document.getElementById('searchForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const url = resolveQuery(document.getElementById('q').value);
  if (url) window.location.href = url;
});

// ---- Tez havolalar ----
function loadShortcuts() {
  try {
    const saved = JSON.parse(localStorage.getItem('cyber_shortcuts'));
    if (Array.isArray(saved)) return saved;
  } catch {}
  return DEFAULT_SHORTCUTS.slice();
}
function saveShortcuts(list) {
  localStorage.setItem('cyber_shortcuts', JSON.stringify(list));
}

function faviconFor(url) {
  try { return `https://www.google.com/s2/favicons?domain=${new URL(url).hostname}&sz=64`; }
  catch { return ''; }
}

function renderShortcuts() {
  const list = loadShortcuts();
  const wrap = document.getElementById('shortcuts');
  wrap.innerHTML = '';

  list.forEach((s, i) => {
    const a = document.createElement('a');
    a.className = 'tile';
    a.href = s.url;
    const letter = (s.name || '?').charAt(0).toUpperCase();
    a.innerHTML = `
      <div class="ic" style="background:${s.color || '#3a3f4d'}">${letter}</div>
      <span class="lbl">${escapeHtml(s.name)}</span>
      <button class="rm" title="O'chirish" data-i="${i}">×</button>`;
    // favicon yuklab, bo'lsa harf o'rniga ko'rsatamiz
    const img = new Image();
    img.onload = () => {
      const ic = a.querySelector('.ic');
      if (ic) { ic.style.backgroundImage = `url("${img.src}")`; ic.textContent = ''; }
    };
    img.src = faviconFor(s.url);

    a.addEventListener('click', (e) => {
      if (e.target.classList.contains('rm')) {
        e.preventDefault();
        const arr = loadShortcuts();
        arr.splice(+e.target.dataset.i, 1);
        saveShortcuts(arr);
        renderShortcuts();
      }
    });
    wrap.appendChild(a);
  });

  // "qo'shish" plitkasi
  const add = document.createElement('div');
  add.className = 'tile add';
  add.innerHTML = `<div class="ic">+</div><span class="lbl">Qo'shish</span>`;
  add.addEventListener('click', openModal);
  wrap.appendChild(add);
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
}

// ---- Modal ----
const modal = document.getElementById('modal');
function openModal() {
  modal.classList.remove('hidden');
  document.getElementById('mName').value = '';
  document.getElementById('mUrl').value = '';
  document.getElementById('mName').focus();
}
function closeModal() { modal.classList.add('hidden'); }

document.getElementById('mCancel').addEventListener('click', closeModal);
modal.addEventListener('click', (e) => { if (e.target === modal) closeModal(); });
document.getElementById('mSave').addEventListener('click', () => {
  const name = document.getElementById('mName').value.trim();
  let url = document.getElementById('mUrl').value.trim();
  if (!name || !url) return;
  if (!/^https?:/i.test(url)) url = 'https://' + url;
  const palette = ['#7c5cff', '#23d5ff', '#ff5ca8', '#2ec28b', '#ffb02e', '#ff6b4a'];
  const arr = loadShortcuts();
  arr.push({ name, url, color: palette[arr.length % palette.length] });
  saveShortcuts(arr);
  closeModal();
  renderShortcuts();
});

renderShortcuts();

// fokusni qidiruvga
window.addEventListener('load', () => document.getElementById('q').focus());
