import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const args = Object.fromEntries(process.argv.slice(2).map(a => {
  const [k, ...rest] = a.replace(/^--/, '').split('=');
  return [k, rest.join('=') || true];
}));

// ─── ГРУППЫ ЛИНИЙ (main → [main, branch1, branch2, ...]) ────────
// Первая линия — главный ход, остальные — ветки.
// Правь под свою схему, если ветка относится к другому направлению.
const DIRECTION_GROUPS = {
  yar: ['yar', 'yar_monino', 'yar_fryazino', 'yar_krasnoarmeysk'],
  pav: ['pav', 'pav_aero_sub'],
  bel: ['bel', 'bel_usovo', 'bel_zven'],
  sav: ['sav', 'sav_dubna', 'sav_aero'],
  riga: ['riga'],
  len: ['len', 'len_konakovo'],
  kaz: ['kaz', 'kaz_ozery', 'kaz_ryazan2'],
  kaz_khod: ['kaz_khod', 'kaz_ryazanovka'],
  kiev: ['kiev', 'kiev_novoperedelkino', 'kiev_aero'],
  gorky: ['gorky', 'gorky_balashikha', 'gorky_zakharovo', 'gorky_elektrogorsk'],
  kursk: ['kursk'],
  mcd1: ['mcd1'],
  mcd2: ['mcd2'],
  mcd3: ['mcd3'],
  mcd4: ['mcd4'],
  mcc: ['mcc'],
};

// Явный --ids=a,b,c (переопределяет группы)
const explicitIds = args.ids
  ? String(args.ids).split(',').map(s => s.trim()).filter(Boolean)
  : null;

const mainInput = args.id;
if (!mainInput && !explicitIds) {
  console.error('Usage: node scripts/generate-direction-from-app.mjs --id=<main> [--prose=...] [--print-facts] [--out-file=...]');
  console.error('   or: node scripts/generate-direction-from-app.mjs --ids=<main>,<branch1>,<branch2> ...');
  process.exit(1);
}

const lineIds = explicitIds
  ? explicitIds
  : (DIRECTION_GROUPS[mainInput] ?? [mainInput]);
const mainId = lineIds[0];

// ─── Названия направлений и веток ───────────────────────────────
const DIRECTION_NAMES = {
  yar: 'Ярославское направление',
  yar_monino: 'Монинский ход',
  yar_fryazino: 'Фрязинский ход',
  yar_krasnoarmeysk: 'Красноармейская ветка',

  pav: 'Павелецкое направление',
  pav_aero_sub: 'Ветка к Домодедово',
  pav_aero: 'Аэроэкспресс в Домодедово',

  bel: 'Белорусское направление',
  bel_usovo: 'Усовская ветка',
  bel_zven: 'Звенигородская ветка',

  sav: 'Савёловское направление',
  sav_dubna: 'Ветка Вербилки — Дубна',
  sav_aero: 'Аэроэкспресс в Шереметьево',

  kursk: 'Курское направление',
  riga: 'Рижское направление',
  riga_m: 'Рижское направление — Москва Рижская',
  len: 'Ленинградское направление',
  len_konakovo: 'Ветка в Конаково',

  kaz: 'Рязанское направление',
  kaz_rzan: 'Рязанское направление',
  kaz_ozery: 'Ветка в Озёры',
  kaz_ryazan2: 'Ветка в Рязань-2',
  kaz_khod: 'Казанское направление',
  kaz_kaz: 'Казанское направление',
  kaz_ryazanovka: 'Ветка в Рязановку',

  kiev: 'Киевское направление',
  kiev_novoperedelkino: 'Ветка в Новопеределкино',
  kiev_aero: 'Аэроэкспресс во Внуково',

  gorky: 'Горьковское направление',
  gorky_balashikha: 'Ветка в Балашиху',
  gorky_zakharovo: 'Ветка в Захарово',
  gorky_elektrogorsk: 'Ветка в Электрогорск',

  mcd1: 'МЦД-1', mcd2: 'МЦД-2', mcd3: 'МЦД-3', mcd4: 'МЦД-4', mcc: 'МЦК',
};

