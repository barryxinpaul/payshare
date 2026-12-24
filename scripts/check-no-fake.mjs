// Fails if the local sample-data layer reached a production build.
// Run after `NEXT_PUBLIC_FAKE_DATA=1 npm run build`, which is the worst case.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
const bad = [];
let seen = 0;
(function walk(dir) {
  for (const f of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, f.name);
    if (f.isDirectory()) { if (f.name !== 'cache') walk(p); }
    else if (/\.(js|html|rsc|json)$/.test(f.name)) {
      seen++;
      if (/PAYSHARE_FAKE_DATA_LAYER|payshare-fake-db|Nora Quill/.test(readFileSync(p, 'utf8'))) bad.push(p);
    }
  }
})('.next');
if (!seen) { console.error('No build found. Run npm run build first.'); process.exit(1); }
if (bad.length) { console.error('Sample data found in the build:\n' + bad.join('\n')); process.exit(1); }
console.log(`Checked ${seen} built files: no sample-data code.`);
