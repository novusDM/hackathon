#!/usr/bin/env node
/* Command line runner: node cli.js <data.xlsx|data.csv> [--brief brief.txt] [--out reports] [--test EXP-001]
   Produces one DOCX per experiment using the same engine as the web app (rule-written narrative, no API key needed). */
const fs = require('fs'), path = require('path');
const XLSX = require('xlsx'), docx = require('docx'), { Resvg } = require('@resvg/resvg-js');
const TRA = require('./public/engine.js'), TRAReport = require('./public/report.js');

const args = process.argv.slice(2); const opt = k => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : null; };
const file = args.find(a => !a.startsWith('--') && a !== opt('--brief') && a !== opt('--out') && a !== opt('--test') && a !== opt('--min-lift')) || 'public/sample/hackathon_raw_test_data.xlsx';
const outDir = opt('--out') || 'reports', briefText = opt('--brief') ? fs.readFileSync(opt('--brief'), 'utf8') : '';

(async () => {
  const t0 = Date.now(); let tables;
  if (/\.csv$/i.test(file)) tables = [{ name: path.basename(file), rows: TRA.parseCsv(fs.readFileSync(file, 'utf8')) }];
  else { const wb = XLSX.read(fs.readFileSync(file)); tables = wb.SheetNames.map(n => ({ name: n, rows: XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1, raw: true, defval: null }) })); }
  const ing = TRA.ingest(tables, briefText); fs.mkdirSync(outDir, { recursive: true });
  for (const test of ing.tests) {
    if (opt('--test') && opt('--test') !== test.test_id) continue;
    const f = TRA.analyze(test, ing.notes, { minLift: opt('--min-lift') ? parseFloat(opt('--min-lift')) / 100 : undefined }), svgs = TRA.charts(f), images = {};
    for (const k in svgs) { const png = new Resvg(svgs[k], { fitTo: { mode: 'width', value: 1800 }, font: { loadSystemFonts: true } }).render(); images[k] = { data: png.asPng(), w: 900, h: 420 }; }
    const doc = TRAReport.buildDocument(docx, TRA.buildReport(f), images, { title: 'Test Report ' + f.test_id, testId: f.test_id, fingerprint: f.fingerprint, logo: { data: fs.readFileSync(path.join(__dirname, 'public/iquanti-logo.png')), w: 447, h: 447 } });
    const name = path.join(outDir, f.test_id + '_Test_Report.docx'); fs.writeFileSync(name, await docx.Packer.toBuffer(doc));
    console.log(f.test_id.padEnd(10), TRA.DECISION_TEXT[f.decision].padEnd(20), f.flags.filter(x => x.severity === 'critical').length + ' critical flags', '->', name);
  }
  console.log('Done in ' + ((Date.now() - t0) / 1000).toFixed(1) + 's');
})().catch(e => { console.error('Error: ' + e.message); process.exit(1); });
