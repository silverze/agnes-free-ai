// routes/images.js
import { Router } from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { z } from 'zod';
import { v4 as uuidv4 } from 'uuid';
import { generateImages, downloadToFile } from '../services/adapters/imageAdapter.js';
import { getDb, getDataDir } from '../db/helpers.js';

const router = Router();

const bodySchema = z.object({
  prompt: z.string().min(1),
  negativePrompt: z.string().optional(),
  model: z.string().optional(),
  size: z.string().optional(),
  n: z.number().int().min(1).max(4).optional(),
  saveToLibrary: z.boolean().optional(),
  tags: z.string().optional(),
});

router.post('/generations', async (req, res) => {
  const parsed = bodySchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: { message: parsed.error.message } });
  }
  const { prompt, negativePrompt, model, size, n, saveToLibrary, tags } = parsed.data;

  try {
    const results = await generateImages({
      prompt,
      negativePrompt,
      model,
      size,
      n,
      signal: req.signal,
    });

    if (!saveToLibrary) {
      return res.json({
        images: results.map((r) => ({ url: r.url, b64: r.b64, revisedPrompt: r.revisedPrompt })),
      });
    }

    // Save to library
    const db = getDb();
    const dataDir = getDataDir();
    const destDir = path.join(dataDir, 'media', 'images');
    fs.mkdirSync(destDir, { recursive: true });

    const saved = [];
    for (const r of results) {
      let filePath = null;
      let sizeBytes = null;
      let contentType = null;
      if (r.url) {
        try {
          const dl = await downloadToFile(r.url, destDir);
          filePath = dl.filePath;
          sizeBytes = dl.size;
          contentType = dl.contentType;
        } catch (err) {
          console.error('image download failed:', err.message);
        }
      }
      const id = uuidv4();
      db.prepare(
        `INSERT INTO images
          (id, prompt, negative_prompt, model, size, file_path, remote_url, created_at, tags)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        id,
        prompt,
        negativePrompt || null,
        model || null,
        size || null,
        filePath || '',
        r.url || null,
        Date.now(),
        tags || null
      );
      saved.push({
        id,
        url: r.url,
        revisedPrompt: r.revisedPrompt,
        filePath,
        size: sizeBytes,
        contentType,
      });
    }

    res.json({ images: saved });
  } catch (err) {
    res.status(err.upstreamStatus || 502).json({
      error: { code: err.code, message: err.message },
    });
  }
});

export default router;