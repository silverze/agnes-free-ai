// db/helpers.js
// Re-exports + convenience helpers that depend on runtime config.
import { getDb } from './sqlite.js';
import { loadConfig } from '../services/agnesClient.js';

export { getDb };

export function getDataDir() {
  return loadConfig().server.dataDir;
}