// public/components/settingsView.js
import { state, escapeHtml, refreshConnectionStatus, t } from '../app.js';
import { toast } from './toast.js';

export async function renderSettings(root) {
  const settings = state.settings || (await state.api('/api/settings').catch(() => null));
  if (!settings) {
    root.innerHTML = `<div class="empty-state"><div class="icon">⚠️</div><div class="title" data-i18n="settings.failedLoad">${escapeHtml(t('settings.failedLoad'))}</div></div>`;
    return;
  }
  state.settings = settings;

  root.innerHTML = `
    <form class="settings-form">
      <div class="field">
        <label data-i18n="settings.baseUrl">${escapeHtml(t('settings.baseUrl'))}</label>
        <input id="s-baseUrl" type="url" value="${escapeHtml(settings.agnes.baseUrl)}" />
        <div class="hint" data-i18n-html="settings.baseUrl.hint">${t('settings.baseUrl.hint')}</div>
      </div>
      <div class="field">
        <label data-i18n="settings.apiKey">${escapeHtml(t('settings.apiKey'))}</label>
        <input id="s-apiKey" type="password" value="${escapeHtml(settings.agnes.apiKey)}" data-i18n-placeholder="settings.apiKey.placeholder" placeholder="${escapeHtml(t('settings.apiKey.placeholder'))}" autocomplete="off" />
        <div class="hint" data-i18n-html="settings.apiKey.hint">${t('settings.apiKey.hint')}</div>
      </div>
      <div class="field">
        <button type="button" class="btn" id="s-test" data-i18n="settings.test">${escapeHtml(t('settings.test'))}</button>
        <div id="s-test-result"></div>
      </div>

      <h3 style="margin:16px 0 0;font-size:13px;color:var(--fg-muted);text-transform:uppercase;letter-spacing:0.05em" data-i18n="settings.defaults">${escapeHtml(t('settings.defaults'))}</h3>
      <div class="field-row">
        <div class="field">
          <label data-i18n="settings.chatModel">${escapeHtml(t('settings.chatModel'))}</label>
          <input id="s-chatModel" type="text" value="${escapeHtml(settings.defaults.chatModel)}" />
        </div>
        <div class="field">
          <label data-i18n="settings.imageModel">${escapeHtml(t('settings.imageModel'))}</label>
          <input id="s-imageModel" type="text" value="${escapeHtml(settings.defaults.imageModel)}" />
        </div>
        <div class="field">
          <label data-i18n="settings.videoModel">${escapeHtml(t('settings.videoModel'))}</label>
          <input id="s-videoModel" type="text" value="${escapeHtml(settings.defaults.videoModel)}" />
        </div>
      </div>
      <div class="field-row">
        <div class="field">
          <label data-i18n="settings.imageSize">${escapeHtml(t('settings.imageSize'))}</label>
          <input id="s-imageSize" type="text" value="${escapeHtml(settings.defaults.imageSize)}" />
        </div>
        <div class="field">
          <label data-i18n="settings.imageCount">${escapeHtml(t('settings.imageCount'))}</label>
          <input id="s-imageCount" type="number" min="1" max="4" value="${settings.defaults.imageCount}" />
        </div>
        <div class="field">
          <label data-i18n="settings.videoDuration">${escapeHtml(t('settings.videoDuration'))}</label>
          <input id="s-videoDuration" type="number" min="1" max="60" value="${settings.defaults.videoDuration}" />
        </div>
      </div>

      <div class="actions">
        <button type="submit" class="btn primary" data-i18n="settings.save">${escapeHtml(t('settings.save'))}</button>
        <button type="button" class="btn ghost" id="s-reload" data-i18n="settings.reload">${escapeHtml(t('settings.reload'))}</button>
      </div>

      <h3 style="margin:16px 0 0;font-size:13px;color:var(--fg-muted);text-transform:uppercase;letter-spacing:0.05em" data-i18n="settings.data">${escapeHtml(t('settings.data'))}</h3>
      <div class="actions">
        <button type="button" class="btn danger" id="s-clear-library" data-i18n="settings.clearLibrary">${escapeHtml(t('settings.clearLibrary'))}</button>
      </div>
      <div class="hint" data-i18n="settings.clearLibrary.hint">${escapeHtml(t('settings.clearLibrary.hint'))}</div>
    </form>
  `;

  const form = root.querySelector('form');
  const testBtn = root.querySelector('#s-test');
  const testResult = root.querySelector('#s-test-result');

  testBtn.addEventListener('click', async () => {
    testResult.innerHTML = `<div class="test-result">${escapeHtml(t('settings.testing'))}</div>`;
    try {
      const r = await state.api('/api/settings/test', { method: 'POST' });
      if (r.fallback) {
        testResult.innerHTML = `<div class="test-result ok">${escapeHtml(t('settings.testFallback'))}</div>`;
      } else {
        const ids = (r.models || []).map((m) => m.id).slice(0, 8).join(', ');
        testResult.innerHTML = `<div class="test-result ok">${escapeHtml(t('settings.testOk', { n: r.count }))}${ids ? `<div class="hint">${escapeHtml(ids)}</div>` : ''}</div>`;
      }
    } catch (err) {
      // Detect 401 (invalid/expired key) and give actionable guidance
      const is401 = err.status === 401 || /401|000501|expired/i.test(err.message || '');
      const msg = is401 ? t('settings.testFail401') : t('settings.testFail', { msg: err.message });
      testResult.innerHTML = `<div class="test-result err">${escapeHtml(msg)}</div>`;
    }
  });

  root.querySelector('#s-reload').addEventListener('click', async () => {
    toast(t('settings.reloading'));
    const { models } = await state.api('/api/models').catch(() => ({ models: [] }));
    state.models = models || [];
    toast(t('settings.reloaded', { n: state.models.length }), 'success');
  });

  root.querySelector('#s-clear-library').addEventListener('click', async () => {
    if (!confirm(t('settings.clearConfirm'))) return;
    const [{ conversations }, { images }, { videos }] = await Promise.all([
      state.api('/api/library/conversations'),
      state.api('/api/library/images'),
      state.api('/api/library/videos'),
    ]);
    for (const c of conversations) await state.api(`/api/library/conversations/${c.id}`, { method: 'DELETE' });
    for (const i of images) await state.api(`/api/library/images/${i.id}`, { method: 'DELETE' });
    for (const v of videos) await state.api(`/api/library/videos/${v.id}`, { method: 'DELETE' });
    toast(t('settings.cleared'), 'success');
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const body = {
      agnes: {
        baseUrl: root.querySelector('#s-baseUrl').value.trim(),
        apiKey: root.querySelector('#s-apiKey').value.trim(),
        timeoutMs: settings.agnes.timeoutMs,
      },
      defaults: {
        chatModel: root.querySelector('#s-chatModel').value.trim(),
        imageModel: root.querySelector('#s-imageModel').value.trim(),
        videoModel: root.querySelector('#s-videoModel').value.trim(),
        imageSize: root.querySelector('#s-imageSize').value.trim(),
        imageCount: Number(root.querySelector('#s-imageCount').value),
        videoDuration: Number(root.querySelector('#s-videoDuration').value),
      },
    };
    try {
      await state.api('/api/settings', { method: 'PUT', body: JSON.stringify(body) });
      toast(t('settings.saved'), 'success');
      state.settings = await state.api('/api/settings');
      state.chatModel = state.settings.defaults.chatModel;
      state.imageModel = state.settings.defaults.imageModel;
      state.videoModel = state.settings.defaults.videoModel;
      refreshConnectionStatus();
    } catch (err) {
      toast(err.message, 'error');
    }
  });
}