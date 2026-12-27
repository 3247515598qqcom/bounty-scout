import { test } from 'node:test';
import assert from 'node:assert/strict';
import { evaluate, score, shortlist, normalizeMakeFun } from '../src/scout.js';
import { shortlistIssueBody } from '../src/github.js';

const NOW = new Date('2026-12-27T00:00:00Z');
const base = {
  id: 'x', source: 'make.fun', title: 'Good bounty', url: 'https://make.fun/bounty/x',
  prizeUsd: 250, entryFeeUsd: 0, deadline: '2027-01-03T00:00:00Z', entries: 10,
  category: 'Code', description: '',
};

test('free, big, in-time bounty passes', () => {
  assert.equal(evaluate(base, undefined, NOW).ok, true);
});

test('paid entry is rejected with the house-rule reason', () => {
  const r = evaluate({ ...base, entryFeeUsd: 0.25 }, undefined, NOW);
  assert.equal(r.ok, false);
  assert.match(r.reasons[0], /never pay to play/);
});

test('small prize, past deadline, region lock all rejected', () => {
  assert.equal(evaluate({ ...base, prizeUsd: 2 }, undefined, NOW).ok, false);
  assert.equal(evaluate({ ...base, deadline: '2026-12-01T00:00:00Z' }, undefined, NOW).ok, false);
  assert.equal(evaluate({ ...base, description: 'Malaysian winners only' }, undefined, NOW).ok, false);
});

test('score rewards prize and punishes crowds', () => {
  assert.ok(score(base, NOW) > score({ ...base, entries: 10000 }, NOW));
  assert.ok(score({ ...base, prizeUsd: 2500 }, NOW) > score(base, NOW));
});

test('shortlist sorts kept by score and explains skips', () => {
  const { kept, skipped } = shortlist([base, { ...base, id: 'y', entryFeeUsd: 1 }], undefined, NOW);
  assert.equal(kept.length, 1);
  assert.equal(skipped.length, 1);
  assert.ok(skipped[0].skipReasons.length >= 1);
});

test('normalizeMakeFun maps API fields', () => {
  const b = normalizeMakeFun({ slug: 'a', title: 'T', url: '/bounty/a', rewardAmount: 100, entryFeeUsd: '0.40', deadline: '2027-01-01T00:00:00Z', submissionCount: 5 });
  assert.equal(b.url, 'https://make.fun/bounty/a');
  assert.equal(b.entryFeeUsd, 0.4);
});

test('issue body mentions connector and traps', () => {
  const body = shortlistIssueBody([{ ...base, score: 80 }], [{ ...base, entryFeeUsd: 1 }], NOW.toISOString());
  assert.match(body, /Sprites connector/);
  assert.match(body, /paid-entry traps/);
});
