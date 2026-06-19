// public/i18n.js
// Minimal i18n: flat key dict, getLang/setLang/t()/applyTranslations().
// Usage:
//   import { t, applyTranslations, setLang } from './i18n.js';
//   t('nav.chat')                          → "Chat" / "对话"
//   applyTranslations(root)                → replaces text/placeholder/title for any
//                                            element with data-i18n / data-i18n-placeholder / data-i18n-title

const STORAGE_KEY = 'agnes-lang';
const SUPPORTED = ['en', 'zh'];
const DEFAULT_LANG = 'en';

const dict = {
  en: {
    // App / shell
    'app.title': 'Agnes Studio',
    'app.tagline': 'Free AI Gateway — Chat, Images, Videos',

    // Nav
    'nav.chat': 'Chat',
    'nav.images': 'Images',
    'nav.videos': 'Videos',
    'nav.library': 'Library',
    'nav.settings': 'Settings',

    // Topbar
    'topbar.model': 'Model',
    'topbar.theme': 'Toggle theme',
    'topbar.menu': 'Menu',
    'topbar.lang': 'Language',
    'modelPicker.empty': 'No models — check API key',
    'modelPicker.fallback': '(using doc-known list)',
    'settings.testFail401': 'API key rejected (401). Get a fresh key from your Agnes dashboard.',
    'settings.testFallback': '✓ Connected (fallback) — using doc-known model list',

    // Status
    'status.checking': 'Checking…',
    'status.connected': 'Connected',
    'status.noKey': 'No API key — set in Settings',
    'status.error': 'Connection error',
    'status.offline': 'Offline',

    // Chat
    'chat.new': '＋ New chat',
    'chat.clear': 'Clear',
    'chat.stop': 'Stop',
    'chat.send': 'Send',
    'chat.input.placeholder': 'Send a message…  (Enter to send, Shift+Enter for newline)',
    'chat.empty.title': 'Start a new conversation',
    'chat.empty.hint': 'Type a prompt below and press Enter to send.',
    'chat.role.you': 'You',
    'chat.role.assistant': 'Assistant',
    'chat.delete.confirm': 'Delete this conversation?',
    'chat.deleted': 'Conversation deleted',
    'chat.noModel': 'No model selected. Set one in the top bar.',
    'chat.stopped': '⏹ Stopped',
    'chat.errorPrefix': 'Error: ',

    // Images
    'images.prompt': 'Prompt',
    'images.prompt.placeholder': 'A futuristic city at sunset, ultra-detailed, cinematic…',
    'images.neg': 'Negative prompt (optional)',
    'images.neg.placeholder': 'blurry, low quality, distorted',
    'images.size': 'Size',
    'images.count': 'Count',
    'images.save': 'Save to library',
    'images.save.yes': 'Yes',
    'images.save.no': 'No (preview only)',
    'images.selectedModel': 'Selected model',
    'images.generate': 'Generate',
    'images.generating': 'Generating…',
    'images.reuse': 'Reuse',
    'images.download': 'Download',
    'images.none': 'No images returned',
    'images.success': 'Generated {n} image | Generated {n} images',
    'images.generatedFallback': 'Generated image',
    'images.failed': 'Generation failed',

    // Videos
    'videos.prompt': 'Prompt',
    'videos.prompt.placeholder': 'A drone shot flying through neon clouds at dawn…',
    'videos.duration': 'Duration (sec)',
    'videos.save': 'Save to library',
    'videos.selectedModel': 'Selected model',
    'videos.generate': 'Generate',
    'videos.success': 'Video generated',
    'videos.error': 'error: {msg}',
    'videos.status.starting': 'starting…',
    'videos.status.cancelled': 'cancelled',
    'videos.noVideo': 'No video returned',

    // Library
    'library.tab.images': '🖼 Images',
    'library.tab.videos': '🎬 Videos',
    'library.tab.conversations': '💬 Conversations',
    'library.search.placeholder': 'Search by prompt…',
    'library.count.images': '{n} item | {n} items',
    'library.count.videos': '{n} item | {n} items',
    'library.count.conversations': '{n} conversation | {n} conversations',
    'library.empty.images': 'No images saved yet. Generate some on the Images page.',
    'library.empty.videos': 'No videos saved yet. Generate some on the Videos page.',
    'library.empty.conversations': 'No conversations yet. Start one on the Chat page.',
    'library.empty.title': 'No items',
    'library.empty.hint': 'Try a different search.',
    'library.open': 'Open',
    'library.delete': 'Delete',
    'library.deleted': 'Deleted',
    'library.deleteConfirm.image': 'Delete this image?',
    'library.deleteConfirm.video': 'Delete this video?',
    'library.deleteConfirm.conversation': 'Delete this conversation?',
    'library.openHint': '{n} messages · updated {when}',
    'library.failedLoad': 'Failed to load',

    // Settings
    'settings.baseUrl': 'Agnes API base URL',
    'settings.baseUrl.hint': 'Agnes gateway host, e.g. <code>https://apihub.agnes-ai.com</code> (no <code>/v1</code>)',
    'settings.apiKey': 'API key',
    'settings.apiKey.placeholder': 'sk-...',
    'settings.apiKey.hint': 'Stored locally in <code>config.json</code>. Never logged.',
    'settings.test': 'Test connection',
    'settings.testing': 'Testing…',
    'settings.testOk': '✓ Connected — {n} models available',
    'settings.testFail': '✗ {msg}',
    'settings.defaults': 'Default models',
    'settings.chatModel': 'Chat model',
    'settings.imageModel': 'Image model',
    'settings.videoModel': 'Video model',
    'settings.imageSize': 'Image size',
    'settings.imageCount': 'Image count',
    'settings.videoDuration': 'Video duration (s)',
    'settings.save': 'Save',
    'settings.saved': 'Settings saved',
    'settings.reload': 'Reload models',
    'settings.reloading': 'Reloading models…',
    'settings.reloaded': '{n} models loaded',
    'settings.data': 'Data',
    'settings.clearLibrary': 'Clear all library data',
    'settings.clearLibrary.hint': '⚠️ This deletes all conversations, images, and videos from disk and SQLite.',
    'settings.clearConfirm': 'Delete ALL conversations, images, and videos? This cannot be undone.',
    'settings.cleared': 'Library cleared',
    'settings.failedLoad': 'Failed to load settings',

    // Common
    'common.cancel': 'Cancel',
    'common.ok': 'OK',
    'common.delete': 'Delete',
    'common.confirm': 'Confirm',
    'common.close': 'Close',
    'common.required': 'Required',
    'common.retry': 'Retry',
  },

  zh: {
    // App / shell
    'app.title': 'Agnes Studio',
    'app.tagline': '免费 AI 网关 — 对话 / 图片 / 视频',

    // Nav
    'nav.chat': '对话',
    'nav.images': '图片',
    'nav.videos': '视频',
    'nav.library': '素材库',
    'nav.settings': '设置',

    // Topbar
    'topbar.model': '模型',
    'topbar.theme': '切换主题',
    'topbar.menu': '菜单',
    'topbar.lang': '语言',
    'modelPicker.empty': '无模型 — 请检查 API Key',
    'modelPicker.fallback': '（使用文档已知列表）',
    'settings.testFallback': '✓ 已连接（兜底）— 使用文档已知模型列表',
    'settings.testFail401': 'API Key 被拒（401），请到 Agnes 控制台重新签发。',

    // Status
    'status.checking': '检测中…',
    'status.connected': '已连接',
    'status.noKey': '未配置 API Key — 请到设置中填写',
    'status.error': '连接错误',
    'status.offline': '离线',

    // Chat
    'chat.new': '＋ 新对话',
    'chat.clear': '清空',
    'chat.stop': '停止',
    'chat.send': '发送',
    'chat.input.placeholder': '发送消息…  (Enter 发送，Shift+Enter 换行)',
    'chat.empty.title': '开始一段新对话',
    'chat.empty.hint': '在下方输入提示词，按 Enter 发送。',
    'chat.role.you': '你',
    'chat.role.assistant': '助手',
    'chat.delete.confirm': '确定删除该对话？',
    'chat.deleted': '对话已删除',
    'chat.noModel': '尚未选择模型，请先在顶部选择。',
    'chat.stopped': '⏹ 已停止',
    'chat.errorPrefix': '错误：',

    // Images
    'images.prompt': '提示词',
    'images.prompt.placeholder': '夕阳下的未来都市，超精细，电影感…',
    'images.neg': '反向提示词（可选）',
    'images.neg.placeholder': '模糊、低质量、变形',
    'images.size': '尺寸',
    'images.count': '数量',
    'images.save': '保存到素材库',
    'images.save.yes': '保存',
    'images.save.no': '不保存（仅预览）',
    'images.selectedModel': '当前模型',
    'images.generate': '生成',
    'images.generating': '生成中…',
    'images.reuse': '复用',
    'images.download': '下载',
    'images.none': '未返回图片',
    'images.success': '已生成 {n} 张图片',
    'images.generatedFallback': '生成的图片',
    'images.failed': '生成失败',

    // Videos
    'videos.prompt': '提示词',
    'videos.prompt.placeholder': '无人机穿越霓虹云海，黄昏…',
    'videos.duration': '时长（秒）',
    'videos.save': '保存到素材库',
    'videos.selectedModel': '当前模型',
    'videos.generate': '生成',
    'videos.success': '视频已生成',
    'videos.error': '错误：{msg}',
    'videos.status.starting': '启动中…',
    'videos.status.cancelled': '已取消',
    'videos.noVideo': '未返回视频',

    // Library
    'library.tab.images': '🖼 图片',
    'library.tab.videos': '🎬 视频',
    'library.tab.conversations': '💬 对话',
    'library.search.placeholder': '按提示词搜索…',
    'library.count.images': '{n} 项',
    'library.count.videos': '{n} 项',
    'library.count.conversations': '{n} 段对话',
    'library.empty.images': '暂无保存的图片，请到图片页生成。',
    'library.empty.videos': '暂无保存的视频，请到视频页生成。',
    'library.empty.conversations': '暂无对话，请到对话页发起。',
    'library.empty.title': '空空如也',
    'library.empty.hint': '试试别的搜索词。',
    'library.open': '打开',
    'library.delete': '删除',
    'library.deleted': '已删除',
    'library.deleteConfirm.image': '确定删除该图片？',
    'library.deleteConfirm.video': '确定删除该视频？',
    'library.deleteConfirm.conversation': '确定删除该对话？',
    'library.openHint': '{n} 条消息 · 更新于 {when}',
    'library.failedLoad': '加载失败',

    // Settings
    'settings.baseUrl': 'Agnes API 地址',
    'settings.baseUrl.hint': 'Agnes 网关主机，例如 <code>https://apihub.agnes-ai.com</code>（不要加 <code>/v1</code>）',
    'settings.apiKey': 'API Key',
    'settings.apiKey.placeholder': 'sk-...',
    'settings.apiKey.hint': '保存在本地的 <code>config.json</code>，不会写入日志。',
    'settings.test': '测试连接',
    'settings.testing': '测试中…',
    'settings.testOk': '✓ 已连接 — 共 {n} 个模型',
    'settings.testFail': '✗ {msg}',
    'settings.defaults': '默认模型',
    'settings.chatModel': '对话模型',
    'settings.imageModel': '图片模型',
    'settings.videoModel': '视频模型',
    'settings.imageSize': '图片尺寸',
    'settings.imageCount': '图片数量',
    'settings.videoDuration': '视频时长（秒）',
    'settings.save': '保存',
    'settings.saved': '设置已保存',
    'settings.reload': '重新加载模型',
    'settings.reloading': '正在加载模型…',
    'settings.reloaded': '已加载 {n} 个模型',
    'settings.data': '数据',
    'settings.clearLibrary': '清空全部素材库',
    'settings.clearLibrary.hint': '⚠️ 这将删除所有对话、图片、视频及 SQLite 中的记录。',
    'settings.clearConfirm': '确定删除全部对话、图片、视频？此操作不可恢复。',
    'settings.cleared': '素材库已清空',
    'settings.failedLoad': '加载设置失败',

    // Common
    'common.cancel': '取消',
    'common.ok': '确定',
    'common.delete': '删除',
    'common.confirm': '确认',
    'common.close': '关闭',
    'common.required': '必填',
    'common.retry': '重试',
  },
};

