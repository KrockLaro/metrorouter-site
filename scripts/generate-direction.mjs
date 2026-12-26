import fs from 'node:fs';
import path from 'node:path';
import { GoogleAIFileManager } from '@google/generative-ai/server';
import { GoogleGenerativeAI } from '@google/generative-ai';

const ROOT = path.resolve(import.meta.dirname, '..');
const API_KEY = process.env.GEMINI_API_KEY;
if (!API_KEY) {
  console.error('Set GEMINI_API_KEY env variable');
  process.exit(1);
}

const args = Object.fromEntries(process.argv.slice(2).map(a => {
  const [k, ...rest] = a.replace(/^--/, '').split('=');
  return [k, rest.join('=') || true];
}));

const id = args.id;
const input = args.input;
if (!id || !input) {
  console.error('Usage: node scripts/generate-direction.mjs --id=kaz --input=docs/kaz.pdf');
  process.exit(1);
}

// ВАЖНО: PROMPT объявлен ДО использования
const PROMPT = `
Ты — редактор сайта «Маршрутизатор» (электрички ЦППК, МЦД, МЦК Москвы).
На вход — официальный PDF/документ про направление электричек.
Задача — собрать JSON для страницы направления на сайте. НИЧЕГО НЕ ВЫДУМЫВАЙ:
если данных нет — оставь поле пустым или null.

Верни СТРОГО JSON (без markdown-обёртки, без комментариев) по схеме:

{
  "id": "<slug, латиница, напр. kaz>",
  "name": "<Название направления, напр. Казанское направление>",
  "shortDescription": "<1–2 предложения для карточки в списке>",
  "description": "<2–4 абзаца, markdown-подобный текст, разделённый \\n\\n>",
  "stations": ["m_kaz", "elektrozavodskaya", "..."],
  "hubs": ["m_kaz", "lyubertsy1", "..."],
  "features": [
    "<короткий факт, напр. 'Экспрессы до Рязани — 2 раза в день'>",
    "..."
  ],
  "tariffs": [
    { "from": "m_kaz", "to": "lyubertsy1", "price": 58, "notes": "Тройка" }
  ],
  "sources": [
    { "title": "Официальное расписание ЦППК", "url": "https://..." }
  ]
}

Ограничения:
- id латиницей, kebab-case, <= 20 символов.
- stations — массив station id из схемы (если не знаешь id — оставь только те, что уверенно совпадают).
- features — до 6 пунктов, короткие, по делу.
- tariffs — до 5 пар, только если в документе явно указана цена.
- В description — только факты из документа; при сомнении не пиши.
`;

const genAI = new GoogleGenerativeAI(API_KEY);
const model = genAI.getGenerativeModel({ model: 'gemini-2.5-flash' });

async function uploadFile(filePath, mimeType) {
  const fileManager = new GoogleAIFileManager(API_KEY);
  const result = await fileManager.uploadFile(filePath, {
    mimeType,
    displayName: path.basename(filePath),
  });
  // Иногда файл какое-то время обрабатывается — ждём до 60 секунд
  let file = result.file;
  let waited = 0;
  while (file.state === 'PROCESSING' && waited < 60_000) {
    await new Promise((r) => setTimeout(r, 2000));
    waited += 2000;
    const info = await fileManager.getFile(file.name);
    file = info;
  }
  if (file.state === 'FAILED') {
    throw new Error('Gemini file processing failed: ' + JSON.stringify(file));
  }
  return { file: { uri: file.uri, mimeType: file.mimeType } };
}

const mimeByExt = {
  '.pdf': 'application/pdf',
  '.md': 'text/markdown',
  '.txt': 'text/plain',
};
const ext = path.extname(input).toLowerCase();
const mime = mimeByExt[ext] || 'application/octet-stream';

