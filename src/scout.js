// Pure, unit-testable core: normalize -> filter -> score.
// No I/O in this file.

export const DEFAULT_RULES = {
  maxEntryFeeUsd: 0, // the house rule: never pay to play
  minPrizeUsd: 50,
  minHoursLeft: 6, // too late to build anything decent
  // Heuristic region-lock detection: title/description keywords that mean
  // "you probably can't enter from where you live".
  regionKeywords: [
    'malaysian winners only', 'based in malaysia', 'vietnam only',
    'uk only', 'us only', 'u.s. only', 'india only', 'nigeria only',
    'ukraine only', 'residents of', 'must be based in',
  ],
};

export function normalizeMakeFun(item) {
  return {
    id: `makefun:${item.slug || item.id}`,
    source: 'make.fun',
    title: item.title || 'Untitled',
    url: item.url ? `https://make.fun${item.url}` : 'https://make.fun',
    prizeUsd: Number(item.rewardAmount ?? item.potUsd ?? 0),
    entryFeeUsd: Number(item.entryFeeUsd ?? 0),
    deadline: item.deadline || null,
    entries: Number(item.submissionCount ?? item.entries ?? 0),
    category: item.category || 'General',
    description: (item.description || '').slice(0, 400),
  };
}

export function normalizeCurated(item) {
  return {
    id: `curated:${item.id}`,
    source: item.source || 'curated',
    title: item.title,
    url: item.url,
    prizeUsd: Number(item.prizeUsd ?? 0),
    entryFeeUsd: Number(item.entryFeeUsd ?? 0),
    deadline: item.deadline || null,
    entries: Number(item.entries ?? 0),
    category: item.category || 'General',
    description: item.description || '',
  };
}

// Returns { ok, reasons[] } — reasons explain every rejection, so the
// dashboard can show the owner exactly what was skipped and why.
export function evaluate(bounty, rules = DEFAULT_RULES, now = new Date()) {
  const reasons = [];
  if (bounty.entryFeeUsd > rules.maxEntryFeeUsd) {
    reasons.push(`entry fee $${bounty.entryFeeUsd.toFixed(2)} — house rule: never pay to play`);
  }
  if (bounty.prizeUsd < rules.minPrizeUsd) {
    reasons.push(`prize $${bounty.prizeUsd} below $${rules.minPrizeUsd} floor`);
  }
  const deadline = bounty.deadline ? new Date(bounty.deadline) : null;
  if (!deadline || Number.isNaN(deadline.getTime())) {
    reasons.push('no parseable deadline');
  } else {
    const hoursLeft = (deadline - now) / 3_600_000;
    if (hoursLeft <= 0) reasons.push('deadline already passed');
    else if (hoursLeft < rules.minHoursLeft) {
      reasons.push(`only ${hoursLeft.toFixed(1)}h left — not enough time to build`);
    }
  }
  const haystack = `${bounty.title} ${bounty.description}`.toLowerCase();
  const hit = rules.regionKeywords.find((k) => haystack.includes(k));
  if (hit) reasons.push(`looks region-locked ("${hit}")`);
  return { ok: reasons.length === 0, reasons };
}

// Score 0..100: prize size, time to build, and how crowded it already is.
export function score(bounty, now = new Date()) {
  const prizeScore = Math.min(50, Math.log10(Math.max(1, bounty.prizeUsd)) * 20); // $100→40, $1000→50
  const hoursLeft = bounty.deadline
    ? Math.max(0, (new Date(bounty.deadline) - now) / 3_600_000)
    : 0;
  const timeScore = Math.min(25, (hoursLeft / (24 * 7)) * 25); // a week+ = full marks
  const crowdScore = Math.max(0, 25 - Math.log10(bounty.entries + 1) * 6); // 0 entries→25, 10k→1
  return Math.round(prizeScore + timeScore + crowdScore);
}

export function shortlist(bounties, rules = DEFAULT_RULES, now = new Date()) {
  const kept = [];
  const skipped = [];
  for (const b of bounties) {
    const { ok, reasons } = evaluate(b, rules, now);
    if (ok) kept.push({ ...b, score: score(b, now) });
    else skipped.push({ ...b, skipReasons: reasons });
  }
  kept.sort((a, b) => b.score - a.score);
  // Surface the most instructive skips first: paid-entry traps with real prizes.
  skipped.sort((a, b) => b.prizeUsd - a.prizeUsd);
  return { kept, skipped };
}
