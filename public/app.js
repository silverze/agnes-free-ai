// public/app.js
// Top-level router + state. Hash-based routes: #/chat, #/images, #/videos, #/library, #/settings

import { toast } from './components/toast.js';
import { mountSidebar } from './components/sidebar.js';
import { renderChat } from './components/chatView.js';
import { renderImages } from './components/imageView.js';
import { renderVideos } from './components/videoView.js';
import { renderLibrary } from './components/libraryView.js';
import { renderSettings } from './components/settingsView.js';
import {
  initLang,
  getLang,
  setLang,
  applyTranslations,
  t,
} from './i18n.js';

// ---------- Global state ----------

export const state = {
  route: 'chat',
  models: [],
  chatModel: '',
  imageModel: '',
  videoModel: '',
  conversations: [],
  activeConversationId: null,
  messagesByConversation: {},
  settings: null,
};

// ---------- API helpers ----------

async function api(path, opts = {}) {
  const res = await fetch(path, {
    headers: { 'Content-Type': 'application/json', ...(opts.headers || {}) },
    ...opts,
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    const err = new Error(body?.error?.message || `HTTP ${res.status}`);
    err.code = body?.error?.code;
    err.status = res.status;
    throw err;
  }
  return res.json();
}

state.api = api;

// ---------- Router ----------

const routes = {
  chat: { titleKey: 'nav.chat', render: renderChat },
  images: { titleKey: 'nav.images', render: renderImages },
  videos: { titleKey: 'nav.videos', render: renderVideos },
  library: { titleKey: 'nav.library', render: renderLibrary },
  settings: { titleKey: 'nav.settings', render: renderSettings },
};

function parseHash() {
  const h = window.location.hash || '#/chat';
  const m = h.match(/^#\/(chat|images|videos|library|settings)/);
  return m ? m[1] : 'chat';
}

async function navigate() {
  const route = parseHash();
  state.route = route;
  const def = routes[route];
  document.getElementById('page-title').textContent = t(def.titleKey);

  // Mark active nav link
  document.querySelectorAll('.nav-link').forEach((a) => {
    a.classList.toggle('active', a.dataset.route === route);
  });

  const view = document.getElementById('view');
  view.innerHTML = '';
  try {
    await def.render(view);
    // Re-apply translations on the freshly-rendered view so dynamic content
    // tagged with data-i18n-* picks up the current language.
    applyTranslations(view);
  } catch (err) {
    console.error('view render failed:', err);
    view.innerHTML = `<div class="empty-state"><div class="icon">⚠️</div><div class="title">${t('library.failedLoad')}</div><div class="hint">${escapeHtml(err.message)}</div></div>`;
    applyTranslations(view);
    toast(err.message, 'error');
  }

  // Close mobile sidebar
  document.querySelector('.sidebar')?.classList.remove('mobile-open');
}

function escapeHtml(s) {
  return String(s || '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[c]);
}

window.addEventListener('hashchange', navigate);

// ---------- Top-level init ----------

async function init() {
  initLang();
  mountSidebar();
  bindTopbar();
  syncLangSelect();
  // Translate the static shell on first paint
  applyTranslations(document);
  await loadSettings();
  await loadModels();
  await refreshConnectionStatus();
  await navigate();
}

function bindTopbar() {
  // Lightbox close
  document.getElementById('lightbox-close').addEventListener('click', () => {
    document.getElementById('lightbox').hidden = true;
  });
  document.getElementById('lightbox').addEventListener('click', (e) => {
    if (e.target.id === 'lightbox') {
      document.getElementById('lightbox').hidden = true;
    }
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      document.getElementById('lightbox').hidden = true;
    }
  });

  document.getElementById('sidebar-toggle').addEventListener('click', () => {
    document.querySelector('.sidebar').classList.toggle('collapsed');
  });
  document.getElementById('mobile-sidebar-toggle').addEventListener('click', () => {
    document.querySelector('.sidebar').classList.toggle('mobile-open');
  });
  document.getElementById('theme-toggle').addEventListener('click', () => {
    const cur = document.documentElement.getAttribute('data-theme') || 'system';
    const next = cur === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', next);
    localStorage.setItem('agnes-theme', next);
  });
  const savedTheme = localStorage.getItem('agnes-theme');
  if (savedTheme) document.documentElement.setAttribute('data-theme', savedTheme);

  document.getElementById('model-select').addEventListener('change', (e) => {
    const model = e.target.value;
    if (state.route === 'chat') state.chatModel = model;
    else if (state.route === 'images') state.imageModel = model;
    else if (state.route === 'videos') state.videoModel = model;
  });

  // Language switcher
  document.getElementById('lang-select').addEventListener('change', (e) => {
    setLang(e.target.value);
    applyTranslations(document);
    // Update the page title for current route
    const def = routes[state.route];
    if (def) document.getElementById('page-title').textContent = t(def.titleKey);
    // Re-render current view so any t()-built strings update too
    navigate();
    refreshConnectionStatus();
  });
}

function syncLangSelect() {
  const sel = document.getElementById('lang-select');
  if (sel) sel.value = getLang();
}

async function loadSettings() {
  try {
    state.settings = await state.api('/api/settings');
    state.chatModel = state.settings.defaults.chatModel;
    state.imageModel = state.settings.defaults.imageModel;
    state.videoModel = state.settings.defaults.videoModel;
  } catch (err) {
    toast('Failed to load settings: ' + err.message, 'error');
  }
}

async function loadModels() {
  try {
    const { models } = await state.api('/api/models');
    state.models = models || [];
    populateModelSelect();
  } catch (err) {
    state.models = [];
    populateModelSelect();
  }
}

function populateModelSelect() {
  const sel = document.getElementById('model-select');
  const current =
    state.route === 'chat' ? state.chatModel :
    state.route === 'images' ? state.imageModel :
    state.route === 'videos' ? state.videoModel : '';

  const wantedPrefix = state.route === 'images' ? ['image', 'dalle', 'sdxl', 'flux', 'sd'] :
                       state.route === 'videos' ? ['video', 'sora', 'veo', 'kling'] :
                       ['chat', 'gpt', 'claude', 'llama', 'mistral', 'qwen', 'deepseek', 'grok'];

  let candidates = state.models;
  if (state.models.length > 0) {
    const filt = state.models.filter((m) => {
      const id = (m.id || '').toLowerCase();
      return wantedPrefix.some((p) => id.includes(p));
    });
    if (filt.length > 0) candidates = filt;
  }

  sel.innerHTML = candidates.map((m) => {
    const sel2 = m.id === current ? 'selected' : '';
    return `<option value="${escapeHtml(m.id)}" ${sel2}>${escapeHtml(m.id)}</option>`;
  }).join('');

  // Empty-state hint when no models loaded (e.g. invalid API key, no /api/models data)
  if (candidates.length === 0) {
    sel.innerHTML = `<option value="" selected>${escapeHtml(t('modelPicker.empty'))}</option>`;
    sel.value = '';
  }

  if (!sel.value && candidates[0]) {
    sel.value = candidates[0].id;
    if (state.route === 'chat') state.chatModel = candidates[0].id;
    else if (state.route === 'images') state.imageModel = candidates[0].id;
    else if (state.route === 'videos') state.videoModel = candidates[0].id;
  }
}

export async function refreshConnectionStatus() {
  const dot = document.getElementById('status-dot');
  const text = document.getElementById('status-text');
  try {
    const settings = state.settings || (await state.api('/api/settings'));
    if (!settings.agnes.hasKey) {
      dot.className = 'status-dot err';
      text.textContent = t('status.noKey');
      return;
    }
    const res = await fetch('/api/models');
    if (res.ok) {
      dot.className = 'status-dot ok';
      text.textContent = t('status.connected');
    } else {
      dot.className = 'status-dot err';
      text.textContent = t('status.error');
    }
  } catch {
    dot.className = 'status-dot err';
    text.textContent = t('status.offline');
  }
}

export function setPageTitle(titleKey) {
  document.getElementById('page-title').textContent = t(titleKey);
}

export function refreshModelSelectForRoute() {
  populateModelSelect();
}

export { escapeHtml, t };

init();