# ✨ Agnes Studio

> **A friendly web UI for the [Agnes AI](https://agnes-ai.com) free API** — chat, images, videos, and a local library for everything you make.

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Node ≥ 20](https://img.shields.io/badge/node-%E2%89%A520-green.svg)](package.json)
[![i18n: en / zh](https://img.shields.io/badge/i18n-en%20%2F%20zh-blueviolet)](#languages)

🌐 **Languages:** [English](README.md) · [简体中文](README.zh-CN.md)

---

## Why this exists

[Agnes AI](https://agnes-ai.com) exposes a free OpenAI-compatible gateway with chat, image, and video models. Their dashboard works, but there's no good UI for **multi-turn chat history, library management, or browsing what you've generated**. This app fills that gap with:

- 💬 **Chat** — multi-turn streaming conversations, switch models on the fly
- 🎨 **Images** — text-to-image with gallery + lightbox, image-to-image (i2i) on the way
- 🎬 **Videos** — async text-to-video with live polling, inline player
- 📚 **Library** — browse / search / re-download / delete everything you've saved
- ⚙️ **Settings** — base URL, API key, default models, theme, language
- 🌐 **Bilingual UI** — switch between English and 中文 on the fly

UI is inspired by Poe (sidebar + conversation chips), Perplexity (clean streaming bubbles), and ChatGPT (three-column shell).

---

## Quick start

```bash
# 1. Install
npm install

# 2. Set up your config
cp .env.example .env
# then edit .env and paste your Agnes API key

# 3. Initialize the database
npm run init-db

# 4. Start
npm start
# → Agnes Studio listening on http://localhost:3335
```

Open <http://localhost:3335>, go to **Settings**, click **Test connection** (you should see 5 models), pick one, and start chatting.

> Default port is **3335** (not 3000 — that one is usually taken by code-server and other dev tools). Change with `PORT=4000 npm start`.

---

## Configuration

There are two ways to set your API key. Both work; `.env` wins on boot, Settings writes back to `config.json` at runtime.

### A) `.env` (recommended for servers / first-time setup)

```ini
PORT=3335
AGNES_BASE_URL=https://apihub.agnes-ai.com
AGNES_API_KEY=sk-your-key-here
DATA_DIR=./data
```

### B) In-app Settings

Open **Settings** in the UI, paste your base URL and key, click **Save**. The key is masked in the response and stored in `config.json` (gitignored).

> ⚠️ **Don't put `/v1` in `AGNES_BASE_URL`.** The server's URL resolver treats absolute paths as "replace the base path", so `https://apihub.agnes-ai.com/v1` + `/chat/completions` would actually hit `https://apihub.agnes-ai.com/chat/completions` and get a Cloudflare 403. Adapter paths already include `/v1/...` for you.

---

## Supported models

These are the models known to work with the free tier, per the [official docs](https://agnes-ai.com/doc/overview):

| Model | Purpose | Notes |
|---|---|---|
| `agnes-2.0-flash` | 💬 Chat | Recommended. Tools + image-understanding. |
| `agnes-1.5-flash` | 💬 Chat | Lighter, lower latency. |
| `agnes-image-2.1-flash` | 🎨 Image | High information-density generation. |
| `agnes-image-2.0-flash` | 🎨 Image | Image editing + multi-image composition. |
| `agnes-video-v2.0` | 🎬 Video | Async; returns a `video_id` to poll. |

If `/v1/models` returns 401/404/405 (some gateways don't expose it), the app **automatically falls back** to this hard-coded list so the picker is never empty.

---

## Features

### 💬 Chat
- Streaming SSE with typewriter effect
- Conversation chips at the top — create / switch / delete
- Per-turn save to SQLite, persists across reload
- **Stop** button cancels mid-stream
- Model picker scoped to chat models

### 🎨 Images
- Prompt + size selector (`1024x1024`, `1024x768`, `768x1024`, …)
- **Save to library** toggle — downloads the URL to `data/media/images/`
- Each tile has lightbox preview, download, and "reuse prompt"
- Gallery grid with prompt + model + timestamp

> The Agnes image API uses a non-standard schema. **Don't add `n` or `negative_prompt` — they cause 400s.** `response_format` must go inside `extra_body`, not at the top level.

### 🎬 Videos
- Prompt + duration in seconds (auto-converted to `num_frames`/`frame_rate` per the doc formula `8n+1 ≤ 441`)
- **Async** — server creates a task, polls `GET /agnesapi?video_id=…` every 5s, streams status to the UI
- The final video URL comes back in the `remixed_from_video_id` field (yes, the field is named that way — that's what the doc says)
- Inline `<video>` player + download

### 📚 Library
- Three tabs: **Images / Videos / Conversations**
- Search by prompt
- Per-item delete
- "Open" loads a saved conversation back into Chat
- Media streamed via `/api/library/media/images/:id` and `/…/videos/:id`

### ⚙️ Settings
- Base URL + API key (key masked in GET, never logged)
- **Test connection** — hits `/v1/models` and reports the model count. If 401/403/404/405, surfaces a "fallback" message instead of failing the UI.
- Default model names for chat / image / video
- Default image size, video duration
- **Clear all library data** (with double-confirm)
- Theme: light / dark / system
- Language: English / 中文 (live re-render)

---

## Architecture

```
Browser ──HTTP/SSE──> Express (server.js)
                        │
                        ├──> agnesClient.js (fetch wrapper: auth, UA, retries)
                        │       └──> adapters/ (chat / image / video / models)
                        │
                        ├──> SQLite (better-sqlite3)  — conversations, messages, media metadata
                        └──> data/media/{images,videos}/<uuid>.<ext>
                                ▲
                                └── downloaded from the URLs Agnes returns
```

### File layout

```
server.js                  # Express bootstrap, static serve, SSE proxy
.env / .env.example        # runtime config (gitignored)
config.json                # runtime config persisted from Settings UI
db/
  sqlite.js                # better-sqlite3 wrapper, schema bootstrap
  schema.sql
routes/
  chat.js                  # POST /api/chat (non-stream), /api/chat/stream (SSE)
  images.js                # POST /api/images/generations
  videos.js                # POST /api/videos/generations (SSE w/ polling)
  library.js               # CRUD for conversations / images / videos
  models.js                # GET /api/models  (5-min cache + fallback)
  settings.js              # GET/PUT /api/settings, POST /api/settings/test
services/
  agnesClient.js           # fetch wrapper: auth, User-Agent, retries, abort, error normalize
  adapters/
    chatAdapter.js         # /v1/chat/completions  (stream + non-stream)
    imageAdapter.js        # /v1/images/generations
    videoAdapter.js        # /v1/videos  + poll /agnesapi?video_id=<id>
    modelsAdapter.js       # /v1/models
public/
  index.html               # shell + sidebar + topbar
  styles.css               # light/dark theme via CSS variables
  app.js                   # hash router + state
  i18n.js                  # en/zh dictionaries + t() / applyTranslations()
  components/              # sidebar / toast / chatView / imageView / videoView / libraryView / settingsView
scripts/
  init-db.js               # creates data/agnes.db with schema
  dev.js                   # same as `node server.js` (kept for parity with common patterns)
  build.js                 # no-op (vanilla JS, no build step)
data/                      # gitignored: agnes.db + media files
```

---

## API surface (proxy)

| Method | Path | Notes |
|---|---|---|
| `GET`  | `/api/health` | `{ok:true}` liveness probe |
| `GET`  | `/api/models` | Upstream model list, 5-min cache, with hard-coded fallback |
| `POST` | `/api/chat` | Non-streaming chat (returns `{content, conversationId}`) |
| `POST` | `/api/chat/stream` | SSE: `event: delta` per token, `event: done` at end, `: ping` every 15s |
| `POST` | `/api/images/generations` | Generate images; `saveToLibrary:true` persists to disk |
| `POST` | `/api/videos/generations` | SSE proxy of the async poll: `event: status` / `event: done` |
| `GET`  | `/api/library/conversations` | List saved conversations |
| `POST` | `/api/library/conversations` | Create one (returns `{id, title, ...}`) |
| `GET`  | `/api/library/conversations/:id/messages` | Full transcript |
| `DELETE` | `/api/library/conversations/:id` | Delete + cascade messages |
| `GET`  | `/api/library/images` | List saved images |
| `DELETE` | `/api/library/images/:id` | Delete |
| `GET`  | `/api/library/videos` | List saved videos |
| `DELETE` | `/api/library/videos/:id` | Delete |
| `GET`  | `/api/library/media/images/:id` | Stream the image file |
| `GET`  | `/api/library/media/videos/:id` | Stream the video file |
| `GET` / `PUT` | `/api/settings` | Read / write runtime config |
| `POST` | `/api/settings/test` | Hit `/v1/models` to validate key |

---

## Security

- **API keys are never logged.** `morgan` is configured with a custom `safe-req` token that replaces `Authorization` with `[redacted]`. The `apiKey` field in `config.json` is masked in `GET /api/settings` responses.
- `config.json` is gitignored. If you're paranoid, `chmod 600 config.json`.
- This app is **single-user, single-origin**. Don't expose it directly to the public internet without adding auth in front of it (a reverse proxy with basic auth, Cloudflare Access, etc.).

---

## Deployment

### Single-host (Railway / Fly.io / Render / Oracle)

1. Push to GitHub.
2. Create a new service from the repo.
3. Set env vars: `AGNES_BASE_URL`, `AGNES_API_KEY`, `DATA_DIR` (point at a persistent volume), and `PORT` (the platform usually sets this for you).
4. Mount a persistent volume at `$DATA_DIR` so SQLite and media survive restarts.
5. Open an inbound rule for `$PORT` in the platform's network settings / security list.

### Local

```bash
PORT=3335 npm start
# or
node server.js
```

---

## Development

```bash
npm run dev        # → node scripts/dev.js → node server.js
```

No bundler, no Vite — vanilla ES modules served as static files. For frontend changes, **hard-refresh the browser** (`Cmd/Ctrl+Shift+R`) to bypass cache; the server already sends `Cache-Control: no-store` for HTML/JS/CSS.

---

## Troubleshooting

| Symptom | Cause | Fix |
|---|---|---|
| Sidebar says "Connection error" | Key invalid / missing / base URL wrong | Settings → Test connection. Should show 5 models. |
| Chat bubble says "API key rejected (401)" | Same as above; the toast now links back to Settings | Re-paste key, click Test. |
| 403 from upstream on every call | Cloudflare Bot Fight Mode rejects Node's default `fetch` UA | Already handled — `agnesClient.js` sends a browser-style User-Agent. If you fork, keep it. |
| Videos never complete | Poll URL wrong or upstream is slow | The adapter polls `GET /agnesapi?video_id=…` (not `/v1/videos/:id`). 10-min hard cap. |
| `/api/models` returns 401/403/404 | Some gateways don't expose it | App falls back to the 5 doc-cited model IDs automatically. |
| Can't reach from another machine | `AGNES_BASE_URL` is the **public** IP; server is bound to `0.0.0.0` | Open the port in your cloud provider's security list / firewall. |

---

## Languages <a name="languages"></a>

- 🇬🇧 English — this file
- 🇨🇳 [简体中文](README.zh-CN.md)

The in-app language switcher is independent of these docs and can be flipped at any time (top-right of the UI).

---

## Credits

- [Agnes AI](https://agnes-ai.com) for the free API gateway
- [OpenAI](https://platform.openai.com) for the SSE convention this proxy emulates
- All the open-source dependencies in [`package.json`](package.json)

---

## License

MIT — do whatever you want with this. Please don't blame us if Agnes changes their API shape. (We try to absorb upstream changes quickly — see [git log](https://github.com/yourname/agnes-studio/commits).)
