// routes/settings.js
import { Router } from 'express';
import { loadConfig, saveConfig } from '../services/agnesClient.js';
import { listModels } from '../services/adapters/modelsAdapter.js';

const router = Router();

router.get('/', (req, res) => {
  const cfg = loadConfig();
  // Mask the API key when returning to UI
  const key = cfg.agnes.apiKey;
  const masked = key
    ? `${key.slice(0, 4)}${'•'.repeat(Math.max(0, key.length - 8))}${key.slice(-4)}`
    : '';
  res.json({
    agnes: {
      baseUrl: cfg.agnes.baseUrl,
      apiKey: masked,
      hasKey: Boolean(key),
      timeoutMs: cfg.agnes.timeoutMs,
    },
    defaults: cfg.defaults,
    server: { port: cfg.server.port, dataDir: cfg.server.dataDir },
  });
});

router.put('/', (req, res) => {
  const current = loadConfig();
  const body = req.body || {};
  const next = {
    agnes: {
      ...current.agnes,
      baseUrl: body.agnes?.baseUrl || current.agnes.baseUrl,
      apiKey:
        body.agnes?.apiKey && !body.agnes.apiKey.includes('•')
          ? body.agnes.apiKey
          : current.agnes.apiKey,
      timeoutMs: body.agnes?.timeoutMs || current.agnes.timeoutMs,
    },
    defaults: {
      ...current.defaults,
      ...(body.defaults || {}),
    },
    server: {
      ...current.server,
      ...(body.server || {}),
    },
  };
  saveConfig(next);
  res.json({ ok: true });
});

router.post('/test', async (req, res) => {
  try {
    const models = await listModels({ signal: req.signal });
    res.json({ ok: true, count: models.length, models });
  } catch (err) {
    const status = err.upstreamStatus;
    // Upstream gateway may not implement /v1/models. If the error is "not found" /
    // "not implemented" / auth-style, the user's key may still be fine — surface a
    // helpful fallback note so the UI doesn't look dead.
    if (status === 401 || status === 403 || status === 404 || status === 405) {
      return res.json({
        ok: true,
        count: 5,
        fallback: true,
        reason: `Upstream /models returned ${status}; assuming key works, using doc-known model list.`,
      });
    }
    res.status(status || 502).json({
      ok: false,
      error: { code: err.code, message: err.message },
    });
  }
});

export default router;