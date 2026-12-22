// Minimal static server for dist/ that applies public/_headers exactly like Cloudflare Pages
// (path rules with `*` wildcards). Used by the e2e tests so they run against the real CSP.
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../dist/', import.meta.url));
const port = Number(process.env.PORT ?? 4173);

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.webmanifest': 'application/manifest+json',
  '.xml': 'application/xml; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.png': 'image/png',
  '.map': 'application/json; charset=utf-8',
};

function parseHeaders(text) {
  const rules = [];
  let current = null;
  for (const line of text.split('\n')) {
    if (!line.trim() || line.trim().startsWith('#')) continue;
    if (!/^\s/.test(line)) {
      current = { pattern: line.trim(), headers: [] };
      rules.push(current);
    } else if (current) {
      const i = line.indexOf(':');
      current.headers.push([line.slice(0, i).trim(), line.slice(i + 1).trim()]);
    }
  }
  return rules.map((r) => ({
    ...r,
    regex: new RegExp(
      '^' + r.pattern.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*') + '$',
    ),
  }));
}

const rules = parseHeaders(await readFile(join(root, '_headers'), 'utf8'));

createServer(async (req, res) => {
  const url = new URL(req.url ?? '/', 'http://localhost');
  const path = normalize(decodeURIComponent(url.pathname));
  if (path.includes('..')) {
    res.writeHead(400).end();
    return;
  }
  // Like Cloudflare's `auto-trailing-slash` HTML handling: `/naslag/segment/PID` serves
  // `naslag/segment/PID.html`, `/en/` serves `en/index.html`; anything else gets the SPA.
  const candidates = [join(root, path), join(root, path, 'index.html'), join(root, `${path}.html`)];
  let file = join(root, 'index.html'); // SPA fallback
  for (const candidate of candidates) {
    const info = await stat(candidate).catch(() => null);
    if (info?.isFile()) {
      file = candidate;
      break;
    }
  }
  // Like the Worker (worker/index.ts): a missing program file is a 404, never the SPA fallback.
  if (url.pathname.startsWith('/assets/') && file === join(root, 'index.html')) {
    res.writeHead(404, { 'Cache-Control': 'no-store' }).end();
    return;
  }
  try {
    const body = await readFile(file);
    for (const rule of rules) {
      if (rule.regex.test(url.pathname)) for (const [k, v] of rule.headers) res.setHeader(k, v);
    }
    res.setHeader('Content-Type', TYPES[extname(file)] ?? 'application/octet-stream');
    res.writeHead(200).end(body);
  } catch {
    res.writeHead(404).end('Not found');
  }
}).listen(port, () => console.log(`Serving dist/ on http://localhost:${port}`));
