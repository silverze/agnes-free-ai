// services/adapters/imageAdapter.js
// Per official doc §Agnes-Image-2.0-Flash / §Agnes Image 2.1 Flash:
//   - Required: model, prompt, size  (size at top level, e.g. "1024x768")
//   - Image-to-image: top-level `image: string[]` (URLs or data URIs)
//   - response_format goes inside `extra_body.response_format` (NOT top level → 400 otherwise)
//   - return_base64 (top level) for text-to-image base64 output
//   - NO `n` field, NO `negative_prompt` field on images

import fs from 'node:fs';
import path from 'node:path';
import { v4 as uuidv4 } from 'uuid';
import { requestJson, loadConfig } from '../agnesClient.js';

/**
 * Generate images.
 * @param {object} params
 * @param {string} params.prompt
 * @param {string} [params.model]
 * @param {string} [params.size] - e.g. "1024x1024"
 * @param {string|string[]} [params.image] - URL or dataURI, or array of either, for image-to-image
 * @param {boolean} [params.returnBase64] - if true, request b64 output
 * @param {AbortSignal} [params.signal]
 * @returns {Promise<Array<{url?:string, b64?:string, revisedPrompt?:string, raw:any}>>}
 */
export async function generateImages(params) {
  const cfg = loadConfig();
  const size = params.size || cfg.defaults.imageSize;

  const body = {
    model: params.model || cfg.defaults.imageModel,
    prompt: params.prompt,
    size,
  };

  // Image-to-image: top-level `image` (string or array per doc)
  if (params.image) {
    body.image = Array.isArray(params.image) ? params.image : [params.image];
  }

  if (params.returnBase64) {
    // text-to-image base64 path uses top-level return_base64 (per doc §八.2)
    body.return_base64 = true;
  } else {
    // URL output — must be in extra_body (per doc §七.4, top-level response_format causes 400)
    body.extra_body = { ...(body.extra_body || {}), response_format: 'url' };
  }

  const data = await requestJson('/v1/images/generations', {
    body,
    signal: params.signal,
  });

  const arr = Array.isArray(data?.data) ? data.data : [];
  return arr.map((item) => ({
    url: item.url,
    b64: item.b64_json,
    revisedPrompt: item.revised_prompt,
    raw: item,
  }));
}

/**
 * Download an image URL to local disk.
 * @param {string} url
 * @param {string} destDir
 * @returns {Promise<{filePath:string, size:number, contentType:string}>}
 */
export async function downloadToFile(url, destDir) {
  fs.mkdirSync(destDir, { recursive: true });
  const res = await fetch(url);
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`Failed to download image: ${res.status} ${text.slice(0, 200)}`);
  }
  const contentType = res.headers.get('content-type') || 'image/png';
  const ext = extFromContentType(contentType, url);
  const filename = `${uuidv4()}.${ext}`;
  const filePath = path.join(destDir, filename);
  const buffer = Buffer.from(await res.arrayBuffer());
  fs.writeFileSync(filePath, buffer);
  return { filePath, size: buffer.length, contentType };
}

function extFromContentType(ct, url) {
  if (ct.includes('jpeg') || ct.includes('jpg')) return 'jpg';
  if (ct.includes('png')) return 'png';
  if (ct.includes('webp')) return 'webp';
  if (ct.includes('gif')) return 'gif';
  // fallback from URL
  const m = url.match(/\.([a-zA-Z0-9]+)(?:\?|$)/);
  if (m) return m[1].toLowerCase();
  return 'png';
}
