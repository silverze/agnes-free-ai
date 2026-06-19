// Build step is a no-op for vanilla JS, but kept for parity with deploy scripts.
// We just copy public/ as-is.
import fs from 'node:fs';
import path from 'node:path';

const src = path.resolve('public');
const dest = path.resolve('dist');

fs.mkdirSync(dest, { recursive: true });
for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
  const from = path.join(src, entry.name);
  const to = path.join(dest, entry.name);
  if (entry.isDirectory()) {
    fs.cpSync(from, to, { recursive: true });
  } else {
    fs.copyFileSync(from, to);
  }
}
console.log('✓ Built public/ -> dist/');