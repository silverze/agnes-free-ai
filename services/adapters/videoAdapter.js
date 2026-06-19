// services/adapters/videoAdapter.js
// Per official doc §Agnes-Video-V2.0:
//   - Create: POST /v1/videos        (note: no /generations suffix)
//   - Poll:   GET  /agnesapi?video_id=<VIDEO_ID>   (recommended; lives at host root, not under /v1)
//   - Response video URL lives in `remixed_from_video_id` when status=completed.
//   - Duration is controlled by num_frames + frame_rate, NOT a `duration` field.

import { requestJson, requestGet, loadConfig } from '../agnesClient.js';

const POLL_INTERVAL_MS = 5000;
const MAX_WAIT_MS = 10 * 60 * 1000; // 10 min

// Build the recommended video-poll URL — /agnesapi lives at the host root, not
// under /v1, so we use the configured baseUrl as-is.
function buildPollUrl(videoId) {
  const cfg = loadConfig();
  return `${cfg.agnes.baseUrl.replace(/\/+$/, '')}/agnesapi?video_id=${encodeURIComponent(videoId)}`;
}

/**
 * Generate a video (asynchronous task).
 * @param {object} params
 * @param {string} params.prompt
 * @param {string} [params.model]
 * @param {number} [params.duration] - convenience: seconds, converted to num_frames (24fps)
 * @param {number} [params.numFrames] - explicit frame count (overrides duration)
 * @param {number} [params.frameRate] - default 24
 * @param {number} [params.width]
 * @param {number} [params.height]
 * @param {string} [params.image] - optional starting frame URL or dataURI (image-to-video)
 * @param {string[]} [params.images] - multi-image input (keyframe mode)
 * @param {AbortSignal} [params.signal]
 * @param {(status:string) => void} [params.onStatus]
 * @returns {Promise<{url?:string, videoId?:string, taskId?:string, duration?:string, size?:string, raw:any}>}
 */
export async function generateVideo(params) {
  const cfg = loadConfig();
  const body = {
    model: params.model || cfg.defaults.videoModel,
    prompt: params.prompt,
  };

  // Width/height (default per doc: 1152x768)
  if (params.width) body.width = Number(params.width);
  if (params.height) body.height = Number(params.height);

  // Frame control: explicit numFrames/frameRate preferred; fall back to `duration` seconds at 24fps.
  const frameRate = Number(params.frameRate) || 24;
  let numFrames;
  if (params.numFrames) {
    numFrames = Number(params.numFrames);
  } else if (params.duration) {
    // Snap to nearest 8n+1 in the doc's allowed range
    const approx = Math.round(Number(params.duration) * frameRate);
    numFrames = snapToValidFrames(approx);
  }
  if (numFrames) {
    body.num_frames = numFrames;
    body.frame_rate = frameRate;
  }

  // Image-to-video: top-level `image` (string or array)
  if (params.image) {
    body.image = params.image;
  } else if (Array.isArray(params.images) && params.images.length) {
    body.image = params.images;
  }

  const data = await requestJson('/v1/videos', {
    body,
    signal: params.signal,
  });

  // Async — poll for status
  const taskId = data?.task_id || data?.id || null;
  const videoId = data?.video_id || null;

  if (!videoId && !taskId) {
    return { raw: data };
  }

  return await pollVideo({ videoId, taskId, signal: params.signal, onStatus: params.onStatus });
}

/**
 * Find the nearest valid `num_frames` value per doc: must be 8n+1 and ≤ 441.
 */
function snapToValidFrames(approx) {
  const max = 441;
  const n = Math.max(1, Math.min(max, Math.round((approx - 1) / 8)));
  const candidate = 8 * n + 1;
  if (candidate > max) return max; // 441 = 8*55+1 already satisfies
  return candidate;
}

async function pollVideo({ videoId, taskId, signal, onStatus }) {
  const start = Date.now();

  // eslint-disable-next-line no-constant-condition
  while (true) {
    if (signal?.aborted) {
      const e = new Error('aborted');
      e.code = 'aborted';
      throw e;
    }
    if (Date.now() - start > MAX_WAIT_MS) {
      const e = new Error('Video generation timed out');
      e.code = 'timeout';
      throw e;
    }
    onStatus?.('pending');
    await new Promise((r) => setTimeout(r, POLL_INTERVAL_MS));
    onStatus?.('polling');

    let data;
    try {
      // Prefer video_id per doc recommendation. Fall back to task_id (legacy) if video_id missing.
      if (videoId) {
        const url = buildPollUrl(videoId);
        data = await requestGet(url, { signal, absoluteUrl: true });
      } else {
        data = await requestGet(`/v1/videos/${encodeURIComponent(taskId)}`, { signal });
      }
    } catch (err) {
      if (err.upstreamStatus && err.upstreamStatus < 500) throw err;
      continue; // tolerate transient errors
    }

    const status = (data?.status || data?.state || '').toLowerCase();
    if (['failed', 'cancelled', 'canceled'].includes(status)) {
      const e = new Error(`Video generation ${status}`);
      e.code = status;
      throw e;
    }
    if (status === 'completed' || status === 'succeeded' || status === 'success' || status === 'done') {
      // Per doc, the final video URL lives in `remixed_from_video_id`.
      const url = data?.remixed_from_video_id || data?.url || data?.video_url;
      return {
        url,
        videoId: data?.video_id || videoId,
        taskId: data?.task_id || data?.id || taskId,
        duration: data?.seconds,
        size: data?.size,
        raw: data,
      };
    }
    // queued / in_progress → loop
  }
}
