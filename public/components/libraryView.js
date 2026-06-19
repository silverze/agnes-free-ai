// public/components/libraryView.js
import { state, escapeHtml, t } from '../app.js';
import { toast } from './toast.js';

let activeTab = 'images';

export async function renderLibrary(root) {
  root.innerHTML = `
    <div class="lib-tabs">
      <button class="lib-tab active" data-tab="images" data-i18n="library.tab.images">${escapeHtml(t('library.tab.images'))}</button>
      <button class="lib-tab" data-tab="videos" data-i18n="library.tab.videos">${escapeHtml(t('library.tab.videos'))}</button>
      <button class="lib-tab" data-tab="conversations" data-i18n="library.tab.conversations">${escapeHtml(t('library.tab.conversations'))}</button>
    </div>
    <div class="lib-toolbar">
      <input type="search" id="lib-search" data-i18n-placeholder="library.search.placeholder" placeholder="${escapeHtml(t('library.search.placeholder'))}" />
      <span id="lib-count" style="font-size:12px;color:var(--fg-dim);margin-left:auto"></span>
    </div>
    <div id="lib-content"></div>
  `;
  const tabs = root.querySelectorAll('.lib-tab');
  tabs.forEach((t) => t.addEventListener('click', () => {
    tabs.forEach((x) => x.classList.toggle('active', x === t));
    activeTab = t.dataset.tab;
    loadAndRender();
  }));
  root.querySelector('#lib-search').addEventListener('input', () => loadAndRender());

  await loadAndRender();

  async function loadAndRender() {
    const content = root.querySelector('#lib-content');
    const countEl = root.querySelector('#lib-count');
    const search = root.querySelector('#lib-search').value.trim();
    content.innerHTML = `<div class="empty-state"><div class="spinner"></div></div>`;

    try {
      if (activeTab === 'images') {
        const { images } = await state.api('/api/library/images' + (search ? `?q=${encodeURIComponent(search)}` : ''));
        countEl.textContent = t('library.count.images', { n: images.length });
        renderImages(content, images);
      } else if (activeTab === 'videos') {
        const { videos } = await state.api('/api/library/videos' + (search ? `?q=${encodeURIComponent(search)}` : ''));
        countEl.textContent = t('library.count.videos', { n: videos.length });
        renderVideos(content, videos);
      } else {
        const { conversations } = await state.api('/api/library/conversations' + (search ? `?q=${encodeURIComponent(search)}` : ''));
        countEl.textContent = t('library.count.conversations', { n: conversations.length });
        renderConversations(content, conversations);
      }
    } catch (err) {
      content.innerHTML = `<div class="empty-state"><div class="icon">⚠️</div><div class="title">${escapeHtml(t('library.failedLoad'))}</div><div class="hint">${escapeHtml(err.message)}</div></div>`;
    }
  }
}

function renderImages(container, images) {
  if (images.length === 0) {
    container.innerHTML = `<div class="lib-empty">${escapeHtml(t('library.empty.images'))}</div>`;
    return;
  }
  const grid = document.createElement('div');
  grid.className = 'lib-grid';
  for (const img of images) {
    const card = document.createElement('div');
    card.className = 'gen-card';
    const src = `/api/library/media/images/${encodeURIComponent(img.id)}`;
    card.innerHTML = `
      <div class="thumb"><img src="${escapeHtml(src)}" loading="lazy" /></div>
      <div class="meta">
        <div class="prompt">${escapeHtml(img.prompt)}</div>
        <div>${new Date(img.created_at).toLocaleString()}</div>
      </div>
      <div class="actions">
        <button class="btn ghost" data-act="del" data-i18n="library.delete">${escapeHtml(t('library.delete'))}</button>
      </div>
    `;
    card.querySelector('img').addEventListener('click', () => openLightbox(src, 'image'));
    card.querySelector('[data-act="del"]').addEventListener('click', async () => {
      if (!confirm(t('library.deleteConfirm.image'))) return;
      await state.api(`/api/library/images/${img.id}`, { method: 'DELETE' });
      card.remove();
      toast(t('library.deleted'), 'success');
    });
    grid.appendChild(card);
  }
  container.innerHTML = '';
  container.appendChild(grid);
}

function renderVideos(container, videos) {
  if (videos.length === 0) {
    container.innerHTML = `<div class="lib-empty">${escapeHtml(t('library.empty.videos'))}</div>`;
    return;
  }
  const grid = document.createElement('div');
  grid.className = 'lib-grid';
  for (const v of videos) {
    const card = document.createElement('div');
    card.className = 'gen-card video-card';
    const src = `/api/library/media/videos/${encodeURIComponent(v.id)}`;
    card.innerHTML = `
      <div class="thumb"><video src="${escapeHtml(src)}" controls preload="metadata"></video></div>
      <div class="meta">
        <div class="prompt">${escapeHtml(v.prompt)}</div>
        <div>${new Date(v.created_at).toLocaleString()}</div>
      </div>
      <div class="actions">
        <button class="btn ghost" data-act="del" data-i18n="library.delete">${escapeHtml(t('library.delete'))}</button>
      </div>
    `;
    card.querySelector('[data-act="del"]').addEventListener('click', async () => {
      if (!confirm(t('library.deleteConfirm.video'))) return;
      await state.api(`/api/library/videos/${v.id}`, { method: 'DELETE' });
      card.remove();
      toast(t('library.deleted'), 'success');
    });
    grid.appendChild(card);
  }
  container.innerHTML = '';
  container.appendChild(grid);
}

function renderConversations(container, conversations) {
  if (conversations.length === 0) {
    container.innerHTML = `<div class="lib-empty">${escapeHtml(t('library.empty.conversations'))}</div>`;
    return;
  }
  const list = document.createElement('div');
  list.style.display = 'flex';
  list.style.flexDirection = 'column';
  list.style.gap = '8px';
  for (const c of conversations) {
    const row = document.createElement('div');
    row.className = 'gen-card';
    row.style.padding = '12px';
    row.style.display = 'flex';
    row.style.justifyContent = 'space-between';
    row.style.alignItems = 'center';
    row.innerHTML = `
      <div style="flex:1">
        <div style="font-weight:500">${escapeHtml(c.title)}</div>
        <div style="font-size:11px;color:var(--fg-dim);margin-top:4px">${escapeHtml(t('library.openHint', { n: c.message_count, when: new Date(c.updated_at).toLocaleString() }))}</div>
      </div>
      <div class="actions" style="padding:0">
        <button class="btn ghost" data-act="open" data-i18n="library.open">${escapeHtml(t('library.open'))}</button>
        <button class="btn ghost" data-act="del" data-i18n="library.delete">${escapeHtml(t('library.delete'))}</button>
      </div>
    `;
    row.querySelector('[data-act="open"]').addEventListener('click', () => {
      state.activeConversationId = c.id;
      window.location.hash = '#/chat';
    });
    row.querySelector('[data-act="del"]').addEventListener('click', async () => {
      if (!confirm(t('library.deleteConfirm.conversation'))) return;
      await state.api(`/api/library/conversations/${c.id}`, { method: 'DELETE' });
      row.remove();
      toast(t('library.deleted'), 'success');
    });
    list.appendChild(row);
  }
  container.innerHTML = '';
  container.appendChild(list);
}

function openLightbox(src, kind) {
  const lb = document.getElementById('lightbox');
  const content = document.getElementById('lightbox-content');
  content.innerHTML = kind === 'video'
    ? `<video src="${escapeHtml(src)}" controls autoplay></video>`
    : `<img src="${escapeHtml(src)}" alt="preview" />`;
  lb.hidden = false;
}