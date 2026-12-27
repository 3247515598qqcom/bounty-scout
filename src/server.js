// Bounty Scout — a personal agent that lives on a Fly Sprite and hunts
// free AI-agent bounties so its owner never pays entry fees.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { scan } from './sources.js';
import { shortlist, DEFAULT_RULES } from './scout.js';
import { JsonStore } from './store.js';
import { publishShortlist } from './github.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.env.PORT || 8080);
const SCAN_INTERVAL_MS = Number(process.env.SCAN_INTERVAL_MINUTES || 360) * 60_000;
const store = new JsonStore(process.env.STORE_PATH || join(ROOT, 'data', 'history.json'));

export async function runScan() {
  const { bounties, errors, usedFixture } = await scan({
    curatedPath: join(ROOT, 'data', 'curated.json'),
    fixturePath: join(ROOT, 'data', 'fixture.json'),
  });
  const { kept, skipped } = shortlist(bounties, DEFAULT_RULES, new Date());
  const result = {
    at: new Date().toISOString(),
    total: bounties.length,
    kept,
    skipped: skipped.slice(0, 30),
    errors,
    usedFixture,
    rules: DEFAULT_RULES,
  };
  await store.record(result);
  console.log(`[scout] scanned ${result.total} bounties: ${kept.length} kept, ${skipped.length} skipped${usedFixture ? ' (fixture fallback)' : ''}${errors.length ? ` errors: ${errors.join('; ')}` : ''}`);
  result.github = await publishShortlist({ kept, skipped, scannedAt: result.at });
  return result;
}

function json(res, code, body) {
  res.writeHead(code, { 'content-type': 'application/json' });
  res.end(JSON.stringify(body, null, 2));
}

export function createApp() {
  return createServer(async (req, res) => {
    const url = new URL(req.url, 'http://localhost');
    try {
      if (url.pathname === '/api/scout') {
        if (!store.state.lastScan) await runScan();
        return json(res, 200, store.state.lastScan);
      }
      if (url.pathname === '/api/scan' && req.method === 'POST') {
        return json(res, 200, await runScan());
      }
      if (url.pathname === '/api/history') {
        return json(res, 200, { scans: store.state.scans || [] });
      }
      if (url.pathname === '/healthz') return json(res, 200, { ok: true });
      if (url.pathname === '/' || url.pathname === '/index.html') {
        const html = await readFile(join(ROOT, 'public', 'index.html'), 'utf8');
        res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
        return res.end(html);
      }
      return json(res, 404, { error: 'not found' });
    } catch (err) {
      console.error(err);
      return json(res, 500, { error: err.message });
    }
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  await store.load();
  await runScan();
  setInterval(() => runScan().catch((e) => console.error('[scout]', e)), SCAN_INTERVAL_MS).unref();
  createApp().listen(PORT, () => console.log(`[scout] Bounty Scout dashboard on http://localhost:${PORT}`));
}
