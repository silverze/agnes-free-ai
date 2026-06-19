// routes/library.js
import { Router } from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { v4 as uuidv4 } from 'uuid';
import { getDb, getDataDir } from '../db/helpers.js';

const router = Router();

// ---------- Conversations ----------

router.get('/conversations', (req, res) => {
  const db = getDb();
  const q = (req.query.q || '').toString().trim().toLowerCase();
  let rows = db
    .prepare(
      `SELECT c.id, c.title, c.model, c.created_at, c.updated_at,
              (SELECT COUNT(*) FROM messages m WHERE m.conversation_id = c.id) AS message_count
       FROM conversations c
       ORDER BY c.updated_at DESC
       LIMIT 200`
    )
    .all();
  if (q) {
    rows = rows.filter((r) => r.title.toLowerCase().includes(q));
  }
  res.json({ conversations: rows });
});

router.post('/conversations', (req, res) => {
  const { title, model, systemPrompt } = req.body || {};
  const db = getDb();
  const id = uuidv4();
  const now = Date.now();
  db.prepare(
    `INSERT INTO conversations (id, title, model, system_prompt, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?)`
  ).run(id, title || 'New chat', model || null, systemPrompt || null, now, now);
  res.json({ id, title: title || 'New chat', model, created_at: now, updated_at: now });
});

router.get('/conversations/:id/messages', (req, res) => {
  const db = getDb();
  const messages = db
    .prepare(
      `SELECT id, role, content, created_at FROM messages WHERE conversation_id = ? ORDER BY created_at ASC`
    )
    .all(req.params.id);
  res.json({ messages });
});

router.delete('/conversations/:id', (req, res) => {
  const db = getDb();
  db.prepare('DELETE FROM conversations WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
});

router.patch('/conversations/:id', (req, res) => {
  const { title } = req.body || {};
  if (typeof title !== 'string' || !title.trim()) {
    return res.status(400).json({ error: { message: 'title is required' } });
  }
  const db = getDb();
  const info = db
    .prepare('UPDATE conversations SET title = ?, updated_at = ? WHERE id = ?')
    .run(title.trim(), Date.now(), req.params.id);
  if (info.changes === 0) return res.status(404).json({ error: { message: 'not found' } });
  res.json({ ok: true });
});

// ---------- Images ----------

router.get('/images', (req, res) => {
  const db = getDb();
  const q = (req.query.q || '').toString().trim().toLowerCase();
  let rows = db
    .prepare(
      `SELECT id, prompt, negative_prompt, model, size, file_path, remote_url, created_at, tags
       FROM images ORDER BY created_at DESC LIMIT 500`
    )
    .all();
  if (q) rows = rows.filter((r) => r.prompt.toLowerCase().includes(q));
  res.json({ images: rows });
});

router.delete('/images/:id', (req, res) => {
  const db = getDb();
  const row = db.prepare('SELECT file_path FROM images WHERE id = ?').get(req.params.id);
  if (!row) return res.status(404).json({ error: { message: 'not found' } });
  if (row.file_path && fs.existsSync(row.file_path)) {
    try {
      fs.unlinkSync(row.file_path);
    } catch (err) {
      console.error('unlink image failed:', err.message);
    }
  }
  db.prepare('DELETE FROM images WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
});

// ---------- Videos ----------

router.get('/videos', (req, res) => {
  const db = getDb();
  const q = (req.query.q || '').toString().trim().toLowerCase();
  let rows = db
    .prepare(
      `SELECT id, prompt, model, duration_sec, file_path, remote_url, created_at, tags
       FROM videos ORDER BY created_at DESC LIMIT 500`
    )
    .all();
  if (q) rows = rows.filter((r) => r.prompt.toLowerCase().includes(q));
  res.json({ videos: rows });
});

router.delete('/videos/:id', (req, res) => {
  const db = getDb();
  const row = db.prepare('SELECT file_path FROM videos WHERE id = ?').get(req.params.id);
  if (!row) return res.status(404).json({ error: { message: 'not found' } });
  if (row.file_path && fs.existsSync(row.file_path)) {
    try {
      fs.unlinkSync(row.file_path);
    } catch (err) {
      console.error('unlink video failed:', err.message);
    }
  }
  db.prepare('DELETE FROM videos WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
});

// ---------- Media streaming ----------

function contentTypeFor(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  switch (ext) {
    case '.png':
      return 'image/png';
    case '.jpg':
    case '.jpeg':
      return 'image/jpeg';
    case '.webp':
      return 'image/webp';
    case '.gif':
      return 'image/gif';
    case '.mp4':
      return 'video/mp4';
    case '.webm':
      return 'video/webm';
    case '.mov':
      return 'video/quicktime';
    default:
      return 'application/octet-stream';
  }
}

router.get('/media/:kind/:id', (req, res) => {
  const { kind, id } = req.params;
  if (!['images', 'videos'].includes(kind)) {
    return res.status(400).json({ error: { message: 'invalid kind' } });
  }
  const db = getDb();
  const table = kind === 'images' ? 'images' : 'videos';
  const row = db.prepare(`SELECT file_path, remote_url FROM ${table} WHERE id = ?`).get(id);
  if (!row) return res.status(404).json({ error: { message: 'not found' } });

  // Prefer local file
  if (row.file_path && fs.existsSync(row.file_path)) {
    res.setHeader('Content-Type', contentTypeFor(row.file_path));
    res.setHeader('Cache-Control', 'public, max-age=86400');
    return fs.createReadStream(row.file_path).pipe(res);
  }

  // Fallback: redirect to remote URL
  if (row.remote_url) {
    return res.redirect(row.remote_url);
  }

  res.status(404).json({ error: { message: 'media not available' } });
});

export default router;