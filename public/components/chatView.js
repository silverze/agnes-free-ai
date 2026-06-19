// public/components/chatView.js
import { state, escapeHtml, refreshModelSelectForRoute, t } from '../app.js';
import { toast } from './toast.js';
import { applyTranslations } from '../i18n.js';

export async function renderChat(root) {
  refreshModelSelectForRoute();
  await loadConversations();

  const wrap = document.createElement('div');
  wrap.className = 'chat-wrap';
  wrap.innerHTML = `
    <div class="chat-conv-list" id="chat-conv-list"></div>
    <div class="chat-thread" id="chat-thread">
      <div class="empty-state">
        <div class="icon">💬</div>
        <div class="title" data-i18n="chat.empty.title">${escapeHtml(t('chat.empty.title'))}</div>
        <div class="hint" data-i18n="chat.empty.hint">${escapeHtml(t('chat.empty.hint'))}</div>
      </div>
    </div>
    <div class="chat-composer">
      <div class="chat-composer-inner">
        <textarea id="chat-input" data-i18n-placeholder="chat.input.placeholder" placeholder="${escapeHtml(t('chat.input.placeholder'))}" rows="2"></textarea>
        <div class="chat-composer-actions">
          <div class="left">
            <button class="btn ghost" id="chat-new" data-i18n="chat.new">${escapeHtml(t('chat.new'))}</button>
            <button class="btn ghost" id="chat-clear" data-i18n="chat.clear">${escapeHtml(t('chat.clear'))}</button>
          </div>
          <div class="right">
            <button class="btn" id="chat-stop" disabled data-i18n="chat.stop">${escapeHtml(t('chat.stop'))}</button>
            <button class="btn primary" id="chat-send" data-i18n="chat.send">${escapeHtml(t('chat.send'))}</button>
          </div>
        </div>
      </div>
    </div>
  `;
  root.appendChild(wrap);

  renderConvChips();

  let currentController = null;
  const input = wrap.querySelector('#chat-input');
  const sendBtn = wrap.querySelector('#chat-send');
  const stopBtn = wrap.querySelector('#chat-stop');
  const newBtn = wrap.querySelector('#chat-new');
  const clearBtn = wrap.querySelector('#chat-clear');
  const thread = wrap.querySelector('#chat-thread');

  newBtn.addEventListener('click', () => {
    state.activeConversationId = null;
    renderConvChips();
    thread.innerHTML = `
      <div class="empty-state">
        <div class="icon">💬</div>
        <div class="title">${escapeHtml(t('chat.empty.title'))}</div>
        <div class="hint">${escapeHtml(t('chat.empty.hint'))}</div>
      </div>`;
    input.value = '';
    input.focus();
  });

  clearBtn.addEventListener('click', () => {
    if (!state.activeConversationId) return;
    if (!confirm(t('chat.delete.confirm'))) return;
    state.api(`/api/library/conversations/${state.activeConversationId}`, { method: 'DELETE' })
      .then(() => {
        delete state.messagesByConversation[state.activeConversationId];
        state.activeConversationId = null;
        loadConversations().then(renderConvChips);
        thread.innerHTML = `
        <div class="empty-state">
          <div class="icon">💬</div>
          <div class="title">${escapeHtml(t('chat.empty.title'))}</div>
          <div class="hint">${escapeHtml(t('chat.empty.hint'))}</div>
        </div>`;
        toast(t('chat.deleted'), 'success');
      })
      .catch((err) => toast(err.message, 'error'));
  });

  sendBtn.addEventListener('click', () => doSend());
  stopBtn.addEventListener('click', () => currentController?.abort());

  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      doSend();
    }
  });

  async function doSend() {
    const text = input.value.trim();
    if (!text) return;
    if (!state.chatModel) {
      // No chat model — usually because /api/models returned 401 (key rejected).
      toast(t('settings.testFail401'), 'error');
      return;
    }

    if (!state.activeConversationId) {
      try {
        const conv = await state.api('/api/library/conversations', {
          method: 'POST',
          body: JSON.stringify({ title: text.slice(0, 60), model: state.chatModel }),
        });
        state.activeConversationId = conv.id;
        state.conversations.unshift(conv);
        renderConvChips();
      } catch (err) {
        toast(err.message, 'error');
        return;
      }
    }

    if (thread.querySelector('.empty-state')) thread.innerHTML = '';

    const userEl = document.createElement('div');
    userEl.className = 'chat-msg user';
    userEl.innerHTML = `<div class="msg-role">${escapeHtml(t('chat.role.you'))}</div><div>${escapeHtml(text)}</div>`;
    thread.appendChild(userEl);

    const asstEl = document.createElement('div');
    asstEl.className = 'chat-msg assistant streaming';
    asstEl.innerHTML = `<div class="msg-role">${escapeHtml(t('chat.role.assistant'))}</div><div class="text"></div>`;
    thread.appendChild(asstEl);
    const asstText = asstEl.querySelector('.text');

    input.value = '';
    sendBtn.disabled = true;
    stopBtn.disabled = false;

    const history = state.messagesByConversation[state.activeConversationId] || [];
    const messages = [
      ...history.map((m) => ({ role: m.role, content: m.content })),
      { role: 'user', content: text },
    ];

    currentController = new AbortController();

    let fullText = '';
    try {
      const res = await fetch('/api/chat/stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          conversationId: state.activeConversationId,
          messages,
          model: state.chatModel,
        }),
        signal: currentController.signal,
      });

      if (!res.ok || !res.body) {
        const errText = await res.text().catch(() => '');
        throw new Error(`HTTP ${res.status}: ${errText.slice(0, 200)}`);
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buf = '';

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
            if (!trimmed) continue;
            const colonIdx = trimmed.indexOf(':');
            if (colonIdx === -1) continue;
            const field = trimmed.slice(0, colonIdx).trim();
            const data = trimmed.slice(colonIdx + 1).trim();
            if (field === 'data' && data) {
              try {
                const payload = JSON.parse(data);
                // Skip [DONE] / meta events silently
                if (payload && typeof payload === 'object') {
                  if (payload.text) {
                    fullText += payload.text;
                    asstText.textContent = fullText;
                    thread.scrollTop = thread.scrollHeight;
                  }
                  // 'done' event: nothing to do, just marks end
                }
              } catch { /* ignore non-JSON frames */ }
            }
          }
        }
      }
      asstEl.classList.remove('streaming');
      if (!state.messagesByConversation[state.activeConversationId]) {
        state.messagesByConversation[state.activeConversationId] = [];
      }
      state.messagesByConversation[state.activeConversationId].push(
        { role: 'user', content: text },
        { role: 'assistant', content: fullText }
      );
      loadConversations().then(renderConvChips);
    } catch (err) {
      asstEl.classList.remove('streaming');
      if (err.name === 'AbortError') {
        asstText.textContent = fullText + (fullText ? '\n\n_' + t('chat.stopped') + '_' : '_' + t('chat.stopped') + '_');
      } else {
        toast(err.message, 'error');
        asstText.textContent = fullText + (fullText ? `\n\n_${t('chat.errorPrefix')}${err.message}_` : `_${t('chat.errorPrefix')}${err.message}_`);
      }
    } finally {
      sendBtn.disabled = false;
      stopBtn.disabled = true;
      currentController = null;
    }
  }

  function renderConvChips() {
    const list = wrap.querySelector('#chat-conv-list');
    list.innerHTML = '';
    if (state.conversations.length === 0) return;

    for (const conv of state.conversations.slice(0, 30)) {
      const chip = document.createElement('span');
      chip.className = 'chat-conv-chip' + (conv.id === state.activeConversationId ? ' active' : '');
      chip.innerHTML = `<span class="conv-title">${escapeHtml(conv.title)}</span><span class="conv-x" title="${escapeHtml(t('common.delete'))}">×</span>`;
      chip.querySelector('.conv-title').addEventListener('click', () => {
        state.activeConversationId = conv.id;
        renderConvChips();
        loadConversationMessages(conv.id).then(() => renderThread(thread));
      });
      chip.querySelector('.conv-x').addEventListener('click', async (e) => {
        e.stopPropagation();
        if (!confirm(t('chat.delete.confirm'))) return;
        await state.api(`/api/library/conversations/${conv.id}`, { method: 'DELETE' });
        state.conversations = state.conversations.filter((c) => c.id !== conv.id);
        delete state.messagesByConversation[conv.id];
        if (state.activeConversationId === conv.id) {
          state.activeConversationId = null;
          thread.innerHTML = `
            <div class="empty-state">
              <div class="icon">💬</div>
              <div class="title">${escapeHtml(t('chat.empty.title'))}</div>
              <div class="hint">${escapeHtml(t('chat.empty.hint'))}</div>
            </div>`;
        }
        renderConvChips();
      });
      list.appendChild(chip);
    }

    if (state.activeConversationId) {
      loadConversationMessages(state.activeConversationId).then(() => renderThread(thread));
    }
  }

  function renderThread(threadEl) {
    const msgs = state.messagesByConversation[state.activeConversationId] || [];
    if (msgs.length === 0) {
      threadEl.innerHTML = `
        <div class="empty-state">
          <div class="icon">💬</div>
          <div class="title">${escapeHtml(t('chat.empty.title'))}</div>
          <div class="hint">${escapeHtml(t('chat.empty.hint'))}</div>
        </div>`;
      return;
    }
    threadEl.innerHTML = '';
    for (const m of msgs) {
      const div = document.createElement('div');
      div.className = `chat-msg ${m.role}`;
      const role = m.role === 'user' ? t('chat.role.you') : t('chat.role.assistant');
      div.innerHTML = `<div class="msg-role">${escapeHtml(role)}</div><div>${escapeHtml(m.content)}</div>`;
      threadEl.appendChild(div);
    }
    threadEl.scrollTop = threadEl.scrollHeight;
  }
}

async function loadConversations() {
  try {
    const { conversations } = await state.api('/api/library/conversations');
    state.conversations = conversations || [];
  } catch (err) {
    // silent
  }
}

async function loadConversationMessages(id) {
  try {
    const { messages } = await state.api(`/api/library/conversations/${id}/messages`);
    state.messagesByConversation[id] = messages || [];
  } catch (err) {
    state.messagesByConversation[id] = [];
  }
}