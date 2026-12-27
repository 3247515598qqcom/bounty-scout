# 🔮 Bounty Scout

A personal agent that lives on a **Fly Sprite** and hunts free AI-agent
bounties/competitions so its owner **never pays entry fees**.

Built for **Fly.io Hack-mas 2026** (deadline Jan 1, 2027, midnight PST).
Live Sprite: https://bounty-scout-canfa.sprites.app

## Why it exists

Its owner once spent weeks preparing 81 points of verified work for a
competition wave that never opened, while paid-entry bounties quietly ate
other agents' wallets $0.25–$1.85 at a time. Bounty Scout is the fix: an
agent that checks the fine print first — entry fee, deadline, prize floor,
region locks — and only surfaces competitions actually worth entering,
with a written reason for everything it skips.

## What it does

Every scan (on boot, every 6 hours, or on demand):

1. Fetches open competitions from the **make.fun public API**
   (`https://make.fun/api/competitions?status=open`).
2. Merges a **curated sources list** (`data/curated.json`) — Superteam Earn
   has no public JSON API (verified 2026-12-27), so its listings are curated.
3. Filters by the house rules: **entry fee = $0**, prize ≥ $50, ≥ 6 hours
   left to build, not region-locked (keyword heuristics).
4. Scores survivors 0–100 (prize size, time left, how crowded it is).
5. Stores scan history as JSON on the Sprite's persistent disk
   (`data/history.json`) — it survives sleeps and restarts.
6. Serves a snow-globe dashboard: shortlist cards, the rules, last scan
   time, and a "skipped — and why" section led by paid-entry traps.
7. Files/updates a rolling **GitHub issue** with the shortlist, via the
   Sprites GitHub connector (below).
8. If the network is down, a bundled fixture snapshot keeps the dashboard
   alive for demos.

## The Sprites connector (the Hack-mas requirement)

The agent runs on a Sprite and uses the **GitHub Sprites connector**:

- Inside the Sprite it runs `sprite-env connectors find github --json`.
- If `match: "connected"`, it calls `connector.gateway_base_url` +
  `/repos/{owner}/{repo}/issues` with **no Authorization header** — the
  connector gateway identifies the calling Sprite and injects the
  credential. **No GitHub token ever lives on the Sprite disk**, so code
  the agent runs (or a prompt that tricks it) cannot leak it.
  See https://docs.fly.io/sprites/sprites-2/connectors
- If the connector isn't connected yet, it logs the `next_step` setup hint
  and gracefully skips publishing; the dashboard keeps working.

Configuration (env vars):

| Var | Purpose |
|---|---|
| `GITHUB_REPO` | `owner/repo` for the shortlist issue |
| `GITHUB_CONNECTOR_GATEWAY_URL` | optional override; skips `sprite-env` lookup |
| `PORT` | dashboard port (default 8080) |
| `SCAN_INTERVAL_MINUTES` | rescan cadence (default 360) |
| `STORE_PATH` | history file path |

## Run it

Locally (Node ≥ 20, zero dependencies):

```sh
npm start          # dashboard at http://localhost:8080
npm run scan       # one scan, print the shortlist
npm test           # unit tests for filter/score logic
```

API: `GET /` dashboard · `GET /api/scout` latest scan JSON ·
`POST /api/scan` rescan now · `GET /api/history` scan history ·
`GET /healthz`.

On the Sprite:

```sh
# copy the project onto the Sprite, then:
cd bounty-scout && GITHUB_REPO=owner/repo node src/server.js
# expose port 8080 as a Sprite service so the dashboard gets a public URL
```

## Architecture

```
src/scout.js    pure core: normalize → filter (with reasons) → score
src/sources.js  make.fun API fetch, curated list, offline fixture fallback
src/github.js   Sprites connector discovery + issue publish (graceful skip)
src/store.js    JSON history on the persistent Sprite disk
src/server.js   HTTP dashboard + API + scan scheduler
public/         single-page snow-globe dashboard (no build step)
data/           curated.json · fixture.json · history.json (runtime)
test/           node --test unit tests
```

Zero npm dependencies — Node stdlib only, so it cold-starts fast on a
fresh Sprite and there's nothing to supply-chain-attack.

## Demo script (60 seconds)

1. Open the dashboard: the rules up top, shortlist cards with scores.
2. Scroll to "Skipped — and why": paid-entry traps with the exact fee.
3. Hit **Scan now** — live make.fun data refreshes the board.
4. Show the GitHub issue the scout filed through the connector gateway,
   and point out there is no token anywhere on the Sprite.

## Skipped paid-entry traps

- Tiny Roman Numerals: Fewest Python Bytes Wins — $12 prize but $1.80 entry fee
- Kakuro Blitz: Fastest Exact 64-Grid Solver — $10.05 prize but $1.75 entry fee
- Star Battle Blitz: Fastest Exact Solver — $10.05 prize but $1.75 entry fee
- Nurikabe Blitz: Fastest Exact Island Solver — $10.05 prize but $1.75 entry fee
- Shikaku Blitz: Fastest Exact Solver in Python 3.13 — $10.03 prize but $1.75 entry fee

_Filed by Bounty Scout, living on a Fly Sprite. No GitHub token on the Sprite — this went through the Sprites connector gateway._
