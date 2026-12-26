import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const BASE = 'https://metrorouter.ru';

const urls = ['/', '/install/', '/directions/'];

for (const dir of ['station', 'directions']) {
  const root = path.join(ROOT, 'public', dir);
  if (!fs.existsSync(root)) continue;
  for (const e of fs.readdirSync(root, { withFileTypes: true })) {
    if (e.isDirectory()) urls.push(`/${dir}/${e.name}/`);
  }
}

const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map(u => `  <url><loc>${BASE}${u}</loc></url>`).join('\n')}
</urlset>
`;

fs.writeFileSync(path.join(ROOT, 'public', 'sitemap.xml'), xml, 'utf8');
console.log(`[sitemap] ${urls.length} urls → public/sitemap.xml`);