// Показывать правильное имя вокзала вместо «Комсомольская площадь»
const FIRST_STATION_NAME_OVERRIDES = {
  kaz: 'Казанский вокзал',
  kaz_rzan: 'Казанский вокзал',
  kaz_khod: 'Казанский вокзал',
  kaz_kaz: 'Казанский вокзал',
  yar: 'Ярославский вокзал',
  len: 'Ленинградский вокзал',
};

const name = args.name || DIRECTION_NAMES[mainId] || mainId;

function displayStationName(station) {
  if (station.id === 'ploshchad_trekh_vokzalov' && FIRST_STATION_NAME_OVERRIDES[mainId]) {
    return FIRST_STATION_NAME_OVERRIDES[mainId];
  }
  return station.name;
}

// ─── Загрузка app-data ──────────────────────────────────────────
const dataPath = path.resolve(ROOT, args.data || 'data/app-data.json');
if (!fs.existsSync(dataPath)) {
  console.error('No app-data at', dataPath);
  console.error('Сначала: cd ../metro-router/mobile && npx tsx scripts/dump-app-data.mts "<этот путь>"');
  process.exit(1);
}
const appData = JSON.parse(fs.readFileSync(dataPath, 'utf8'));

const lines = lineIds.map(lid => {
  const l = (appData.lines || []).find(x => x.id === lid);
  if (!l) {
    console.error(`Line "${lid}" not found. Available:`);
    console.error((appData.lines || []).map(x => x.id).join(', '));
    process.exit(1);
  }
  return l;
});

// ─── Секции: главный ход + ветки, дедупликация станций ──────────
const seenIds = new Set();
const sections = lines.map((line, idx) => {
  const raw = (line.stations || [])
    .map(sid => appData.stations[sid])
    .filter(Boolean)
    .filter(s => !s.isJunction);

  const fresh = raw.filter(s => !seenIds.has(s.id));
  raw.forEach(s => seenIds.add(s.id));

  const isMain = idx === 0;
  return {
    line,
    isMain,
    title: isMain
      ? 'Станции направления'
      : (DIRECTION_NAMES[line.id] || `Ветка (${line.id})`),
    stations: fresh,
  };
});

const allStations = sections.flatMap(s => s.stations);
if (allStations.length === 0) {
  console.error(`No stations found for line(s): ${lineIds.join(', ')}`);
  process.exit(1);
}

const mainSection = sections[0];
const firstSt = mainSection.stations[0];
const lastSt = mainSection.stations[mainSection.stations.length - 1];
const firstName = displayStationName(firstSt);
const lastName = displayStationName(lastSt);
const branchCount = sections.length - 1;

// ─── Тарифы (только для главного хода) ──────────────────────────
const faresMap = mainSection.line.faresFromFirst || {};
const fareSamples = [];
for (const st of mainSection.stations.slice(1)) {
  if (typeof faresMap[st.id] === 'number') {
    fareSamples.push({ station: st, rubles: faresMap[st.id] });
  }
}
function sampleEvenly(arr, n) {
  if (arr.length <= n) return arr;
  const out = [];
  const step = (arr.length - 1) / (n - 1);
  for (let i = 0; i < n; i++) out.push(arr[Math.round(i * step)]);
  return out;
}
const sampledFares = sampleEvenly(fareSamples, 10);

// ─── Статистика ─────────────────────────────────────────────────
const stats = {
  total: allStations.length,
  hubs: allStations.filter(s => s.isHubNode).length,
  express: allStations.filter(s => s.expressStop).length,
  accessibleFull: allStations.filter(s => s.facilities?.wheelchair === 'full').length,
  accessiblePartial: allStations.filter(s => s.facilities?.wheelchair === 'partial').length,
  withParking: allStations.filter(s => s.facilities?.parking).length,
  withWifi: allStations.filter(s => s.facilities?.wifi).length,
  withWc: allStations.filter(s => s.facilities?.wc).length,
  withTroika: allStations.filter(s => s.facilities?.troikaPayment).length,
};

