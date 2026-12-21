// Stress test: node test/stress.js <dir>. Runs every file through ingest -> analyze -> report -> charts -> DOCX.
const fs = require('fs'), path = require('path'), XLSX = require('xlsx'), docx = require('docx');
const TRA = require('../public/engine.js'), R = require('../public/report.js');
const dir = process.argv[2]; const truth = fs.existsSync(path.join(dir, 'truth.json')) ? JSON.parse(fs.readFileSync(path.join(dir, 'truth.json'))) : {};
(async () => { for (const f of fs.readdirSync(dir).filter(x => /\.(csv|xlsx|xls)$/.test(x)).sort()) {
  const t0 = Date.now(); try {
    let tables; if (/\.csv$/.test(f)) tables = [{ name: f, rows: TRA.parseCsv(fs.readFileSync(path.join(dir, f), 'utf8')) }]; else { const wb = XLSX.read(fs.readFileSync(path.join(dir, f))); tables = wb.SheetNames.map(n => ({ name: n, rows: XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1, raw: true, defval: null }) })); }
    const ing = TRA.ingest(tables, '');
    for (const t of ing.tests) { const x = TRA.analyze(t, ing.notes), blocks = TRA.buildReport(x), ch = TRA.charts(x); await docx.Packer.toBuffer(R.buildDocument(docx, blocks, {}, { title: 't', testId: x.test_id, fingerprint: x.fingerprint }));
      const c = x.comps[0], tr = truth[f]; let chk = ''; if (tr && c && x.test_id !== 'BIG-2') chk = ' | truth lift ' + (tr.lift * 100).toFixed(2) + '%' + (tr.p != null ? ' p ' + tr.p.toFixed(4) : '') + ' nC ' + tr.nC + (Math.abs(tr.lift - c.primary.lift) < 1e-9 && tr.nC === x.agg[x.control].visitors ? ' MATCH' : ' *** MISMATCH ***');
      console.log(f.padEnd(16), x.test_id.padEnd(8), x.decision.padEnd(11), 'vars=' + x.variants.join('/'), 'ctrl=' + x.control, 'n=' + x.nUsed + '/' + x.nRaw, 'unit=' + x.unit, 'dims=' + x.dimNames.join(','), c && c.primary ? 'lift ' + (c.primary.lift * 100).toFixed(2) + '% p ' + c.primary.p.toFixed(4) + ' nC ' + x.agg[x.control].visitors : 'no comparison', 'charts=' + Object.keys(ch).length, (Date.now() - t0) + 'ms' + chk);
      x.flags.forEach(fl => console.log('      ' + fl.severity.padEnd(8), fl.title, '::', fl.detail.slice(0, 150))); }
    ing.notes.slice(0, 4).forEach(n => console.log('      note     ' + n.slice(0, 160)));
  } catch (e) { console.log(f.padEnd(16), 'ERROR:', e.message, e.stack.split('\n')[1].trim().slice(0, 90)); } } })();
