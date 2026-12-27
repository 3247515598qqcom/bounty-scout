// GitHub via the Sprites connector.
//
// On a Sprite, `sprite-env connectors find github --json` returns
// { match: "connected", connector: { gateway_base_url, ... } } when the org
// has connected GitHub. We then call `${gateway_base_url}/repos/{owner}/{repo}/issues`
// with NO Authorization header — the gateway identifies the calling Sprite
// and injects the credential, so no token ever lives on the Sprite disk.
// (https://docs.fly.io/sprites/sprites-2/connectors)
//
// Env overrides (useful for local testing / explicit config):
//   GITHUB_CONNECTOR_GATEWAY_URL  gateway base URL, skips sprite-env lookup
//   GITHUB_REPO                   "owner/repo" to file the shortlist issue in
// If neither the env nor sprite-env yields a connected connector, we log a
// clear message and skip — the dashboard keeps working.
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

export async function findGithubGateway(env = process.env) {
  if (env.GITHUB_CONNECTOR_GATEWAY_URL) {
    return { gateway: env.GITHUB_CONNECTOR_GATEWAY_URL.replace(/\/$/, ''), via: 'env' };
  }
  try {
    const { stdout } = await execFileAsync('sprite-env', ['connectors', 'find', 'github'], {
      timeout: 10_000,
    });
    const found = JSON.parse(stdout);
    // Verified on a live Sprite 2026-12-27: a connected connector appears as
    // top-level `connector` with gateway_base_url; `match` may be absent.
    if (found.connector?.gateway_base_url) {
      return { gateway: found.connector.gateway_base_url.replace(/\/$/, ''), via: 'sprite-env' };
    }
    return { gateway: null, via: 'sprite-env', match: found.match, nextStep: found.next_step };
  } catch (err) {
    return { gateway: null, via: 'none', error: err.message };
  }
}

export function shortlistIssueBody(kept, skipped, scannedAt) {
  const lines = [
    `## Bounty Scout shortlist — ${scannedAt}`,
    '',
    'Free-entry only. House rule: never pay to play.',
    '',
  ];
  if (!kept.length) lines.push('_Nothing worth entering right now. The scout keeps watching._');
  for (const b of kept) {
    lines.push(`- **${b.score}/100** [${b.title}](${b.url}) — $${b.prizeUsd}, deadline ${b.deadline}, ${b.entries} entries (${b.source})`);
  }
  const traps = skipped.filter((b) => b.entryFeeUsd > 0).slice(0, 5);
  if (traps.length) {
    lines.push('', '### Skipped paid-entry traps', '');
    for (const b of traps) lines.push(`- ${b.title} — $${b.prizeUsd} prize but $${b.entryFeeUsd.toFixed(2)} entry fee`);
  }
  lines.push('', '_Filed by Bounty Scout, living on a Fly Sprite. No GitHub token on the Sprite — this went through the Sprites connector gateway._');
  return lines.join('\n');
}

// Create or update the rolling "Bounty Scout shortlist" issue.
// Returns a status object; never throws.
export async function publishShortlist({ kept, skipped, scannedAt }, env = process.env, fetchImpl = fetch) {
  const repo = env.GITHUB_REPO;
  if (!repo) {
    console.log('[github] GITHUB_REPO not set — skipping issue publish (dashboard only).');
    return { published: false, reason: 'GITHUB_REPO not set' };
  }
  const { gateway, via, match, nextStep, error } = await findGithubGateway(env);
  if (!gateway) {
    console.log(`[github] GitHub connector not connected (via=${via} match=${match ?? 'n/a'}${error ? ` error=${error}` : ''}). ${nextStep || 'Connect GitHub in the Fly dashboard and grant this Sprite access.'} Skipping issue publish.`);
    return { published: false, reason: 'connector not connected', match };
  }
  const title = 'Bounty Scout: daily free-bounty shortlist';
  const body = shortlistIssueBody(kept, skipped, scannedAt);
  const headers = { accept: 'application/vnd.github+json', 'content-type': 'application/json' };
  try {
    const listRes = await fetchImpl(`${gateway}/repos/${repo}/issues?state=open&per_page=50`, { headers });
    if (!listRes.ok) throw new Error(`list issues HTTP ${listRes.status}`);
    const issues = await listRes.json();
    const existing = Array.isArray(issues) && issues.find((i) => i.title === title && !i.pull_request);
    const url = existing
      ? `${gateway}/repos/${repo}/issues/${existing.number}`
      : `${gateway}/repos/${repo}/issues`;
    const res = await fetchImpl(url, {
      method: existing ? 'PATCH' : 'POST',
      headers,
      body: JSON.stringify({ title, body }),
    });
    if (!res.ok) throw new Error(`${existing ? 'update' : 'create'} issue HTTP ${res.status}`);
    const issue = await res.json();
    console.log(`[github] ${existing ? 'Updated' : 'Created'} shortlist issue ${issue.html_url || issue.url} via connector gateway (${via}).`);
    return { published: true, url: issue.html_url || issue.url, via };
  } catch (err) {
    console.log(`[github] issue publish failed: ${err.message}`);
    return { published: false, reason: err.message };
  }
}
