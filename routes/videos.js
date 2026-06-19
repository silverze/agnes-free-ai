// routes/videos.js
import { Router } from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { z } from 'zod';
import { v4 as uuidv4 } from 'uuid';
import { generateVideo } from '../services/adapters/videoAdapter.js';
import { getDb, getDataDir } from '../db/helpers.js';

const router = Router();

const bodySchema = z.object({
  prompt: z.string().min(1),
  model: z.string().optional(),
  duration: z.number().int().min(1).max(60).optional(),
  image: z.string().optional(),
  saveToLibrary: z.boolean().optional(),
  tags: z.string().optional(),
});

router.post('/generations', async (req, res) => {
  const parsed = bodySchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: { message: parsed.error.message } });
  }
  const { prompt, model, duration, image, saveToLibrary, tags } = parsed.data;

  // SSE for status updates
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  const writeEvent = (event, data) =>
    res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);

  const onAbort = () => writeEvent('cancelled', {});
  req.on('close', onAbort);

  try {
    writeEvent('status', { state: 'started' });
    const result = await generateVideo({
      prompt,
      model,
      duration,
      image,
      signal: req.signal,
      onStatus: (state) => writeEvent('status', { state }),
    });

    let savedEntry = null;
    if (saveToLibrary) {
      const db = getDb();
      const dataDir = getDataDir();
      const destDir = path.join(dataDir, 'media', 'videos');
      fs.mkdirSync(destDir, { recursive: true });

      let filePath = '';
      if (result.url) {
        try {
          const dlResp = await fetch(result.url);
          if (dlResp.ok) {
            const contentType = dlResp.headers.get('content-type') || 'video/mp4';
            const ext = contentType.includes('webm') ? 'webm' : 'mp4';
            const filename = `${uuidv4()}.${ext}`;
            filePath = path.join(destDir, filename);
            const buf = Buffer.from(await dlResp.arrayBuffer());
            fs.writeFileSync(filePath, buf);
          }
        } catch (err) {
          console.error('video download failed:', err.message);
        }
      }
      const id = uuidv4();
      db.prepare(
        `INSERT INTO videos
          (id, prompt, model, duration_sec, file_path, remote_url, created_at, tags)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        id,
        prompt,
        model || null,
        duration || result.duration || null,
        filePath,
        result.url || null,
        Date.now(),
        tags || null
      );
      savedEntry = { id, filePath, url: result.url, duration: duration || result.duration };
    }

    writeEvent('done', { url: result.url, b64: result.b64, taskId: result.taskId, saved: savedEntry });
    res.end();
  } catch (err) {
    writeEvent('error', { code: err.code || 'video_error', message: err.message });
    res.end();
  }
});

export default router;