let parts;
if (ext === '.pdf') {
  const uploaded = await uploadFile(path.join(ROOT, input), mime);
  parts = [
    { fileData: { mimeType: uploaded.file.mimeType, fileUri: uploaded.file.uri } },
    { text: PROMPT },
  ];
} else {
  const text = fs.readFileSync(path.join(ROOT, input), 'utf8');
  parts = [{ text: PROMPT + '\n\nДокумент:\n' + text.slice(0, 100000) }];
}

const result = await model.generateContent(parts);
const raw = result.response.text().trim();

const jsonMatch = raw.match(/\{[\s\S]*\}/);
if (!jsonMatch) {
  console.error('No JSON in model response:\n', raw.slice(0, 1000));
  process.exit(1);
}
const data = JSON.parse(jsonMatch[0]);

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const para = (md) => String(md || '').split(/\n{2,}/).map(p => `<p>${esc(p).replace(/\n/g, '<br>')}</p>`).join('');

const featuresHtml = (data.features || []).map(f => `<li>${esc(f)}</li>`).join('');
const tariffsHtml = (data.tariffs || []).map(t => `
  <tr><td>${esc(t.from)} → ${esc(t.to)}</td><td>${t.price ?? '—'} ₽</td><td>${esc(t.notes || '')}</td></tr>
`).join('');
const sourcesHtml = (data.sources || []).map(s => `<li><a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.title || s.url)}</a></li>`).join('');

const html = `<!DOCTYPE html>
<html lang="ru"><head>
<meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(data.name)} — Маршрутизатор</title>
<meta name="description" content="${esc(data.shortDescription || data.name)}">
<link rel="icon" href="/assets/icon.png">
<style>
  :root{--bg:#0F1115;--card:#1C1E24;--text:#fff;--muted:#8E8E93;--border:#2C2E34;--accent:#0A84FF}
  *{box-sizing:border-box}
  body{margin:0;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Arial,sans-serif;background:var(--bg);color:var(--text);padding:32px 18px 64px}
  .wrap{max-width:720px;margin:0 auto}
  a.back{display:inline-block;margin-bottom:18px;color:var(--accent);text-decoration:none}
  h1{font-size:30px;margin:0 0 8px}
  .sub{color:var(--muted);font-size:15px;margin:0 0 20px}
  .card{background:var(--card);border:1px solid var(--border);border-radius:16px;padding:18px;margin-bottom:14px}
  .card h2{font-size:16px;margin:0 0 10px}
  p{font-size:14px;line-height:1.6;color:#D1D1D6}
  ul{padding-left:20px;line-height:1.6;font-size:14px;color:#D1D1D6}
  table{width:100%;border-collapse:collapse}
  td,th{padding:8px 0;border-bottom:1px solid var(--border);font-size:14px;text-align:left}
  td:last-child{text-align:right;color:var(--muted)}
  a{color:var(--accent)}
  .btn{display:block;padding:15px;border-radius:14px;font-size:15px;font-weight:700;text-align:center;text-decoration:none;background:linear-gradient(135deg,#1A73E8,#0A84FF);color:#fff;margin-top:14px}
</style></head><body><div class="wrap">
  <a class="back" href="/directions/">← Все направления</a>
  <h1>${esc(data.name)}</h1>
  <p class="sub">${esc(data.shortDescription || '')}</p>

  <div class="card"><h2>О направлении</h2>${para(data.description)}</div>
  ${featuresHtml ? `<div class="card"><h2>Особенности</h2><ul>${featuresHtml}</ul></div>` : ''}
  ${tariffsHtml ? `<div class="card"><h2>Стоимость (примеры)</h2><table>${tariffsHtml}</table></div>` : ''}
  ${sourcesHtml ? `<div class="card"><h2>Источники</h2><ul>${sourcesHtml}</ul><p style="font-size:12px;color:var(--muted);margin-top:8px">Данные могли устареть — проверяйте расписание перед поездкой.</p></div>` : ''}

  <a class="btn" href="/install/">Скачать приложение</a>
</div></body></html>`;

const outDir = path.join(ROOT, 'public', 'directions', id);
fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, 'index.html'), html, 'utf8');

console.log(`[direction] generated public/directions/${id}/index.html`);