let currentLang = DEFAULT_LANG;

export function getLang() {
  return currentLang;
}

export function setLang(lang) {
  if (!SUPPORTED.includes(lang)) return;
  currentLang = lang;
  localStorage.setItem(STORAGE_KEY, lang);
  document.documentElement.lang = lang === 'zh' ? 'zh-CN' : 'en';
}

export function initLang() {
  const saved = localStorage.getItem(STORAGE_KEY);
  if (saved && SUPPORTED.includes(saved)) {
    currentLang = saved;
  } else {
    // Auto-detect from browser
    const browser = (navigator.language || 'en').toLowerCase();
    currentLang = browser.startsWith('zh') ? 'zh' : 'en';
  }
  document.documentElement.lang = currentLang === 'zh' ? 'zh-CN' : 'en';
}

/**
 * Translate a key. Supports simple {var} substitution and "a | b" plural-style strings.
 * @param {string} key
 * @param {object} [vars] - e.g. { n: 3 }
 * @returns {string}
 */
export function t(key, vars = {}) {
  const raw = dict[currentLang]?.[key] ?? dict[DEFAULT_LANG][key] ?? key;
  let out = String(raw);
  // Plural pattern: "a | b" → split by " | ", pick based on n
  if (out.includes(' | ') && vars.n != null) {
    const parts = out.split(' | ');
    out = vars.n === 1 ? parts[0] : parts[1];
  }
  for (const [k, v] of Object.entries(vars)) {
    if (k === 'n') continue;
    out = out.replaceAll(`{${k}}`, String(v));
  }
  if (vars.n != null && out.includes('{n}')) {
    out = out.replaceAll('{n}', String(vars.n));
  }
  return out;
}

