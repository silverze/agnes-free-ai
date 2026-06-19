# ✨ Agnes Studio

> **[Agnes AI](https://agnes-ai.com) 免费 API 的图形界面** — 聊天、绘图、视频，附带本地素材库。

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Node ≥ 20](https://img.shields.io/badge/node-%E2%89%A520-green.svg)](package.json)
[![i18n: en / zh](https://img.shields.io/badge/i18n-en%20%2F%20zh-blueviolet)](#languages)

🌐 **语言：** [English](README.md) · [简体中文](README.zh-CN.md)

---

## 为什么做这个

[Agnes AI](https://agnes-ai.com) 提供了一个 OpenAI 兼容的免费网关，涵盖聊天、图像和视频模型。它的官方控制台能用，但缺一个好用的界面来管理**多轮对话历史、素材库和回看自己生成的内容**。本项目就是为了补上这个缺口：

- 💬 **对话** — 多轮流式聊天，随时切换模型
- 🎨 **图片** — 文生图，相册 + 灯箱浏览
- 🎬 **视频** — 异步文生视频，实时轮询，内嵌播放器
- 📚 **素材库** — 浏览 / 搜索 / 重新下载 / 删除所有保存内容
- ⚙️ **设置** — 配置 API 地址、Key、默认模型、主题
- 🌐 **双语界面** — 中英文实时切换

UI 借鉴了 Poe（侧边栏 + 对话胶囊）、Perplexity（简洁的流式气泡）和 ChatGPT（三栏布局）的设计。

---

## 快速开始

```bash
# 1. 安装依赖
npm install

# 2. 复制并编辑配置
cp .env.example .env
# 然后在 .env 里填入你的 Agnes API Key

# 3. 初始化数据库
npm run init-db

# 4. 启动
npm start
# → Agnes Studio listening on http://localhost:3335
```

打开 <http://localhost:3335>，进入 **设置**，点击 **测试连接**（应该看到 5 个模型），选一个，开始聊天。

> 默认端口是 **3335**（不是 3000 — 那个端口通常被 code-server 之类的工具占用了）。可以用 `PORT=4000 npm start` 改。

---

## 配置

有两种方式设置 API Key，两种都可以。`.env` 在启动时生效，UI 设置会回写到 `config.json`。

### 方式 A：`.env`（推荐用于服务器 / 首次配置）

```ini
PORT=3335
AGNES_BASE_URL=https://apihub.agnes-ai.com
AGNES_API_KEY=sk-your-key-here
DATA_DIR=./data
```

### 方式 B：应用内设置

打开 UI 的 **设置** 页，填入 API 地址和 Key，点 **保存**。响应里 Key 会被打码，存储在 `config.json`（已加入 `.gitignore`）。

> ⚠️ **`AGNES_BASE_URL` 不要加 `/v1`。** 服务的 URL 解析器把绝对路径当作"替换基础路径"，所以 `https://apihub.agnes-ai.com/v1` + `/chat/completions` 实际会请求 `https://apihub.agnes-ai.com/chat/completions`，被 Cloudflare 拦下返回 403。适配器路径里已经带 `/v1/...` 了。

---

## 支持的模型

以下模型在免费档下可用，来源是[官方文档](https://agnes-ai.com/doc/overview)：

| 模型 | 用途 | 备注 |
|---|---|---|
| `agnes-2.0-flash` | 💬 对话 | **推荐**。支持工具调用 + 图片理解。 |
| `agnes-1.5-flash` | 💬 对话 | 更轻量，延迟更低。 |
| `agnes-image-2.1-flash` | 🎨 图片 | 高信息密度生成。 |
| `agnes-image-2.0-flash` | 🎨 图片 | 图像编辑 + 多图合成。 |
| `agnes-video-v2.0` | 🎬 视频 | 异步任务，返回 `video_id` 用于轮询。 |

如果 `/v1/models` 返回 401/404/405（部分网关不开放这个端点），应用**会自动回退**到这个硬编码列表，下拉框不会空着。

---

## 功能

### 💬 对话
- SSE 流式响应，typewriter 效果
- 顶部对话胶囊 — 新建 / 切换 / 删除
- 每轮自动存到 SQLite，刷新不丢
- **停止** 按钮随时中断
- 模型选择器自动筛出对话模型

### 🎨 图片
- 提示词 + 尺寸（`1024x1024`、`1024x768`、`768x1024` …）
- **保存到素材库** — 把 URL 下载到 `data/media/images/`
- 每张图都有灯箱预览、下载、复用提示词按钮
- 网格相册展示提示词、模型、时间戳

> Agnes 图片 API 用的是非标准 schema。**不要传 `n` 或 `negative_prompt` — 会 400。** `response_format` 必须放在 `extra_body` 里，不能放顶层。

### 🎬 视频
- 提示词 + 时长（秒），自动按文档公式 `8n+1 ≤ 441` 转成 `num_frames`/`frame_rate`
- **异步** — 服务端创建任务，每 5 秒轮询一次 `GET /agnesapi?video_id=…`，把状态流给前端
- 最终视频 URL 在 `remixed_from_video_id` 字段里（对，字段名就是这么奇怪 —— 文档就是这么写的）
- 内嵌 `<video>` 播放器 + 下载

### 📚 素材库
- 三个标签页：**图片 / 视频 / 对话**
- 按提示词搜索
- 单条删除
- 「打开」可把保存的对话加载回 Chat 页
- 媒体通过 `/api/library/media/images/:id` 和 `/…/videos/:id` 提供

### ⚙️ 设置
- API 地址 + Key（Key 在 GET 响应中打码，永不写日志）
- **测试连接** — 调 `/v1/models` 报告模型数量。401/403/404/405 时显示"回退"提示，不让 UI 瘫掉
- 对话 / 图片 / 视频的默认模型
- 默认图片尺寸、视频时长
- **清空全部素材库**（双重确认）
- 主题：浅色 / 深色 / 跟随系统
- 语言：English / 中文（即时重渲染）

---

## 架构

```
浏览器 ──HTTP/SSE──> Express (server.js)
                       │
                       ├──> agnesClient.js（fetch 封装：鉴权、UA、重试）
                       │       └──> adapters/（chat / image / video / models）
                       │
                       ├──> SQLite (better-sqlite3)  — 对话、消息、媒体元数据
                       └──> data/media/{images,videos}/<uuid>.<ext>
                              ▲
                              └── 从 Agnes 返回的 URL 下载
```

### 目录结构

```
server.js                  # Express 启动、静态服务、SSE 代理
.env / .env.example        # 运行时配置（已 gitignore）
config.json                # UI 设置回写的运行时配置
db/
  sqlite.js                # better-sqlite3 封装、schema 引导
  schema.sql
routes/
  chat.js                  # POST /api/chat（非流式）、/api/chat/stream（SSE）
  images.js                # POST /api/images/generations
  videos.js                # POST /api/videos/generations（SSE + 轮询）
  library.js               # 对话 / 图片 / 视频 的 CRUD
  models.js                # GET /api/models（5 分钟缓存 + 回退）
  settings.js              # GET/PUT /api/settings，POST /api/settings/test
services/
  agnesClient.js           # fetch 封装：鉴权、User-Agent、重试、取消、错误归一化
  adapters/
    chatAdapter.js         # /v1/chat/completions（流式 + 非流式）
    imageAdapter.js        # /v1/images/generations
    videoAdapter.js        # /v1/videos + 轮询 /agnesapi?video_id=<id>
    modelsAdapter.js       # /v1/models
public/
  index.html               # 壳 + 侧边栏 + 顶部栏
  styles.css               # 通过 CSS 变量实现浅色 / 深色主题
  app.js                   # 哈希路由 + 全局状态
  i18n.js                  # 中英文字典 + t() / applyTranslations()
  components/              # sidebar / toast / chatView / imageView / videoView / libraryView / settingsView
scripts/
  init-db.js               # 创建 data/agnes.db
  dev.js                   # 等价于 node server.js（保留仅为习惯）
  build.js                 # 占位（纯 JS 无需构建）
data/                      # 已 gitignore：agnes.db + 媒体文件
```

---

## 代理 API 接口

| Method | Path | 说明 |
|---|---|---|
| `GET`  | `/api/health` | `{ok:true}` 存活探针 |
| `GET`  | `/api/models` | 上游模型列表，5 分钟缓存，带硬编码回退 |
| `POST` | `/api/chat` | 非流式聊天（返回 `{content, conversationId}`） |
| `POST` | `/api/chat/stream` | SSE：`event: delta` 每个 token，`event: done` 收尾，`: ping` 每 15 秒 |
| `POST` | `/api/images/generations` | 生成图片；`saveToLibrary:true` 落盘 |
| `POST` | `/api/videos/generations` | 异步轮询的 SSE 代理：`event: status` / `event: done` |
| `GET`  | `/api/library/conversations` | 列出已保存的对话 |
| `POST` | `/api/library/conversations` | 新建一条（返回 `{id, title, ...}`） |
| `GET`  | `/api/library/conversations/:id/messages` | 完整消息记录 |
| `DELETE` | `/api/library/conversations/:id` | 删除并级联删除消息 |
| `GET`  | `/api/library/images` | 已保存图片列表 |
| `DELETE` | `/api/library/images/:id` | 删除 |
| `GET`  | `/api/library/videos` | 已保存视频列表 |
| `DELETE` | `/api/library/videos/:id` | 删除 |
| `GET`  | `/api/library/media/images/:id` | 流式返回图片文件 |
| `GET`  | `/api/library/media/videos/:id` | 流式返回视频文件 |
| `GET` / `PUT` | `/api/settings` | 读写运行时配置 |
| `POST` | `/api/settings/test` | 调 `/v1/models` 校验 Key |

---

## 安全

- **API Key 永不写日志。** `morgan` 用自定义的 `safe-req` token，把 `Authorization` 替换成 `[redacted]`。`config.json` 里的 `apiKey` 字段在 `GET /api/settings` 响应中已打码。
- `config.json` 已加入 `.gitignore`。如果更谨慎，可以 `chmod 600 config.json`。
- 本应用是**单用户、单源**的。不要直接把端口暴露到公网，前面套一层鉴权（反向代理 + Basic Auth、Cloudflare Access 之类）。

---

## 部署

### 单机（Railway / Fly.io / Render / 腾讯云 / 阿里云 / Oracle）

1. 推到 GitHub。
2. 从仓库创建新服务。
3. 设置环境变量：`AGNES_BASE_URL`、`AGNES_API_KEY`、`DATA_DIR`（指向持久化卷）、`PORT`（平台通常自动设）。
4. 在 `$DATA_DIR` 挂载持久化卷，让 SQLite 和媒体文件重启不丢。
5. 在平台的网络 / 安全组里放开 `$PORT` 的入站。

### 本地

```bash
PORT=3335 npm start
# 或
node server.js
```

---

## 开发

```bash
npm run dev        # → node scripts/dev.js → node server.js
```

没有打包器、没有 Vite —— 原生 ES Module 静态服务。前端改完**硬刷新浏览器**（`Cmd/Ctrl+Shift+R`）就能拿到新版本；服务端默认对 HTML/JS/CSS 发 `Cache-Control: no-store`。

---

## 故障排查

| 现象 | 原因 | 解决 |
|---|---|---|
| 侧边栏显示「连接错误」 | Key 无效 / 缺失 / 地址错 | 设置 → 测试连接，应该看到 5 个模型 |
| 聊天框提示「API Key 被拒（401）」 | 同上；toast 会引导回设置页 | 重贴 Key，再点测试 |
| 每个请求都 403 | Cloudflare 反爬机制拒绝 Node 默认的 `fetch` UA | 已经处理 —— `agnesClient.js` 用了浏览器风格的 User-Agent。Fork 时请保留。 |
| 视频一直完不成 | 轮询地址错，或上游慢 | 适配器轮询的是 `GET /agnesapi?video_id=…`（不是 `/v1/videos/:id`）。最长 10 分钟硬超时。 |
| `/api/models` 返回 401/403/404 | 部分网关不开放这个端点 | 自动回退到文档列出的 5 个模型 ID |
| 别的机器访问不到 | 服务端绑在 `0.0.0.0`，但云平台的安全组没放行 | 在云厂商控制台给 `$PORT` 加一条入站规则 |

---

## 语言 <a name="languages"></a>

- 🇨🇳 简体中文 — 当前文件
- 🇬🇧 [English](README.md)

UI 右上角的语言切换器是独立的，和文档无关，随时可以切。

---

## 致谢

- [Agnes AI](https://agnes-ai.com) — 提供免费 API 网关
- [OpenAI](https://platform.openai.com) — SSE 协议规范（本代理遵循）
- [`package.json`](package.json) 里所有开源依赖的作者们

---

## 许可证

MIT — 随便用。如果 Agnes 改了 API 形状别怪我们，我们会尽快跟进（看 [git log](https://github.com/yourname/agnes-studio/commits)）。
