// Data sources. make.fun has a public JSON API; Superteam Earn does not
// (checked 2026-12-27: /api/listings and /api/bounties redirect, no public
// JSON), so Superteam and friends come from a curated list the owner/agent
// maintains in data/curated.json. If the network is down, a bundled fixture
// keeps the dashboard alive for demos.
import { readFile } from 'node:fs/promises';
import { normalizeMakeFun, normalizeCurated } from './scout.js';

const MAKEFUN_API = 'https://make.fun/api/competitions?status=open';

export async function fetchMakeFun(fetchImpl = fetch) {
  const res = await fetchImpl(MAKEFUN_API, {
    headers: { accept: 'application/json', 'user-agent': 'bounty-scout/1.0 (Fly Hack-mas)' },
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) throw new Error(`make.fun API HTTP ${res.status}`);
  const body = await res.json();
  const items = Array.isArray(body) ? body : body.items || [];
  return items.map(normalizeMakeFun);
}

export async function loadCurated(path) {
  try {
    const raw = JSON.parse(await readFile(path, 'utf8'));
    return (raw.sources || []).map(normalizeCurated);
  } catch {
    return [];
  }
}

export async function loadFixture(path) {
  const raw = JSON.parse(await readFile(path, 'utf8'));
  return (raw.items || []).map(normalizeMakeFun);
}

// One scan across all sources. Never throws: failures are reported in
// `errors` and the fixture fills in so the dashboard always has a story.
export async function scan({ curatedPath, fixturePath, fetchImpl = fetch }) {
  const errors = [];
  let bounties = [];
  let usedFixture = false;
  try {
    bounties = await fetchMakeFun(fetchImpl);
  } catch (err) {
    errors.push(`make.fun fetch failed: ${err.message}`);
    try {
      bounties = await loadFixture(fixturePath);
      usedFixture = true;
    } catch (e2) {
      errors.push(`fixture load failed: ${e2.message}`);
    }
  }
  const curated = await loadCurated(curatedPath);
  return { bounties: [...bounties, ...curated], errors, usedFixture };
}
