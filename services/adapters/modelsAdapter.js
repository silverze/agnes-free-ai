// services/adapters/modelsAdapter.js
import { requestGet } from '../agnesClient.js';

export async function listModels({ signal } = {}) {
  const data = await requestGet('/v1/models', { signal });
  // OpenAI-compatible returns { data: [{ id, ... }] }
  // Normalize to a flat array of model ids
  if (Array.isArray(data?.data)) {
    return data.data.map((m) => ({
      id: m.id || m.name,
      owned_by: m.owned_by || '',
      capabilities: m.capabilities || [],
    }));
  }
  if (Array.isArray(data?.models)) {
    return data.models.map((m) => ({ id: m.id || m.name, ...m }));
  }
  if (Array.isArray(data)) return data;
  return [];
}