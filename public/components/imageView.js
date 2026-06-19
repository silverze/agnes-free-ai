// public/components/imageView.js
import { state, escapeHtml, refreshModelSelectForRoute, t } from '../app.js';
import { toast } from './toast.js';

export async function renderImages(root) {
  refreshModelSelectForRoute();

  const wrap = document.createElement('div');
  wrap.innerHTML = `
    <form class="gen-form" id="img-form">
      <label>
        <span data-i18n="images.prompt">${escapeHtml(t('images.prompt'))}</span>
        <textarea id="img-prompt" rows="3" data-i18n-placeholder="images.prompt.placeholder" placeholder="${escapeHtml(t('images.prompt.placeholder'))}" required></textarea>
      </label>
      <label>
        <span data-i18n="images.neg">${escapeHtml(t('images.neg'))}</span>
        <input id="img-neg" type="text" data-i18n-placeholder="images.neg.placeholder" placeholder="${escapeHtml(t('images.neg.placeholder'))}" />
      </label>
      <div class="gen-form-row cols-3">
        <label>
          <span data-i18n="images.size">${escapeHtml(t('images.size'))}</span>
          <select id="img-size">
            <option value="1024x1024" selected>1024×1024 (square)</option>
            <option value="1792x1024">1792×1024 (landscape)</option>
            <option value="1024x1792">1024×1792 (portrait)</option>
            <option value="512x512">512×512</option>
            <option value="768x768">768×768</option>
          </select>
        </label>
        <label>
          <span data-i18n="images.count">${escapeHtml(t('images.count'))}</span>
          <select id="img-count">
            <option value="1" selected>1</option>
            <option value="2">2</option>
            <option value="3">3</option>
            <option value="4">4</option>
          </select>
        </label>
        <label>
          <span data-i18n="images.save">${escapeHtml(t('images.save'))}</span>
          <select id="img-save">
            <option value="true" selected data-i18n="images.save.yes">${escapeHtml(t('images.save.yes'))}</option>
            <option value="false" data-i18n="images.save.no">${escapeHtml(t('images.save.no'))}</option>
          </select>
        </label>
      </div>
      <div class="chat-composer-actions">
        <div class="left">
          <span class="hint" style="font-size:12px;color:var(--fg-dim)"><span data-i18n="images.selectedModel">${escapeHtml(t('images.selectedModel'))}</span>: <strong id="img-current-model">—</strong></span>
        </div>
        <div class="right">
          <button class="btn primary" type="submit" id="img-generate">
            <span class="btn-label" data-i18n="images.generate">${escapeHtml(t('images.generate'))}</span>
          </button>
        </div>
      </div>
    </form>
    <div class="gen-results" id="img-results"></div>
  `;
  root.appendChild(wrap);

  const form = wrap.querySelector('#img-form');
  const results = wrap.querySelector('#img-results');
  const modelLabel = wrap.querySelector('#img-current-model');
  modelLabel.textContent = state.imageModel || '(none)';

  document.getElementById('model-select').addEventListener('change', () => {
    modelLabel.textContent = state.imageModel || '(none)';
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const prompt = wrap.querySelector('#img-prompt').value.trim();
    if (!prompt) return;

    const submit = wrap.querySelector('#img-generate');
    const labelEl = submit.querySelector('.btn-label');
    const originalKey = 'images.generate';
    submit.disabled = true;
    labelEl.innerHTML = `<span class="spinner"></span> ${escapeHtml(t('images.generating'))}`;

    const body = {
      prompt,
      negativePrompt: wrap.querySelector('#img-neg').value.trim() || undefined,
      size: wrap.querySelector('#img-size').value,
      n: Number(wrap.querySelector('#img-count').value),
      saveToLibrary: wrap.querySelector('#img-save').value === 'true',
      model: state.imageModel || undefined,
    };

    try {
      const { images } = await state.api('/api/images/generations', {
        method: 'POST',
        body: JSON.stringify(body),
      });
      if (!images || images.length === 0) {
        toast(t('images.none'), 'error');
        return;
      }
      renderImageCards(results, images);
      toast(t('images.success', { n: images.length }), 'success');
    } catch (err) {
      toast(err.message || t('images.failed'), 'error');
    } finally {
      submit.disabled = false;
      labelEl.textContent = t(originalKey);
    }
  });
}

function renderImageCards(container, images) {
  for (const img of [...images].reverse()) {
    const card = document.createElement('div');
    card.className = 'gen-card';
    const src = img.id
      ? `/api/library/media/images/${encodeURIComponent(img.id)}`
      : img.url || (img.b64 ? `data:image/png;base64,${img.b64}` : '');
    card.innerHTML = `
      <div class="thumb"><img src="${escapeHtml(src)}" alt="generated" loading="lazy" /></div>
      <div class="meta">
        <div class="prompt">${escapeHtml(img.revisedPrompt || t('images.generatedFallback'))}</div>
        <div>${new Date().toLocaleString()}</div>
      </div>
      <div class="actions">
        <button class="btn ghost" data-act="reuse" data-i18n="images.reuse">${escapeHtml(t('images.reuse'))}</button>
        <button class="btn" data-act="download" data-i18n="images.download">${escapeHtml(t('images.download'))}</button>
      </div>
    `;
    card.querySelector('img').addEventListener('click', () => openLightbox(src, 'image'));
    card.querySelector('[data-act="download"]').addEventListener('click', () => downloadUrl(src, 'image.png'));
    card.querySelector('[data-act="reuse"]').addEventListener('click', () => {
      const promptEl = document.getElementById('img-prompt');
      if (promptEl && img.revisedPrompt) promptEl.value = img.revisedPrompt;
    });
    container.prepend(card);
  }
}

function openLightbox(src, kind) {
  const lb = document.getElementById('lightbox');
  const content = document.getElementById('lightbox-content');
  content.innerHTML = kind === 'video'
    ? `<video src="${escapeHtml(src)}" controls autoplay></video>`
    : `<img src="${escapeHtml(src)}" alt="preview" />`;
  lb.hidden = false;
}

function downloadUrl(url, filename) {
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.target = '_blank';
  document.body.appendChild(a);
  a.click();
  a.remove();
}