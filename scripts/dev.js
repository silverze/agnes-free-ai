import 'dotenv/config';
import { spawn } from 'node:child_process';

function run(cmd, args, opts = {}) {
  const child = spawn(cmd, args, {
    stdio: 'inherit',
    shell: process.platform === 'win32',
    ...opts,
  });
  child.on('exit', (code) => process.exit(code ?? 0));
}

// Simple: just run server. Vite is overkill for vanilla ES modules.
run('node', ['server.js']);