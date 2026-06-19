// server.js
import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import morgan from 'morgan';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

import { loadConfig } from './services/agnesClient.js';
import { getDb } from './db/sqlite.js';

import modelsRoute from './routes/models.js';
import chatRoute from './routes/chat.js';
import imagesRoute from './routes/images.js';
import videosRoute from './routes/videos.js';
import libraryRoute from './routes/library.js';
import settingsRoute from './routes/settings.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const cfg = loadConfig();

// Initialize DB on boot
getDb(cfg.server.dataDir);

const app = express();

// Strip Authorization / apiKey from morgan logs
morgan.token('safe-req', (req) => {
  const auth = req.headers.authorization ? '[redacted]' : '-';
  return `${req.method} ${req.originalUrl} auth=${auth}`;
});

app.use(cors());
app.use(express.json({ limit: '5mb' }));
app.use(morgan(':date[iso] :safe-req :status :res[content-length] - :response-time ms'));

// API routes
app.use('/api/models', modelsRoute);
app.use('/api/chat', chatRoute);
app.use('/api/images', imagesRoute);
app.use('/api/videos', videosRoute);
app.use('/api/library', libraryRoute);
app.use('/api/settings', settingsRoute);

app.get('/api/health', (req, res) => {
  res.json({
    ok: true,
    hasKey: Boolean(cfg.agnes.apiKey),
    baseUrl: cfg.agnes.baseUrl,
  });
});

// Static frontend
const publicDir = path.join(__dirname, 'public');
app.use(express.static(publicDir, {
  etag: true,
  setHeaders: (res, filePath) => {
    // Dev: prevent stale HTML/JS/CSS so UI updates take effect on hard-reload
    if (/\.(html|js|css|map)$/.test(filePath)) {
      res.setHeader('Cache-Control', 'no-store');
    }
  },
}));

// SPA fallback — return index.html for unmatched non-API GETs
app.get(/^\/(?!api\/).*/, (req, res, next) => {
  if (req.method !== 'GET') return next();
  const indexPath = path.join(publicDir, 'index.html');
  if (fs.existsSync(indexPath)) {
    return res.sendFile(indexPath);
  }
  next();
});

// Centralized error handler
app.use((err, req, res, _next) => {
  console.error('Unhandled error:', err);
  res.status(err.status || 500).json({
    error: { code: err.code || 'internal', message: err.message },
  });
});

const port = cfg.server.port;
const host = process.env.HOST || '0.0.0.0';
app.listen(port, host, () => {
  console.log(`Agnes Studio listening on http://${host}:${port}`);
  console.log(`  Base URL: ${cfg.agnes.baseUrl}`);
  console.log(`  API key:  ${cfg.agnes.apiKey ? '[set]' : '[missing]'}`);
  console.log(`  Data dir: ${cfg.server.dataDir}`);
});