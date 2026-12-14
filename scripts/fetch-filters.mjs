import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT_DIR = path.resolve(__dirname, '../resources/filters/downloaded');

const FILTER_LISTS = [
  {
    name: 'easylist.txt',
    url: 'https://easylist.to/easylist/easylist.txt',
  },
  {
    name: 'easyprivacy.txt',
    url: 'https://easylist.to/easylist/easyprivacy.txt',
  },
  {
    name: 'ublock-filters.txt',
    url: 'https://ublockorigin.github.io/uAssets/filters/filters.txt',
  },
  {
    name: 'ublock-badware.txt',
    url: 'https://ublockorigin.github.io/uAssets/filters/badware.txt',
  },
  {
    name: 'peter-lowe.txt',
    url: 'https://pgl.yoyo.org/adservers/serverlist.php?hostformat=adblockplus&showintro=0&mimetype=plaintext',
  },
];

async function fetchList({ name, url }) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 30_000);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status} for ${url}`);
    }
    const text = await res.text();
    const outPath = path.join(OUT_DIR, name);
    await fs.writeFile(outPath, text, 'utf8');
    console.log(`Downloaded ${name} (${(text.length / 1024).toFixed(1)} KB)`);
  } finally {
    clearTimeout(timeout);
  }
}

async function main() {
  await fs.mkdir(OUT_DIR, { recursive: true });
  const results = await Promise.allSettled(FILTER_LISTS.map(fetchList));
  const failures = results.filter((r) => r.status === 'rejected');
  if (failures.length === FILTER_LISTS.length) {
    throw new Error('All filter list downloads failed');
  }
  for (const failure of failures) {
    console.warn(`Warning: ${failure.reason}`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