// ─── Факты для внешнего AI ──────────────────────────────────────
const facts = {
  id: mainId,
  name,
  lineIds,
  branchCount,
  firstStation: firstName,
  lastStation: lastName,
  stationCount: allStations.length,
  stats,
  branches: sections.slice(1).map(s => ({
    id: s.line.id,
    name: s.title,
    stationCount: s.stations.length,
    sampleStations: s.stations.slice(0, 6).map(x => displayStationName(x)),
  })),
  stationsSample: allStations.slice(0, 40).map(s => ({
    name: displayStationName(s),
    zone: s.zone,
    express: !!s.expressStop,
    hub: !!s.isHubNode,
    wheelchair: s.facilities?.wheelchair,
    troika: !!s.facilities?.troikaPayment,
  })),
  fareSamples: sampledFares.slice(0, 8).map(f => ({
    from: firstName,
    to: displayStationName(f.station),
    rubles: f.rubles,
  })),
};

if (args['print-facts']) {
  const json = JSON.stringify(facts, null, 2);
  if (args['out-file']) {
    const outPath = path.resolve(ROOT, args['out-file']);
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    fs.writeFileSync(outPath, json, 'utf8');
    console.log('Facts written to', outPath);
  } else {
    console.log(json);
  }
  process.exit(0);
}

// ─── Проза: --prose или авто-подхват data/prose/<mainId>.json ───
let prose = null;
let prosePath = null;
if (args.prose) {
  prosePath = path.resolve(ROOT, args.prose);
  if (!fs.existsSync(prosePath)) {
    console.error('--prose file not found:', prosePath);
    process.exit(1);
  }
} else {
  const auto = path.resolve(ROOT, 'data', 'prose', `${mainId}.json`);
  if (fs.existsSync(auto)) prosePath = auto;
}
if (prosePath) {
  try {
    prose = JSON.parse(fs.readFileSync(prosePath, 'utf8'));
    console.log(`[prose] loaded: ${prosePath}`);
  } catch (e) {
    console.error('prose JSON parse error:', String(e));
    process.exit(1);
  }
}

const branchNote = sections.slice(1)
  .map(s => `Ветка «${s.title}» — ${s.stations.length} станций.`)
  .join(' ');

const autoShort =
  `${name}: ${stats.total} станций` +
  (firstSt && lastSt ? `, от ${firstName} до ${lastName}` : '') + '.';

const autoDescription = [
  `${name} — часть сети пригородных электричек Москвы и Московской области.`,
  `Станций: ${stats.total}. Экспрессных остановок: ${stats.express}. Узловых станций: ${stats.hubs}.`,
  branchNote || null,
  stats.accessibleFull + stats.accessiblePartial > 0
    ? `Доступность для маломобильных пассажиров: полностью — ${stats.accessibleFull}, частично — ${stats.accessiblePartial}.`
    : null,
  stats.withParking + stats.withWifi + stats.withWc > 0
    ? `С парковкой: ${stats.withParking}. С Wi-Fi: ${stats.withWifi}. С туалетом: ${stats.withWc}.`
    : null,
  `Оплата «Тройкой»: на ${stats.withTroika} из ${stats.total} станций.`,
].filter(Boolean).join('\n\n');

const shortDescription = (prose?.shortDescription || '').trim() || autoShort;
const description = (prose?.description || '').trim() || autoDescription;
const features = Array.isArray(prose?.features) ? prose.features.filter(Boolean).slice(0, 6) : [];

// ─── Рендер HTML ────────────────────────────────────────────────
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const para = (md) => String(md || '').split(/\n{2,}/).map((p) => `<p>${esc(p).replace(/\n/g, '<br>')}</p>`).join('');

