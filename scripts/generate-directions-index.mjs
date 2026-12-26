import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const dirRoot = path.join(ROOT, 'public', 'directions');

if (!fs.existsSync(dirRoot)) {
  console.error('No public/directions yet');
  process.exit(1);
}

const metas = fs.readdirSync(dirRoot, { withFileTypes: true })
  .filter((e) => e.isDirectory())
  .map((e) => {
    const metaPath = path.join(dirRoot, e.name, 'meta.json');
    if (!fs.existsSync(metaPath)) return null;
    try { return JSON.parse(fs.readFileSync(metaPath, 'utf8')); } catch { return null; }
  })
  .filter(Boolean)
  .sort((a, b) => a.name.localeCompare(b.name, 'ru'));

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function pluralRu(n, one, few, many) {
  const m10 = n % 10, m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return one;
  if (m10 >= 2 && m10 <= 4 && (m100 < 10 || m100 >= 20)) return few;
  return many;
}

const cards = metas.map((m) => {
  const parts = [];
  if (m.stationCount) parts.push(`${m.stationCount} ${pluralRu(m.stationCount, 'станция', 'станции', 'станций')}`);
  if (m.branchCount && m.branchCount > 0) parts.push(`${m.branchCount} ${pluralRu(m.branchCount, 'ветка', 'ветки', 'веток')}`);
  if (m.proseSource === 'external') parts.push('авторский текст');
  return `
  <a class="card" href="/directions/${esc(m.id)}/">
    <div class="card-title">${esc(m.name)}</div>
    <div class="card-sub">${esc(m.shortDescription || '')}</div>
    <div class="card-meta">${parts.join(' · ')}</div>
  </a>`;
}).join('');

const html = `<!DOCTYPE html>
<html lang="ru"><head>
<meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Направления — Маршрутизатор</title>
<meta name="description" content="Направления электричек Москвы и Подмосковья: ЦППК, МЦД, МЦК.">
<link rel="icon" href="/assets/icon.png">
<style>
  :root{--bg:#0F1115;--card:#1C1E24;--text:#fff;--muted:#8E8E93;--border:#2C2E34;--accent:#0A84FF}
  *{box-sizing:border-box}
  body{margin:0;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Arial,sans-serif;background:var(--bg);color:var(--text);padding:32px 18px 64px}
  .wrap{max-width:760px;margin:0 auto}
  a.back{display:inline-block;margin-bottom:18px;color:var(--accent);text-decoration:none}
  h1{font-size:30px;margin:0 0 8px}
  p.sub{color:var(--muted);font-size:14px;margin:0 0 20px}
  .grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:12px}
  .card{display:block;background:var(--card);border:1px solid var(--border);border-radius:14px;padding:16px;text-decoration:none;color:inherit}
  .card:hover{border-color:var(--accent)}
  .card-title{font-size:16px;font-weight:700;margin-bottom:6px}
  .card-sub{font-size:13px;color:var(--muted);line-height:1.5}
  .card-meta{font-size:12px;color:var(--muted);margin-top:8px}
  input.search{width:100%;margin:0 0 16px;padding:12px 14px;border-radius:12px;border:1px solid var(--border);background:var(--card);color:var(--text);font-size:15px}
</style></head><body><div class="wrap">
  <a class="back" href="/">← На главную</a>
  <h1>Направления</h1>
  <p class="sub">Все направления электричек Москвы и Подмосковья.</p>
  <input class="search" id="q" placeholder="Поиск по направлению..." />
  <div class="grid" id="grid">${cards || '<p class="sub">Пока нет сгенерированных направлений.</p>'}</div>
</div>
<script>
  var q = document.getElementById('q');
  var cards = Array.from(document.querySelectorAll('.card'));
  q.addEventListener('input', function(){
    var v = q.value.trim().toLowerCase();
    cards.forEach(function(c){
      c.style.display = !v || c.textContent.toLowerCase().includes(v) ? '' : 'none';
    });
  });
</script>
</body></html>`;

fs.writeFileSync(path.join(dirRoot, 'index.html'), html, 'utf8');
console.log(`[directions] index generated with ${metas.length} direction(s)`);