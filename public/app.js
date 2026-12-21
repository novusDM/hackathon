/* Browser shell: file in, agent steps, preview, DOCX out. All analysis lives in engine.js. */
(function () {
  'use strict';
  const $ = id => document.getElementById(id), esc = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const state = { facts: [], sel: null, ai: {}, aiEnabled: false, aiModel: '' };
  const TONE = { IMPLEMENT: 'good', ITERATE: 'warn', RETEST: 'warn', INVESTIGATE: 'bad' };
  const FN = '/.netlify/functions/narrate';

  fetch(FN).then(r => r.ok ? r.json() : null).then(j => { if (j && j.enabled) { state.aiEnabled = true; state.aiModel = j.model; } aiNote(); }).catch(aiNote);
  function aiNote() { $('aiState').textContent = state.aiEnabled ? 'AI narrative on (' + state.aiModel + '). Numbers are checked against computed facts before use.' : 'AI narrative off (no API key on this deployment). Reports use rule-written narrative.'; }

  function readFile(file) {
    return file.arrayBuffer().then(buf => {
      if (/\.csv$/i.test(file.name)) return [{ name: file.name, rows: TRA.parseCsv(new TextDecoder().decode(buf)) }];
      const wb = XLSX.read(buf, { type: 'array' }); return wb.SheetNames.map(n => ({ name: n, rows: XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1, raw: true, defval: null }) }));
    });
  }
  function load(tables, name, briefText) {
    const t0 = performance.now();
    try {
      if (briefText != null) $('brief').value = briefText; const ing = TRA.ingest(tables, $('brief').value); const ml = parseFloat($('minlift').value); state.facts = ing.tests.map(t => TRA.analyze(t, ing.notes, { minLift: ml >= 0 ? ml / 100 : 0.02 })); state.ai = {}; state.tables = tables; state.name = name;
      $('status').textContent = name + ': ' + state.facts.length + ' experiment(s), ' + state.facts.reduce((s, f) => s + f.nRaw, 0).toLocaleString() + ' rows, analysed in ' + Math.round(performance.now() - t0) + ' ms.';
      $('testsCard').classList.remove('hide'); renderTests(); select(state.facts[0].test_id);
    } catch (e) { $('status').textContent = 'Could not read this file: ' + e.message; }
  }
  function renderTests() {
    $('tests').innerHTML = state.facts.map(f => { const c = f.flags.filter(x => x.severity === 'critical').length, w = f.flags.filter(x => x.severity === 'warning').length;
      return '<div class="test' + (f.test_id === state.sel ? ' sel' : '') + '" data-id="' + esc(f.test_id) + '"><small>' + esc(f.test_id) + '</small><b>' + esc(f.brief.test_name || 'Untitled test') + '</b><small>' + f.variants.length + ' variants, ' + (f.nDays || '?') + ' days</small><br><span class="badge ' + TONE[f.decision] + '">' + TRA.DECISION_TEXT[f.decision] + '</span> ' + (c ? '<span class="badge bad">' + c + ' critical data flags</span>' : (w ? '<span class="badge warn">' + w + ' cautions</span>' : '<span class="badge good">data clean</span>')) + '</div>'; }).join('');
    $('tests').querySelectorAll('.test').forEach(el => el.onclick = () => select(el.dataset.id));
  }
  function narrativeFor(f) { return state.ai[f.test_id] && state.ai[f.test_id].result ? state.ai[f.test_id].result : f.narrative; }
  function select(id) {
    state.sel = id; const f = state.facts.find(x => x.test_id === id); renderTests(); $('traceCard').classList.remove('hide'); $('reportWrap').classList.remove('hide'); render(f);
    if (state.aiEnabled && !state.ai[id]) { state.ai[id] = { pending: true }; render(f); askAI(f).then(res => { state.ai[id] = res; if (state.sel === id) render(f); }); }
  }
  function askAI(f) {
    return fetch(FN, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ facts: f.llmFacts }) }).then(r => r.json()).then(j => {
      if (!j || !j.narrative) return { error: (j && j.error) || 'no response' };
      if (j.model) { state.aiModel = j.model; aiNote(); } const v = TRA.verifyNarrative(j.narrative, f); return { result: v.accepted ? v : null, checks: v.checks, accepted: v.accepted, model: j.model };
    }).catch(e => ({ error: e.message }));
  }
  function render(f) {
    const ai = state.ai[f.test_id], crit = f.flags.filter(x => x.severity === 'critical').length, warn = f.flags.filter(x => x.severity === 'warning').length;
    const steps = [['ok', 'Ingest', f.nRaw + ' rows, ' + f.variants.length + ' variants' + (f.briefMissing ? ', no brief' : ', brief matched')], [crit ? 'alert' : 'ok', 'Audit data', crit + ' critical, ' + warn + ' warnings'], ['ok', 'Compute stats', f.comps.length + ' comparison(s), ' + f.comps.reduce((s, c) => s + c.secondary.length + c.segments.length, 0) + ' supporting tests'], [crit ? 'alert' : 'ok', 'Decide by rules', TRA.DECISION_TEXT[f.decision]],
      !state.aiEnabled ? ['', 'Narrate', 'Rules (AI off)'] : (!ai || ai.pending ? ['run', 'Narrate', 'AI drafting...'] : (ai.error ? ['alert', 'Narrate', 'AI unavailable, rules used: ' + String(ai.error).slice(0, 140)] : ['ok', 'Narrate', 'AI draft received'])),
      !state.aiEnabled ? ['', 'Verify numbers', 'Not needed'] : (!ai || ai.pending ? ['run', 'Verify numbers', 'Waiting'] : (ai.error ? ['', 'Verify numbers', 'Skipped'] : [ai.accepted === 4 ? 'ok' : 'alert', 'Verify numbers', ai.accepted + ' of 4 sections passed'])), ['ok', 'Publish', 'DOCX ready']];
    $('steps').innerHTML = steps.map((s, i) => '<div class="step ' + s[0] + '" style="animation-delay:' + (state.animated === f.test_id ? 0 : i * 140) + 'ms"><b>' + s[1] + '</b>' + esc(s[2]) + '</div>').join(''); state.animated = f.test_id;
    const fc = f.comps.find(c => c.variant === f.focus), F = TRA.F;
    $('kpis').innerHTML = fc && fc.primary ? [['hero', 'Recommendation', TRA.DECISION_TEXT[f.decision], f.focus + ' vs ' + f.control, ''], ['', 'Relative lift', F.spct(fc.primary.lift), F.spct(fc.primary.liftLo) + ' to ' + F.spct(fc.primary.liftHi), crit ? '' : (fc.sigAdj ? (fc.primary.lift > 0 ? 'up' : 'down') : '')], ['', 'p-value', F.p(f.multi ? fc.pAdj : fc.primary.p), fc.sigAdj ? 'Significant at ' + f.confLabel : 'Not significant at ' + f.confLabel, ''], ['', 'Visitors analysed', F.int(f.variants.reduce((s, v) => s + f.agg[v].visitors, 0)), f.nUsed + ' of ' + f.nRaw + ' rows used', ''], ['', 'Data flags', crit + ' critical', warn + ' warnings', crit ? 'down' : '']].map(k => '<div class="kpi ' + k[0] + '"><small>' + k[1] + '</small><b class="' + k[4] + '">' + esc(k[2]) + '</b><span>' + esc(k[3]) + '</span></div>').join('') : '';
    const svgs = TRA.charts(f), blocks = TRA.buildReport(f, narrativeFor(f));
    $('report').innerHTML = blocks.map(b => {
      if (b.type === 'title') return '<p class="title">' + esc(b.text) + '</p><div class="sub">' + esc(b.sub) + '</div>';
      if (b.type === 'verdict') return '<div class="verdict ' + b.tone + '"><b>' + esc(b.label) + '</b>' + esc(b.text) + '</div>';
      if (b.type === 'h') return '<h3>' + esc(b.text) + '</h3>';
      if (b.type === 'p') return '<p>' + esc(b.text) + '</p>';
      if (b.type === 'ul' || b.type === 'ol') return '<' + b.type + '>' + b.items.map(i => '<li>' + esc(i) + '</li>').join('') + '</' + b.type + '>';
      if (b.type === 'table') return '<div class="tw"><table><tr>' + b.head.map(h => '<th>' + esc(h) + '</th>').join('') + '</tr>' + b.rows.map((r, ri) => '<tr' + (b.boldRow === ri ? ' class="hl"' : '') + '>' + b.head.map((_, i) => '<td' + (b.sev && i < 2 && /^(CRITICAL|WARNING|INFO|OK|PASS|FAIL)$/.test(r[i]) ? ' class="' + esc(r[i]) + '"' : '') + '>' + esc(r[i]).replace(/\n/g, '<br>') + '</td>').join('') + '</tr>').join('') + '</table></div>';
      if (b.type === 'img') return svgs[b.key] ? '<figure>' + svgs[b.key] + '<figcaption>' + esc(b.caption) + '</figcaption></figure>' : '<p class="note">' + esc(b.caption) + ' Not available for this dataset.</p>';
      return '';
    }).join('');
  }
  function svgToPng(svg) {
    return new Promise((res, rej) => { const img = new Image(); img.onload = () => { const c = document.createElement('canvas'); c.width = 1800; c.height = 840; c.getContext('2d').drawImage(img, 0, 0, 1800, 840); c.toBlob(b => b.arrayBuffer().then(a => res({ data: new Uint8Array(a), w: 900, h: 420 })), 'image/png'); }; img.onerror = () => rej(new Error('chart render failed')); img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg); });
  }
  async function makeDocx(f) {
    const svgs = TRA.charts(f), images = {}; for (const k in svgs) { try { images[k] = await svgToPng(svgs[k]); } catch (e) { /* caption explains absence */ } }
    let logo = null; try { const lb = await (await fetch('iquanti-logo.png')).arrayBuffer(); logo = { data: new Uint8Array(lb), w: 447, h: 447 }; } catch (e) { /* report still builds without a logo */ }
    const doc = TRAReport.buildDocument(docx, TRA.buildReport(f, narrativeFor(f)), images, { title: 'Test Report ' + f.test_id, testId: f.test_id, fingerprint: f.fingerprint, logo });
    return docx.Packer.toBlob(doc);
  }
  function save(blob, name) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000); }
  async function download(f) { const t0 = performance.now(); const blob = await makeDocx(f); save(blob, f.test_id + '_Test_Report.docx'); $('dlNote').textContent = f.test_id + ' report built in ' + ((performance.now() - t0) / 1000).toFixed(1) + ' s.'; return blob; }
  window.__makeDocx = id => makeDocx(state.facts.find(x => x.test_id === id)); // used by automated checks

  $('dl').onclick = () => download(state.facts.find(x => x.test_id === state.sel));
  $('dlAll').onclick = async () => { for (const f of state.facts) { await download(f); await new Promise(r => setTimeout(r, 400)); } };
  $('dlPdf').onclick = () => window.print();
  $('sample').onclick = () => { $('status').textContent = 'Loading sample...'; fetch('sample/hackathon_raw_test_data.xlsx').then(r => r.arrayBuffer()).then(buf => { const wb = XLSX.read(buf, { type: 'array' }); load(wb.SheetNames.map(n => ({ name: n, rows: XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1, raw: true, defval: null }) })), 'Hackathon sample workbook', ''); }); };
  const drop = $('drop'), file = $('file'); drop.onclick = () => file.click(); file.onchange = () => file.files[0] && readFile(file.files[0]).then(t => load(t, file.files[0].name));
  drop.ondragover = e => { e.preventDefault(); drop.classList.add('over'); }; drop.ondragleave = () => drop.classList.remove('over');
  drop.ondrop = e => { e.preventDefault(); drop.classList.remove('over'); const f = e.dataTransfer.files[0]; if (f) readFile(f).then(t => load(t, f.name)); };
  $('minlift').onchange = () => { if (state.tables) load(state.tables, state.name); };
  $('trap').onclick = () => Promise.all([fetch('sample/trap_results.csv').then(r => r.text()), fetch('sample/trap_brief.txt').then(r => r.text())]).then(([csv, brief]) => load([{ name: 'trap_results.csv', rows: TRA.parseCsv(csv) }], 'Trap dataset (synthetic)', brief));
  $('brief').onchange = () => { if (state.tables) load(state.tables, state.name); };
})();
