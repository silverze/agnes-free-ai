// public/components/videoView.js
import { state, escapeHtml, refreshModelSelectForRoute, t } from '../app.js';
import { toast } from './toast.js';

export async function renderVideos(root) {
  refreshModelSelectForRoute();

  const wrap = document.createElement('div');
  wrap.innerHTML = `
    <form class="gen-form" id="vid-form">
      <label>
        <span data-i18n="videos.prompt">${escapeHtml(t('videos.prompt'))}</span>
        <textarea id="vid-prompt" rows="3" data-i18n-placeholder="videos.prompt.placeholder" placeholder="${escapeHtml(t('videos.prompt.placeholder'))}" required></textarea>
      </label>
      <div class="gen-form-row">
        <label>
          <span data-i18n="videos.duration">${escapeHtml(t('videos.duration'))}</span>
          <select id="vid-duration">
            <option value="3">3s</option>
            <option value="5" selected>5s</option>
            <option value="8">8s</option>
            <option value="10">10s</option>
          </select>
        </label>
        <label>
          <span data-i18n="videos.save">${escapeHtml(t('videos.save'))}</span>
          <select id="vid-save">
            <option value="true" selected data-i18n="images.save.yes">${escapeHtml(t('images.save.yes'))}</option>
            <option value="false" data-i18n="images.save.no">${escapeHtml(t('images.save.no'))}</option>
          </select>
        </label>
      </div>
      <div class="chat-composer-actions">
        <div class="left">
          <span class="hint" style="font-size:12px;color:var(--fg-dim)"><span data-i18n="videos.selectedModel">${escapeHtml(t('videos.selectedModel'))}</span>: <strong id="vid-current-model">—</strong></span>
          <span id="vid-status" class="hint" style="font-size:12px;color:var(--fg-dim);margin-left:12px"></span>
        </div>
        <div class="right">
          <button class="btn primary" type="submit" id="vid-generate">
            <span class="btn-label" data-i18n="videos.generate">${escapeHtml(t('videos.generate'))}</span>
          </button>
        </div>
      </div>
    </form>
    <div class="gen-results" id="vid-results"></div>
  `;
  root.appendChild(wrap);

  const form = wrap.querySelector('#vid-form');
  const results = wrap.querySelector('#vid-results');
  const modelLabel = wrap.querySelector('#vid-current-model');
  const status = wrap.querySelector('#vid-status');
  modelLabel.textContent = state.videoModel || '(none)';

  let currentController = null;

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (currentController) return;
    const prompt = wrap.querySelector('#vid-prompt').value.trim();
    if (!prompt) return;

    const submit = wrap.querySelector('#vid-generate');
    const labelEl = submit.querySelector('.btn-label');
    submit.disabled = true;
    labelEl.innerHTML = `<span class="spinner"></span> ${escapeHtml(t('images.generating'))}`;
    status.textContent = t('videos.status.starting');

    const body = {
      prompt,
      duration: Number(wrap.querySelector('#vid-duration').value),
      saveToLibrary: wrap.querySelector('#vid-save').value === 'true',
      model: state.videoModel || undefined,
    };

    currentController = new AbortController();

    try {
      const res = await fetch('/api/videos/generations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: currentController.signal,
      });
      if (!res.ok || !res.body) {
        const errText = await res.text().catch(() => '');
        throw new Error(`HTTP ${res.status}: ${errText.slice(0, 200)}`);
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buf = '';
      let finalResult = null;

      // eslint-disable-next-line no-constant-condition
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += decoder.decode(value, { stream: true });

        let idx;
        while ((idx = buf.indexOf('\n\n')) !== -1) {
          const frame = buf.slice(0, idx);
          buf = buf.slice(idx + 2);
          for (const line of frame.split('\n')) {
            const trimmed = line.trim();
            if (!trimmed.startsWith('event:') && !trimmed.startsWith('data:')) continue;
            const colonIdx = trimmed.indexOf(':');
            if (colonIdx === -1) continue;
            const field = trimmed.slice(0, colonIdx).trim();
            const data = trimmed.slice(colonIdx + 1).trim();
            if (field === 'event' && data === 'status') continue;
            if (field !== 'data' || !data) continue;
            try {
              const payload = JSON.parse(data);
              if (payload.state) {
                status.textContent = `status: ${payload.state}`;
              } else if (payload.url || payload.b64) {
                finalResult = payload;
              } else if (payload.code) {
                throw new Error(payload.message || payload.code);
              }
            } catch (err) {
              if (err.message && err.message !== 'Unexpected end of JSON input') {
                throw err;
              }
            }
          }
        }
      }

      if (!finalResult || (!finalResult.url && !finalResult.b64)) {
        throw new Error(t('videos.noVideo'));
      }

      renderVideoCards(results, [finalResult]);
      toast(t('videos.success'), 'success');
      status.textContent = '';
    } catch (err) {
      if (err.name === 'AbortError') {
        status.textContent = t('videos.status.cancelled');
      } else {
        toast(err.message, 'error');
        status.textContent = t('videos.error', { msg: err.message });
      }
    } finally {
      submit.disabled = false;
      labelEl.textContent = t('videos.generate');
      currentController = null;
    }
  });
}

function renderVideoCards(container, videos) {
  for (const v of [...videos].reverse()) {
    const card = document.createElement('div');
    card.className = 'gen-card video-card';
    const src = v.saved?.id
      ? `/api/library/media/videos/${encodeURIComponent(v.saved.id)}`
      : v.url || (v.b64 ? `data:video/mp4;base64,${v.b64}` : '');
    card.innerHTML = `
      <div class="thumb"><video src="${escapeHtml(src)}" controls preload="metadata"></video></div>
      <div class="meta">
        <div class="prompt">${escapeHtml(t('images.generatedFallback'))}</div>
        <div>${new Date().toLocaleString()}</div>
      </div>
      <div class="actions">
        <button class="btn" data-act="download" data-i18n="images.download">${escapeHtml(t('images.download'))}</button>
      </div>
    `;
    card.querySelector('[data-act="download"]').addEventListener('click', () => {
      const a = document.createElement('a');
      a.href = src;
      a.download = 'video.mp4';
      a.target = '_blank';
      document.body.appendChild(a);
      a.click();
      a.remove();
    });
    container.prepend(card);
  }
}