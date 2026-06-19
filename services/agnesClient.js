// services/agnesClient.js
// Thin fetch wrapper around an OpenAI-compatible gateway.
// Responsibilities:
//   - inject Authorization header
//   - normalize errors to { code, message, upstreamStatus }
//   - support streaming (returns the raw Response so caller can read body)
//   - support cancellation via AbortSignal
//   - exponential backoff retry for 429/5xx (max 3 retries)

import fs from 'node:fs';
import path from 'node:path';

let cachedConfig = null;

export function loadConfig() {
  if (cachedConfig) return cachedConfig;

  const cfgPath = path.resolve('./config.json');
  const fileCfg = fs.existsSync(cfgPath)
    ? JSON.parse(fs.readFileSync(cfgPath, 'utf8'))
    : {};

  cachedConfig = {
    agnes: {
      baseUrl: process.env.AGNES_BASE_URL || fileCfg.agnes?.baseUrl || 'https://apihub.agnes-ai.com',
      apiKey: process.env.AGNES_API_KEY || fileCfg.agnes?.apiKey || '',
      timeoutMs: fileCfg.agnes?.timeoutMs || 120000,
    },
    defaults: {
      chatModel: fileCfg.defaults?.chatModel || '',
      imageModel: fileCfg.defaults?.imageModel || '',
      videoModel: fileCfg.defaults?.videoModel || '',
      imageSize: fileCfg.defaults?.imageSize || '1024x1024',
      imageCount: fileCfg.defaults?.imageCount || 1,
      videoDuration: fileCfg.defaults?.videoDuration || 5,
    },
    server: {
      port: Number(process.env.PORT || fileCfg.server?.port || 3000),
      dataDir: process.env.DATA_DIR || fileCfg.server?.dataDir || './data',
    },
  };
  return cachedConfig;
}

export function saveConfig(next) {
  cachedConfig = next;
  fs.writeFileSync(path.resolve('./config.json'), JSON.stringify(next, null, 2));
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function jitter(ms) {
  return ms + Math.floor(Math.random() * 250);
}

function normalizeError(err, upstreamStatus) {
  if (err && err.name === 'AbortError') {
    return { code: 'aborted', message: 'Request was aborted', upstreamStatus };
  }
  return {
    code: err?.code || 'upstream_error',
    message: err?.message || 'Unknown upstream error',
    upstreamStatus: upstreamStatus ?? null,
  };
}

/**
 * Make a JSON request to the Agnes gateway.
 * @param {string} path - e.g. '/chat/completions'
 * @param {object} opts
 * @param {object} opts.body - JSON body
 * @param {AbortSignal} [opts.signal]
 * @param {number} [opts.timeoutMs]
 * @returns {Promise<any>} parsed JSON
 */
export async function requestJson(pathname, { body, signal, timeoutMs } = {}) {
  const cfg = loadConfig();
  const url = new URL(pathname, cfg.agnes.baseUrl).toString();
  const effectiveTimeout = timeoutMs ?? cfg.agnes.timeoutMs;

  let attempt = 0;
  // eslint-disable-next-line no-constant-condition
  while (true) {
    attempt += 1;
    const ac = new AbortController();
    const onAbort = () => ac.abort();
    if (signal) signal.addEventListener('abort', onAbort, { once: true });
    const timer = setTimeout(() => ac.abort(), effectiveTimeout);

    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${cfg.agnes.apiKey}`,
          'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
          'Accept': 'application/json',
        },
        body: JSON.stringify(body),
        signal: ac.signal,
      });

      clearTimeout(timer);
      if (signal) signal.removeEventListener('abort', onAbort);

      if (!res.ok) {
        const text = await res.text().catch(() => '');
        const err = new Error(
          `Upstream ${res.status}: ${text.slice(0, 500) || res.statusText}`
        );
        err.code = `http_${res.status}`;
        err.upstreamStatus = res.status;

        // Retry on 429/5xx
        if ((res.status === 429 || res.status >= 500) && attempt < 3) {
          await sleep(jitter(500 * attempt));
          continue;
        }
        throw err;
      }

      return await res.json();
    } catch (err) {
      clearTimeout(timer);
      if (signal) signal.removeEventListener('abort', onAbort);

      // Retry network errors too
      if (
        err.upstreamStatus === undefined &&
        err.code !== 'aborted' &&
        attempt < 3
      ) {
        await sleep(jitter(500 * attempt));
        continue;
      }
      throw normalizeError(err, err.upstreamStatus);
    }
  }
}

/**
 * Make a streaming request and return the raw Response so the caller can read its body.
 * @param {string} pathname
 * @param {object} opts
 * @param {object} opts.body
 * @param {AbortSignal} [opts.signal]
 */
export async function requestStream(pathname, { body, signal, timeoutMs } = {}) {
  const cfg = loadConfig();
  const url = new URL(pathname, cfg.agnes.baseUrl).toString();
  const effectiveTimeout = timeoutMs ?? cfg.agnes.timeoutMs;

  const ac = new AbortController();
  const onAbort = () => ac.abort();
  if (signal) signal.addEventListener('abort', onAbort, { once: true });
  const timer = setTimeout(() => ac.abort(), effectiveTimeout);

  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${cfg.agnes.apiKey}`,
        Accept: 'text/event-stream, application/json',
        'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
      },
      body: JSON.stringify({ ...body, stream: true }),
      signal: ac.signal,
    });

    if (!res.ok) {
      const text = await res.text().catch(() => '');
      const err = new Error(`Upstream ${res.status}: ${text.slice(0, 500) || res.statusText}`);
      err.code = `http_${res.status}`;
      err.upstreamStatus = res.status;
      throw err;
    }

    return res;
  } catch (err) {
    clearTimeout(timer);
    if (signal) signal.removeEventListener('abort', onAbort);
    throw normalizeError(err, err.upstreamStatus);
  }
}

/**
 * Plain GET (used for /models and video polling).
 * If `absoluteUrl` is true, `pathname` is treated as a full URL and used as-is.
 * (Needed for video polling, which is on a different path than baseUrl's /v1 prefix.)
 */
export async function requestGet(pathname, { signal, timeoutMs = 30000, absoluteUrl = false } = {}) {
  const cfg = loadConfig();
  const url = absoluteUrl ? pathname : new URL(pathname, cfg.agnes.baseUrl).toString();

  const ac = new AbortController();
  const onAbort = () => ac.abort();
  if (signal) signal.addEventListener('abort', onAbort, { once: true });
  const timer = setTimeout(() => ac.abort(), timeoutMs);

  try {
    const res = await fetch(url, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${cfg.agnes.apiKey}`,
        Accept: 'application/json',
        'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
      },
      signal: ac.signal,
    });
    clearTimeout(timer);
    if (signal) signal.removeEventListener('abort', onAbort);

    if (!res.ok) {
      const text = await res.text().catch(() => '');
      const err = new Error(`Upstream ${res.status}: ${text.slice(0, 500) || res.statusText}`);
      err.code = `http_${res.status}`;
      err.upstreamStatus = res.status;
      throw err;
    }
    return await res.json();
  } catch (err) {
    clearTimeout(timer);
    if (signal) signal.removeEventListener('abort', onAbort);
    throw normalizeError(err, err.upstreamStatus);
  }
}