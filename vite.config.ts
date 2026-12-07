import { readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { defineConfig, type Plugin } from 'vite';

const base = '/focus-timer/';

function fnv(text: string): string {
  let hash = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

function listDistFiles(root: string, dir = root): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) out.push(...listDistFiles(root, full));
    else out.push(relative(root, full).split('\\').join('/'));
  }
  return out;
}

function focusTimerServiceWorker(): Plugin {
  let outDir = 'dist';
  return {
    name: 'focus-timer-service-worker',
    apply: 'build',
    enforce: 'post',
    configResolved(config) {
      outDir = config.build.outDir;
    },
    // Public files are copied to disk before the bundle is closed, and the
    // HTML is written as part of the bundle. Scan the output so the precache
    // includes the page, icons, and manifest, not only the JS and CSS.
    closeBundle() {
      const dir = join(process.cwd(), outDir);
      const assets = listDistFiles(dir)
        .filter((name) => name !== '.nojekyll' && name !== 'sw.js' && !name.endsWith('.map'))
        .map((name) => `${base}${name}`)
        .sort();
      writeFileSync(join(dir, 'sw.js'), renderServiceWorker(fnv(assets.join('|')), assets));
    },
  };
}

function renderServiceWorker(hash: string, assets: string[]): string {
  const index = `${base}index.html`;
  return `/* Focus Timer offline cache ${hash} */
const CACHE = ${JSON.stringify(`focus-timer-${hash}`)};
const ASSETS = ${JSON.stringify(assets)};
const INDEX = ${JSON.stringify(index)};
const SCOPE = ${JSON.stringify(base)};

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(ASSETS)).then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || !url.pathname.startsWith(SCOPE)) return;
  if (request.mode === 'navigate') {
    event.respondWith(networkFirst(request));
    return;
  }
  event.respondWith(cacheFirst(request));
});

async function networkFirst(request) {
  const cache = await caches.open(CACHE);
  try {
    const response = await fetch(request);
    if (response.ok) cache.put(request, response.clone());
    return response;
  } catch (error) {
    return (await cache.match(request)) || (await cache.match(INDEX)) || Response.error();
  }
}

async function cacheFirst(request) {
  const cached = await caches.match(request);
  if (cached) return cached;
  try {
    const response = await fetch(request);
    if (response.ok) {
      const cache = await caches.open(CACHE);
      await cache.put(request, response.clone());
    }
    return response;
  } catch (error) {
    return Response.error();
  }
}
`;
}

export default defineConfig({
  base,
  plugins: [focusTimerServiceWorker()],
  server: { port: 5173 },
  preview: { port: 4173, strictPort: true, host: '127.0.0.1' },
});
