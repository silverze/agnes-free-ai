import 'dotenv/config';
import path from 'node:path';
import { getDb, closeDb } from '../db/sqlite.js';

const dataDir = process.env.DATA_DIR || path.resolve('./data');

console.log(`Initializing DB at ${dataDir} ...`);
getDb(dataDir);
console.log('✓ Schema applied successfully.');
closeDb();