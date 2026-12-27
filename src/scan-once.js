import { runScan } from './server.js';
const r = await runScan();
console.log(JSON.stringify({ at: r.at, total: r.total, kept: r.kept.map((b) => [b.score, b.title]), github: r.github }, null, 2));
