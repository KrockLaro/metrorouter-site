import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const stations = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/stations.json'), 'utf8'));
const outDir = path.join(ROOT, 'public', 'station');

function esc(s){ return String(s ?? '').replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c])); }

const facilityLabels = {
  wheelchair: 'Доступность для маломобильных',
  ticketOffice: 'Кассы', ticketMachines: 'Автоматы', turnstiles: 'Турникеты',
  wc: 'Туалет', waitingRoom: 'Зал ожидания', wifi: 'Wi-Fi', parking: 'Парковка',
  bikeRacks: 'Велопарковка', luggageStorage: 'Камеры хранения',
  helpDesk: 'Стойка помощи', troikaPayment: 'Оплата «Тройкой»',
};

function facilityValue(k, v) {
  if (k === 'wheelchair') return v === 'full' ? 'Полностью доступна' : v === 'partial' ? 'Частично доступна' : 'Недоступна';
  if (k === 'lifts' || k === 'escalators') return v > 0 ? `${v} шт.` : null;
  if (typeof v === 'boolean') return v ? 'Есть' : 'Нет';
  return String(v);
}

function renderStation(id, s) {
  const facilitiesRows = Object.entries(facilityLabels).map(([k, label]) => {
    const v = s.facilities?.[k];
    if (v === undefined || v === null) return '';
    const val = facilityValue(k, v);
    if (val === null) return '';
    return `<tr><td>${esc(label)}</td><td>${esc(val)}</td></tr>`;
  }).join('');

  const lines = (s.lines || []).map(l => `<span class="chip">${esc(l)}</span>`).join('');

  return `<!DOCTYPE html>
<html lang="ru"><head>
<meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Станция ${esc(s.name)} — Маршрутизатор</title>
<meta name="description" content="${esc(s.name)}: удобства, доступность, переходы. Маршрутизатор — электрички, МЦД и МЦК.">
<link rel="icon" href="/assets/icon.png">
<style>
  :root{--bg:#0F1115;--card:#1C1E24;--text:#fff;--muted:#8E8E93;--border:#2C2E34;--accent:#0A84FF;--ok:#34C759}
  *{box-sizing:border-box}
  body{margin:0;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Arial,sans-serif;background:var(--bg);color:var(--text);padding:32px 18px 64px}
  .wrap{max-width:680px;margin:0 auto}
  a.back{display:inline-block;margin-bottom:18px;color:var(--accent);text-decoration:none}
  h1{font-size:28px;margin:0 0 8px}
  .sub{color:var(--muted);font-size:14px;margin:0 0 20px}
  .card{background:var(--card);border:1px solid var(--border);border-radius:16px;padding:18px;margin-bottom:12px}
  .chip{display:inline-block;padding:3px 8px;border-radius:6px;border:1px solid var(--border);font-size:12px;color:var(--muted);margin-right:6px}
  table{width:100%;border-collapse:collapse}
  td{padding:8px 0;border-bottom:1px solid var(--border);font-size:14px}
  td:last-child{text-align:right;color:var(--muted)}
  .btn{display:block;padding:15px;border-radius:14px;font-size:15px;font-weight:700;text-align:center;text-decoration:none;margin-top:14px}
  .btn-primary{background:linear-gradient(135deg,#1A73E8,#0A84FF);color:#fff}
  .btn-secondary{background:transparent;color:#fff;border:1px solid var(--border)}
</style></head><body><div class="wrap">
  <a class="back" href="/">← На главную</a>
  <h1>${esc(s.name)}</h1>
  <p class="sub">${lines || 'Станция'}</p>

  <div class="card">
    <h2 style="font-size:16px;margin:0 0 10px">Удобства</h2>
    <table>${facilitiesRows}</table>
  </div>

  <a class="btn btn-primary" href="/?to=${encodeURIComponent(id)}">Построить маршрут сюда</a>
  <a class="btn btn-secondary" href="/?from=${encodeURIComponent(id)}">Построить маршрут отсюда</a>
</div></body></html>`;
}

let count = 0;
for (const [id, s] of Object.entries(stations)) {
  const dir = path.join(outDir, id);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'index.html'), renderStation(id, s), 'utf8');
  count++;
}
console.log(`[stations] generated ${count} pages → public/station/<id>/index.html`);