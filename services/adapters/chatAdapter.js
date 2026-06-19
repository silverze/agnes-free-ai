// services/adapters/chatAdapter.js
import { requestJson, requestStream } from '../agnesClient.js';

/**
 * Non-streaming chat completion.
 * @param {object} params
 * @param {Array<{role:string,content:string}>} params.messages
 * @param {string} [params.model]
 * @param {number} [params.temperature]
 * @param {number} [params.maxTokens]
 * @param {AbortSignal} [params.signal]
 * @returns {Promise<{content:string, raw:any}>}
 */
export async function chatCompletion(params) {
  const cfg = (await import('../agnesClient.js')).loadConfig();
  const body = {
    model: params.model || cfg.defaults.chatModel,
    messages: params.messages,
  };
  if (params.temperature != null) body.temperature = params.temperature;
  if (params.maxTokens != null) body.max_tokens = params.maxTokens;

  const data = await requestJson('/v1/chat/completions', {
    body,
    signal: params.signal,
  });

  const choice = data?.choices?.[0];
  const content =
    choice?.message?.content ??
    choice?.text ??
    data?.content ??
    '';
  return { content, raw: data };
}

/**
 * Streaming chat completion. Returns the raw Response (text/event-stream).
 * Caller is responsible for parsing SSE frames.
 */
export function chatCompletionStream(params) {
  const body = {
    model: params.model,
    messages: params.messages,
  };
  if (params.temperature != null) body.temperature = params.temperature;
  if (params.maxTokens != null) body.max_tokens = params.maxTokens;

  return requestStream('/v1/chat/completions', {
    body,
    signal: params.signal,
  });
}

/**
 * Helper: parse an SSE stream and yield delta strings.
 * @param {Response} res
 * @param {(delta:string, full:string) => void} onDelta
 * @returns {Promise<string>} the full assembled content
 */
export async function consumeSse(res, onDelta) {
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let full = '';

  // eslint-disable-next-line no-constant-condition
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    let idx;
    while ((idx = buffer.indexOf('\n\n')) !== -1) {
      const frame = buffer.slice(0, idx);
      buffer = buffer.slice(idx + 2);

      for (const line of frame.split('\n')) {
        const trimmed = line.trim();
        if (!trimmed || !trimmed.startsWith('data:')) continue;
        const payload = trimmed.slice(5).trim();
        if (payload === '[DONE]') continue;
        try {
          const json = JSON.parse(payload);
          const delta =
            json?.choices?.[0]?.delta?.content ??
            json?.choices?.[0]?.text ??
            '';
          if (delta) {
            full += delta;
            onDelta(delta, full);
          }
        } catch {
          /* ignore non-JSON frames */
        }
      }
    }
  }
  return full;
}