#!/usr/bin/env node
/** يشغّل عامل Cloudflare وخادم Vite معًا أثناء التطوير المحلي. */
import { spawn } from 'node:child_process';

const commands = [
  { name: 'worker', args: ['wrangler', 'dev', '--port', '8787'] },
  { name: 'client', args: ['vite'] },
];

const children = commands.map(({ name, args }) => {
  const child = spawn('npx', args, { stdio: 'inherit', shell: process.platform === 'win32' });
  child.on('exit', (code, signal) => {
    if (signal !== 'SIGINT' && signal !== 'SIGTERM') {
      console.error(`[${name}] terminated with code ${code ?? 'unknown'}`);
      stop(code ?? 1);
    }
  });
  return child;
});

let stopping = false;
function stop(code = 0) {
  if (stopping) return;
  stopping = true;
  for (const child of children) {
    if (!child.killed) child.kill('SIGTERM');
  }
  setTimeout(() => process.exit(code), 300).unref();
}

process.on('SIGINT', () => stop(0));
process.on('SIGTERM', () => stop(0));
