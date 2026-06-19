// routes/models.js
import { Router } from 'express';
import { listModels } from '../services/adapters/modelsAdapter.js';

const router = Router();
const cache = { at: 0, data: null };
const CACHE_TTL_MS = 5 * 60 * 1000;

// Per official docs (agnes-doc.md), the known-good model IDs as of 2026-06.
// Used as a fallback when /v1/models is unavailable (e.g. 401, 404, 405) so the
// UI picker is never empty for users with a valid key.
const FALLBACK_MODELS = [
  { id: 'agnes-1.5-flash', owned_by: 'sapiens', capabilities: ['chat'] },
  { id: 'agnes-2.0-flash', owned_by: 'sapiens', capabilities: ['chat', 'tools', 'vision'] },
  { id: 'agnes-image-2.0-flash', owned_by: 'sapiens', capabilities: ['image'] },
  { id: 'agnes-image-2.1-flash', owned_by: 'sapiens', capabilities: ['image'] },
  { id: 'agnes-video-v2.0', owned_by: 'sapiens', capabilities: ['video'] },
];

router.get('/', async (req, res) => {
  // Serve cache if fresh
  if (cache.data && Date.now() - cache.at < CACHE_TTL_MS) {
    return res.json({ models: cache.data, cached: true });
  }

  try {
    const models = await listModels({ signal: req.signal });
    if (Array.isArray(models) && models.length) {
      cache.at = Date.now();
      cache.data = models;
      return res.json({ models });
    }
    // Empty array — fall through to fallback
  } catch (err) {
    // If upstream said the endpoint isn't implemented, or auth failed, fall back
    // to the doc-cited model list. For other errors, surface them.
    const status = err.upstreamStatus;
    if (status === 401 || status === 403 || status === 404 || status === 405) {
      cache.at = Date.now();
      cache.data = FALLBACK_MODELS;
      return res.json({
        models: FALLBACK_MODELS,
        fallback: true,
        reason: `Upstream /models returned ${status}; using doc-known model list.`,
      });
    }
    return res.status(status || 502).json({
      error: { code: err.code || 'upstream_error', message: err.message },
    });
  }

  // Empty result → fallback
  cache.at = Date.now();
  cache.data = FALLBACK_MODELS;
  return res.json({ models: FALLBACK_MODELS, fallback: true });
});

export default router;
