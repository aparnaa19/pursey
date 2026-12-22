/// <reference types="node" />
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import react from '@vitejs/plugin-react';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';

/** Writes sw.js with the list of files to keep on the phone. */
function offline(): Plugin {
  return {
    name: 'offline',
    apply: 'build',
    writeBundle({ dir }) {
      const files = (readdirSync(dir!, { recursive: true, withFileTypes: true }))
        .filter((f) => f.isFile() && f.name !== 'sw.js')
        .map((f) => join(f.parentPath, f.name))
        // Letters the app never uses.
        .filter((f) => !/cyrillic|vietnamese|devanagari/.test(f))
        .sort();
      const version = createHash('sha256');
      files.forEach((f) => version.update(readFileSync(f)));
      const names = files.map((f) => f.slice(dir!.length + 1).replaceAll('\\', '/'));
      const code = readFileSync('scripts/service-worker.js', 'utf8')
        .replace('__VERSION__', version.digest('hex').slice(0, 12))
        .replace('__FILES__', JSON.stringify(names));
      writeFileSync(join(dir!, 'sw.js'), code);
    },
  };
}

/**
 * The browser itself refuses to load code from, or send data to, anywhere not listed here.
 * Only in the finished app: the development server needs inline scripts.
 */
const RULES = [
  "default-src 'none'",
  "script-src 'self' https://accounts.google.com/gsi/client",
  "connect-src 'self' https://www.googleapis.com https://accounts.google.com/gsi/",
  "frame-src https://accounts.google.com/gsi/",
  "style-src 'self' 'unsafe-inline' https://accounts.google.com/gsi/style",
  "img-src 'self' data: blob:",
  "font-src 'self'",
  "worker-src 'self' blob:",
  "manifest-src 'self'",
  "base-uri 'none'",
  "form-action 'none'",
].join('; ');

function lockDown(): Plugin {
  return {
    name: 'lock-down',
    apply: 'build',
    transformIndexHtml: () => [
      { tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: RULES }, injectTo: 'head-prepend' },
    ],
  };
}

export default defineConfig({
  // Works at any address, such as name.github.io/app/
  base: './',
  plugins: [react(), lockDown(), offline()],
  test: { include: ['tests/**/*.test.ts'] },
});
