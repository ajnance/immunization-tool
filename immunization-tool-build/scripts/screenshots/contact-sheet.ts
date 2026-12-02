// Lays out screenshots/shots/*.json as a labelled PDF contact sheet: screenshots/contact-sheet.pdf.
// Single pages are grouped by section (one PDF page per section); each flow gets its own PDF page with its
// numbered steps in a row. Each PDF page is sized to fit its contents, so long screens are never cut.
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from '@playwright/test';
import { PDFDocument } from 'pdf-lib';

const ROOT = path.join(process.cwd(), 'screenshots');
const SHOTS = path.join(ROOT, 'shots');
type Entry = { id: string; section: string; title: string; note?: string; kind: 'page' | 'flow'; steps: Array<{ label: string; file: string }> };

const entries: Entry[] = fs
  .readdirSync(SHOTS)
  .filter((f) => f.endsWith('.json'))
  .map((f) => JSON.parse(fs.readFileSync(path.join(SHOTS, f), 'utf8')))
  .sort((a, b) => a.id.localeCompare(b.id, 'en', { numeric: true }));

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const img = (file: string) => `<img src="${path.join(SHOTS, file)}" alt="">`;
const captured = new Date().toLocaleDateString('en-US', { dateStyle: 'long' });

const CSS = `
  @page { margin: 0; }
  html, body { margin: 0; background: #fff; }
  body { font-family: -apple-system, 'Helvetica Neue', Arial, sans-serif; color: #333; padding: 32px; box-sizing: border-box; }
  header { display: flex; justify-content: space-between; align-items: baseline; border-bottom: 1px solid #ccc; padding-bottom: 8px; margin-bottom: 20px; }
  h1 { font-size: 22px; margin: 0; }
  header span { font-size: 12px; color: #777; }
  .note { font-size: 14px; color: #666; margin: -8px 0 20px; }
  .grid { display: flex; gap: 28px 24px; align-items: flex-start; }
  figure { margin: 0; width: 230px; flex: none; }
  figure img { width: 100%; border: 1px solid #bbb; border-radius: 6px; display: block; }
  figcaption { font-size: 13px; line-height: 1.35; margin-bottom: 8px; min-height: 36px; }
  figcaption b { display: block; font-size: 14px; }
  .steps { display: flex; gap: 28px 8px; align-items: flex-start; }
  .arrow { color: #999; font-size: 24px; padding-top: 60px; }
`;

const blocks: Array<{ title: string; note?: string; body: string; count: number }> = [];
// Sections in the app's order; any others follow.
const ORDER = ['Home', 'Overview', 'Schedule: Timeline', 'Schedule: List', 'Visit Prep', 'Vaccines & Guides', 'Settings'];
const rank = (sec: string) => (ORDER.includes(sec) ? ORDER.indexOf(sec) : ORDER.length);
const sections = [...new Set(entries.filter((e) => e.kind === 'page').map((e) => e.section))].sort((a, b) => rank(a) - rank(b));
for (const section of sections) {
  const figs = entries
    .filter((e) => e.kind === 'page' && e.section === section)
    .map((e) => `<figure><figcaption><b>${esc(e.title)}</b>${esc(e.note ?? '')}</figcaption>${img(e.steps[0].file)}</figure>`);
  blocks.push({ title: section, body: `<div class="grid">${figs.join('')}</div>`, count: figs.length });
}
for (const f of entries.filter((e) => e.kind === 'flow')) {
  const steps = f.steps.map((s, i) => `${i ? '<span class="arrow">→</span>' : ''}<figure><figcaption>${esc(s.label)}</figcaption>${img(s.file)}</figure>`);
  blocks.push({ title: `Flow: ${f.title}`, note: f.note, body: `<div class="steps">${steps.join('')}</div>`, count: f.steps.length + 1 });
}

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1100, height: 1000 } });
  const out = await PDFDocument.create();
  const htmlPath = path.join(ROOT, 'block.html');
  for (const b of blocks) {
    // Everything in a block sits in one row, so the PDF page is as wide as it needs to be.
    const width = Math.max(1100, 64 + b.count * 262);
    await page.setViewportSize({ width, height: 1000 });
    fs.writeFileSync(
      htmlPath,
      `<!doctype html><meta charset="utf-8"><style>${CSS} body { width: ${width}px; }</style><header><h1>${esc(b.title)}</h1><span>AAP Immunization Tool · captured ${captured} at 375px</span></header>${
        b.note ? `<p class="note">${esc(b.note)}</p>` : ''
      }${b.body}`,
    );
    await page.goto(`file://${htmlPath}`);
    await page.waitForLoadState('load');
    const height = await page.evaluate(() => Math.ceil(document.documentElement.scrollHeight));
    const pdf = await PDFDocument.load(await page.pdf({ width: `${width}px`, height: `${height + 2}px`, printBackground: true, pageRanges: '1' }));
    const [copied] = await out.copyPages(pdf, [0]);
    out.addPage(copied);
  }
  fs.rmSync(htmlPath);
  fs.writeFileSync(path.join(ROOT, 'contact-sheet.pdf'), await out.save());
  await browser.close();
  console.log(`Wrote ${path.join(ROOT, 'contact-sheet.pdf')} (${blocks.length} pages, ${entries.length} entries)`);
})();