function renderStationRows(stations, limit) {
  const shown = stations.slice(0, limit);
  const rows = shown.map(s => {
    const badges = [];
    if (s.isHubNode) badges.push('<span class="b hub">узел</span>');
    if (s.expressStop) badges.push('<span class="b exp">Э</span>');
    if (s.facilities?.troikaPayment) badges.push('<span class="b troika" title="Принимается «Тройка»">Т</span>');
    if (s.facilities?.wheelchair === 'full') badges.push('<span class="b acc">♿</span>');
    const zone = s.zone != null ? `<span class="zone">зона ${esc(s.zone)}</span>` : '';
    return `<tr><td class="st-name">${esc(displayStationName(s))}</td><td class="st-zone">${zone}</td><td class="st-badges">${badges.join(' ')}</td></tr>`;
  }).join('');
  const more = stations.length > limit
    ? `<p class="more">…и ещё ${stations.length - limit} станций. Полный список — в приложении.</p>`
    : '';
  return { rows, more };
}

const MAIN_LIMIT = 80;
const BRANCH_LIMIT = 40;

const mainRendered = renderStationRows(mainSection.stations, MAIN_LIMIT);
const branchBlocks = sections.slice(1).map(s => {
  const r = renderStationRows(s.stations, BRANCH_LIMIT);
  return `
  <div class="card">
    <h2>${esc(s.title)}</h2>
    <table>${r.rows}</table>
    ${r.more}
  </div>`;
}).join('');

const faresRows = sampledFares
  .map(f => `<tr><td>${esc(firstName)} → ${esc(displayStationName(f.station))}</td><td class="right">${f.rubles} ₽</td></tr>`)
  .join('');

const featuresHtml = features.length
  ? `<div class="card"><h2>Особенности</h2><ul>${features.map(x => `<li>${esc(x)}</li>`).join('')}</ul></div>`
  : '';

