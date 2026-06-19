// routes/chat.js
import { Router } from 'express';
import { z } from 'zod';
import { v4 as uuidv4 } from 'uuid';
import {
  chatCompletion,
  chatCompletionStream,
  consumeSse,
} from '../services/adapters/chatAdapter.js';
import { getDb } from '../db/sqlite.js';

const router = Router();

const bodySchema = z.object({
  conversationId: z.string().nullable().optional(),
  messages: z.array(
    z.object({
      role: z.enum(['system', 'user', 'assistant']),
      content: z.string(),
    })
  ),
  model: z.string().optional(),
  temperature: z.number().optional(),
  maxTokens: z.number().optional(),
});

// Non-streaming
router.post('/', async (req, res) => {
  const parsed = bodySchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: { message: parsed.error.message } });
  }
  const { conversationId, messages, model, temperature, maxTokens } = parsed.data;
  try {
    const { content } = await chatCompletion({
      messages,
      model,
      temperature,
      maxTokens,
      signal: req.signal,
    });
    // Optionally persist
    persistTurn(conversationId, messages, { role: 'assistant', content });
    res.json({ content, conversationId });
  } catch (err) {
    res.status(err.upstreamStatus || 502).json({
      error: { code: err.code, message: err.message },
    });
  }
});

// Streaming via SSE
router.post('/stream', async (req, res) => {
  const parsed = bodySchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: { message: parsed.error.message } });
  }
  const { conversationId, messages, model, temperature, maxTokens } = parsed.data;

  // SSE headers
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();

  // Heartbeat: send a comment every 15s so the browser/proxy doesn't time out
  const heartbeat = setInterval(() => {
    try { res.write(': ping\n\n'); } catch { /* ignore */ }
  }, 15000);

  let upstream;
  try {
    upstream = await chatCompletionStream({
      messages,
      model,
      temperature,
      maxTokens,
      signal: req.signal,
    });
  } catch (err) {
    clearInterval(heartbeat);
    res.write(`event: error\ndata: ${JSON.stringify({ code: err.code, message: err.message })}\n\n`);
    res.end();
    return;
  }

  // Forward upstream stream to client
  // Two options: forward raw bytes (best fidelity) or re-emit as our own SSE
  // We re-emit a single event type "delta" with { text } payload for consistency.
  const reader = upstream.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let fullText = '';

  const writeEvent = (event, data) => {
    res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  };

  const onAbort = () => {
    reader.cancel().catch(() => {});
  };
  req.on('close', () => {
    onAbort();
    clearInterval(heartbeat);
  });

  try {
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
          if (payload === '[DONE]') {
            writeEvent('done', { conversationId });
            persistTurn(conversationId, messages, { role: 'assistant', content: fullText });
            res.end();
            return;
          }
          try {
            const json = JSON.parse(payload);
            const delta =
              json?.choices?.[0]?.delta?.content ??
              json?.choices?.[0]?.text ??
              '';
            if (delta) {
              fullText += delta;
              writeEvent('delta', { text: delta });
            }
          } catch {
            /* ignore non-JSON */
          }
        }
      }
    }
    writeEvent('done', { conversationId });
    persistTurn(conversationId, messages, { role: 'assistant', content: fullText });
    res.end();
  } catch (err) {
    writeEvent('error', { code: err.code || 'stream_error', message: err.message });
    res.end();
  } finally {
    clearInterval(heartbeat);
  }
});

function persistTurn(conversationId, inputMessages, assistantMsg) {
  if (!conversationId) return;
  try {
    const db = getDb();
    const now = Date.now();

    // Ensure conversation row exists
    const conv = db
      .prepare('SELECT id FROM conversations WHERE id = ?')
      .get(conversationId);
    if (!conv) {
      const title =
        inputMessages.find((m) => m.role === 'user')?.content?.slice(0, 60) ||
        'New chat';
      db.prepare(
        `INSERT INTO conversations (id, title, model, system_prompt, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?)`
      ).run(conversationId, title, null, null, now, now);
    } else {
      db.prepare('UPDATE conversations SET updated_at = ? WHERE id = ?').run(now, conversationId);
    }

    // Persist the last user message (if not yet stored)
    const lastUser = [...inputMessages].reverse().find((m) => m.role === 'user');
    if (lastUser) {
      const existing = db
        .prepare(
          `SELECT id FROM messages WHERE conversation_id = ? AND role = 'user' AND content = ?`
        )
        .get(conversationId, lastUser.content);
      if (!existing) {
        db.prepare(
          `INSERT INTO messages (id, conversation_id, role, content, created_at) VALUES (?, ?, ?, ?, ?)`
        ).run(uuidv4(), conversationId, 'user', lastUser.content, now);
      }
    }

    // Persist assistant
    if (assistantMsg?.content) {
      db.prepare(
        `INSERT INTO messages (id, conversation_id, role, content, created_at) VALUES (?, ?, ?, ?, ?)`
      ).run(uuidv4(), conversationId, 'assistant', assistantMsg.content, now);
    }
  } catch (err) {
    console.error('persistTurn failed:', err.message);
  }
}

export default router;