/**
 * Walk a DOM tree and apply translations based on data-i18n attributes.
 *   data-i18n="key"            → textContent
 *   data-i18n-html="key"       → innerHTML (use only for trusted keys containing markup)
 *   data-i18n-placeholder="key"→ setAttribute('placeholder', ...)
 *   data-i18n-title="key"      → setAttribute('title', ...)
 *   data-i18n-aria="key"       → setAttribute('aria-label', ...)
 */
export function applyTranslations(root = document) {
  if (!root) return;
  root.querySelectorAll('[data-i18n]').forEach((el) => {
    el.textContent = t(el.getAttribute('data-i18n'));
  });
  root.querySelectorAll('[data-i18n-html]').forEach((el) => {
    el.innerHTML = t(el.getAttribute('data-i18n-html'));
  });
  root.querySelectorAll('[data-i18n-placeholder]').forEach((el) => {
    el.setAttribute('placeholder', t(el.getAttribute('data-i18n-placeholder')));
  });
  root.querySelectorAll('[data-i18n-title]').forEach((el) => {
    el.setAttribute('title', t(el.getAttribute('data-i18n-title')));
  });
  root.querySelectorAll('[data-i18n-aria]').forEach((el) => {
    el.setAttribute('aria-label', t(el.getAttribute('data-i18n-aria')));
  });
}

export const supportedLangs = SUPPORTED;