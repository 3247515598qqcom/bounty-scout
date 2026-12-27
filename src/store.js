// Tiny JSON-file store on the Sprite disk. The disk survives sleeps and
// restarts, so scan history persists between wakes — no database needed.
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { dirname } from 'node:path';

export class JsonStore {
  constructor(path) {
    this.path = path;
    this.state = { scans: [], lastScan: null };
  }

  async load() {
    try {
      this.state = JSON.parse(await readFile(this.path, 'utf8'));
    } catch {
      // first run on a fresh Sprite
    }
    return this.state;
  }

  async record(scan) {
    this.state.lastScan = scan;
    this.state.scans = [...(this.state.scans || []), {
      at: scan.at,
      total: scan.total,
      kept: scan.kept.length,
      skipped: scan.skipped.length,
      usedFixture: scan.usedFixture,
    }].slice(-100);
    await mkdir(dirname(this.path), { recursive: true });
    await writeFile(this.path, JSON.stringify(this.state, null, 2));
  }
}