const html = `<!DOCTYPE html>
<html lang="ru"><head>
<meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(name)} — Маршрутизатор</title>
<meta name="description" content="${esc(shortDescription)}">
<meta property="og:type" content="article">
<meta property="og:title" content="${esc(name)} — Маршрутизатор">
<meta property="og:description" content="${esc(shortDescription)}">
<meta property="og:url" content="https://metrorouter.ru/directions/${esc(mainId)}/">
<link rel="icon" href="/assets/icon.png">
<style>
  :root{--bg:#0F1115;--card:#1C1E24;--text:#fff;--muted:#8E8E93;--border:#2C2E34;--accent:#0A84FF;--ok:#34C759}
  *{box-sizing:border-box}
  body{margin:0;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Arial,sans-serif;background:var(--bg);color:var(--text);padding:32px 18px 64px}
  .wrap{max-width:760px;margin:0 auto}
  a.back{display:inline-block;margin-bottom:18px;color:var(--accent);text-decoration:none}
  h1{font-size:30px;margin:0 0 8px;letter-spacing:-.3px}
  .sub{color:var(--muted);font-size:15px;margin:0 0 22px;line-height:1.5}
  .chips{display:flex;flex-wrap:wrap;gap:8px;margin:0 0 22px}
  .chip{font-size:12px;color:var(--muted);border:1px solid var(--border);border-radius:999px;padding:5px 10px}
  .card{background:var(--card);border:1px solid var(--border);border-radius:16px;padding:18px;margin-bottom:14px}
  .card h2{font-size:16px;margin:0 0 12px}
  p{font-size:14px;line-height:1.6;color:#D1D1D6;margin:0 0 10px}
  ul{padding-left:20px;line-height:1.6;font-size:14px;color:#D1D1D6;margin:0}
  table{width:100%;border-collapse:collapse}
  td{padding:8px 0;border-bottom:1px solid var(--border);font-size:14px;vertical-align:middle}
  td:last-child{border-bottom:none}
  .right{text-align:right;color:var(--muted);white-space:nowrap}
  .st-name{font-weight:500}
  .st-zone{color:var(--muted);font-size:12px;white-space:nowrap;padding-left:10px}
  .st-badges{text-align:right;white-space:nowrap;padding-left:10px}
  .zone{font-size:12px}
  .b{display:inline-block;font-size:11px;font-weight:700;border-radius:4px;padding:1px 5px;margin-left:4px}
  .b.hub{background:rgba(10,132,255,.18);color:#6AB3FF}
  .b.exp{background:#E5231B;color:#fff}
  .b.acc{background:rgba(52,199,89,.18);color:#34C759}
  .b.troika{background:#E30613;color:#fff}
  .more{font-size:12px;color:var(--muted);margin:10px 0 0}
  .note{font-size:12px;color:var(--muted);margin:10px 0 0;line-height:1.5}
  .btn{display:block;padding:15px;border-radius:14px;font-size:15px;font-weight:700;text-align:center;text-decoration:none;margin-top:14px}
  .btn-primary{background:linear-gradient(135deg,#1A73E8,#0A84FF);color:#fff}
  .btn-secondary{background:transparent;color:#fff;border:1px solid var(--border)}
  .two{display:grid;grid-template-columns:1fr 1fr;gap:10px}
  @media(max-width:520px){.two{grid-template-columns:1fr}}
</style></head><body><div class="wrap">
  <a class="back" href="/directions/">← Все направления</a>
  <h1>${esc(name)}</h1>
  <p class="sub">${esc(shortDescription)}</p>

  <div class="chips">
    <span class="chip">Станций: ${stats.total}</span>
    <span class="chip">Экспрессов: ${stats.express}</span>
    <span class="chip">Узловых: ${stats.hubs}</span>
    <span class="chip">Доступных: ${stats.accessibleFull} полн. / ${stats.accessiblePartial} част.</span>
    <span class="chip">С «Тройкой»: ${stats.withTroika} из ${stats.total}</span>
    ${branchCount > 0 ? `<span class="chip">Веток: ${branchCount}</span>` : ''}
    ${firstSt ? `<span class="chip">${esc(firstName)} → ${esc(lastName)}</span>` : ''}
  </div>

  <div class="card">
    <h2>О направлении</h2>
    ${para(description)}
  </div>

  ${featuresHtml}

  ${faresRows ? `
  <div class="card">
    <h2>Стоимость (примерно)</h2>
    <table>${faresRows}</table>
    <p class="note">Тарифы ориентировочные, посчитаны по зонам. Точный расчёт — в приложении.</p>
  </div>` : ''}

  <div class="card">
    <h2>${esc(mainSection.title)}</h2>
    <table>${mainRendered.rows}</table>
    ${mainRendered.more}
  </div>

  ${branchBlocks}

  <p class="note" style="margin:0 0 14px 4px">Т — принимается «Тройка» · ♿ — полностью доступная станция · Э — остановка экспрессов · узел — пересадка на другие линии.</p>

  <div class="two">
    <a class="btn btn-primary" href="/install/">Скачать приложение</a>
    <a class="btn btn-secondary" href="/directions/">Другие направления</a>
  </div>
  <p class="note" style="text-align:center;margin-top:16px">Ближайшие поезда, расписание и пересадки — в приложении «Маршрутизатор».</p>
</div></body></html>`;

const outDir = path.join(ROOT, 'public', 'directions', mainId);
fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, 'index.html'), html, 'utf8');
fs.writeFileSync(
  path.join(outDir, 'meta.json'),
  JSON.stringify(
    {
      id: mainId,
      name,
      shortDescription,
      stationCount: stats.total,
      branchCount,
      lineIds,
      firstStation: firstName,
      lastStation: lastName,
      generatedAt: new Date().toISOString(),
      proseSource: prose ? 'external' : 'auto',
    },
    null,
    2
  ),
  'utf8'
);

console.log(`[direction] ${mainId}: name="${name}", stations=${stats.total}, branches=${branchCount}, fares=${sampledFares.length}, prose=${prose ? 'external' : 'auto'}`);
console.log(`[direction] → public/directions/${mainId}/index.html`);