// Document AI test: render each flagship's synthetic evidence as an image, read it with Sarvam Document AI,
// and check the amount and reference came back. Run: node --env-file=.env sim/docs.mjs
import { readFile, writeFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import * as ai from '../lib/sarvam.mjs';
const S = JSON.parse(await readFile(new URL('./scenarios.json', import.meta.url), 'utf8'));
const IDS = ['VB02', 'MC02', 'AT05', 'OT04', 'MC08', 'MC06', 'TP02', 'VB09'];
const CH = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const out = [];
for (const id of IDS) {
  const s = S.find((x) => x.id === id);
  const html = `<html><body style="margin:0;background:#fff;font:22px/1.6 Menlo,monospace;padding:40px;width:900px">${s.evidence.lines.map((l) => `<div>${l.replace(/</g, '&lt;')}</div>`).join('')}<div style="margin-top:30px;color:#999;font:14px sans-serif">SYNTHETIC TEST DOCUMENT — NOT A REAL FINANCIAL RECORD</div></body></html>`;
  const f = `/tmp/chaser-doc-${id}`;
  await writeFile(`${f}.html`, html);
  execFileSync(CH, ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--window-size=980,520', `--screenshot=${process.cwd()}/public/lab/doc-${id}.png`, `file://${f}.html`], { stdio: 'ignore' });
  const png = await readFile(`public/lab/doc-${id}.png`);
  const t0 = Date.now();
  try {
    const text = await ai.readDocument(png, 'image/png', `${id}.png`);
    const want = s.evidence.lines.join(' ').match(/(?:₹|INR|Rs\.?)\s*([\d,]+)/i)?.[1]?.replace(/,/g, '');
    const got = String(text).replace(/,/g, '');
    out.push({ id, image: `lab/doc-${id}.png`, read: String(text).slice(0, 600), expectAmount: want || null, amountFound: want ? got.includes(want) : null, ms: Date.now() - t0 });
  } catch (e) { out.push({ id, image: `lab/doc-${id}.png`, error: String(e.message).slice(0, 120) }); }
  console.log(id, out.at(-1).amountFound ?? out.at(-1).error);
}
await writeFile('public/lab/documents.json', JSON.stringify({ generated: new Date().toISOString(), rows: out }, null, 1));
