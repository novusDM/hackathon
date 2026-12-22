/* Browser shell: file in, agent steps, preview, DOCX out. All analysis lives in engine.js. */
(function () {
  'use strict';
  const $ = id => document.getElementById(id), esc = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const state = { facts: [], sel: null, ai: {}, aiEnabled: false, aiModel: '', overrides: {} };
  const TONE = { IMPLEMENT: 'good', ITERATE: 'warn', RETEST: 'warn', INVESTIGATE: 'bad' };
  const FN = '/.netlify/functions/narrate';
  // Usage tracking: action names and counts only. Never file names, file contents or results data.
  const track = (action, params) => { try { (window.dataLayer = window.dataLayer || []).push(Object.assign({ event: 'tra_' + action }, params || {})); } catch (e) { /* tracking must never break the app */ } };
  const FIELDS = ['test_name', 'objective', 'hypothesis', 'audience', 'planned_split', 'start_date', 'end_date', 'platform', 'device_scope', 'region', 'primary_metric', 'secondary_metrics', 'confidence_level'];
  const PRESETS = {
    checkout: { test_name: 'Checkout button redesign', objective: 'Increase completed purchases', hypothesis: 'A larger, higher-contrast checkout button will raise checkout completion, especially on mobile.', audience: 'All visitors reaching the cart page', planned_split: '50/50', control: 'Current checkout button', variants: 'Variant B: Larger high-contrast button with reassurance text', platform: 'Web, client-side testing tool', device_scope: 'Desktop, mobile and tablet', region: 'United States', primary_metric: 'Conversion rate', secondary_metrics: 'Add-to-cart rate, revenue per visitor, bounce rate, avg. session time', confidence_level: '95%' },
    signup: { test_name: 'Short sign-up form', objective: 'Increase completed sign-ups', hypothesis: 'Reducing the sign-up form from 8 to 4 fields will increase completions.', audience: 'New visitors on the sign-up page', planned_split: '50/50', control: '8-field form', variants: 'Variant B: 4-field form', platform: 'Web, server-side experiment', device_scope: 'All devices', region: 'United States and Canada', primary_metric: 'Sign-up completion rate', secondary_metrics: 'Bounce rate, avg. session time', confidence_level: '95%' },
    pricing: { test_name: 'Pricing page layout', objective: 'Increase purchases from the pricing page', hypothesis: 'A simplified three-tier card layout will improve plan selection and conversion.', audience: 'All visitors to the pricing page', planned_split: '50/50', control: 'Current comparison table', variants: 'Variant B: Simplified three-tier cards', platform: 'Web, client-side testing tool', device_scope: 'Desktop and mobile', region: 'Global, English-language', primary_metric: 'Conversion rate', secondary_metrics: 'Revenue per visitor, add-to-cart rate, bounce rate', confidence_level: '90%' }
  };

  fetch(FN).then(r => r.ok ? r.json() : null).then(j => { if (j && j.enabled) { state.aiEnabled = true; state.aiModel = j.model; } aiNote(); }).catch(aiNote);
  function aiNote() { $('aiState').textContent = state.aiEnabled ? 'AI narrative on (' + state.aiModel + '). Numbers are checked against computed facts before use.' : 'AI narrative off (no API key on this deployment). Reports use rule-written narrative.'; }

  /* ----- brief form ----- */
  function readForm() {
    const b = {}; FIELDS.forEach(k => { const v = $('b_' + k).value.trim(); if (v) b[k] = v; });
    const c = $('b_control').value.trim(), vs = $('b_variants').value.split(/\n/).map(x => x.trim()).filter(Boolean);
    if (c || vs.length) b.variants = ['Control' + (c ? ': ' + c : '')].concat(vs.map((v, i) => /:/.test(v) ? v : 'Variant ' + String.fromCharCode(66 + i) + ': ' + v)).join(' | ');
    return b;
  }
  function fillForm(b) {
    b = b || {}; FIELDS.forEach(k => { $('b_' + k).value = b[k] == null ? '' : (/_date$/.test(k) ? (TRA.toDate(b[k]) || '') : b[k]); });
    let c = b.control || '', vs = b.variants_list || '';
    if (b.variants && !b.control) { const parts = String(b.variants).split(/\s*[|;\n]\s*/).filter(Boolean); const rest = []; parts.forEach(p => { const i = p.indexOf(':'), name = i > 0 ? p.slice(0, i) : p; if (TRA.canonVariant(name) === 'control') c = i > 0 ? p.slice(i + 1).trim() : ''; else rest.push(p); }); vs = rest.join('\n'); }
    else if (b.variants && b.control) vs = b.variants;
    $('b_control').value = c; $('b_variants').value = vs;
  }
  const formHasContent = () => Object.keys(readForm()).length > 0;

  /* ----- files ----- */
  async function docxText(buf) { // minimal .docx reader: unzip word/document.xml and flatten to lines
    const u = new Uint8Array(buf), dv = new DataView(buf); let e = u.length - 22; while (e >= 0 && dv.getUint32(e, true) !== 0x06054b50) e--; if (e < 0) throw new Error('not a valid .docx file');
    const n = dv.getUint16(e + 10, true); let off = dv.getUint32(e + 16, true);
    for (let i = 0; i < n; i++) { const comp = dv.getUint16(off + 10, true), csize = dv.getUint32(off + 20, true), nl = dv.getUint16(off + 28, true), el = dv.getUint16(off + 30, true), cl = dv.getUint16(off + 32, true), lo = dv.getUint32(off + 42, true), name = new TextDecoder().decode(u.subarray(off + 46, off + 46 + nl));
      if (name === 'word/document.xml') { const lnl = dv.getUint16(lo + 26, true), lel = dv.getUint16(lo + 28, true), data = u.subarray(lo + 30 + lnl + lel, lo + 30 + lnl + lel + csize);
        const xml = comp === 0 ? new TextDecoder().decode(data) : await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text();
        const strip = x => x.replace(/<w:tab\/>/g, ' ').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'");
        return xml.replace(/<w:tr[ >][\s\S]*?<\/w:tr>/g, row => '<w:p>' + (row.match(/<w:tc[ >][\s\S]*?<\/w:tc>/g) || []).map(c => strip(c.replace(/<\/w:p>/g, ' ')).trim()).join(': ') + '</w:p>').split(/<\/w:p>/).map(strip).map(x => x.trim()).filter(Boolean).join('\n'); }
      off += 46 + nl + el + cl; }
    throw new Error('no document text found in .docx');
  }
  async function handleFiles(files) {
    let tables = null, name = '', briefText = null, briefName = '';
    track('file_uploaded', { tra_file_types: files.map(f => (f.name.split('.').pop() || '').toLowerCase()).join(','), tra_file_count: files.length });
    try {
      for (const file of files) { const buf = await file.arrayBuffer(), ext = (file.name.split('.').pop() || '').toLowerCase();
        if (ext === 'csv' || ext === 'tsv') { let t = new TextDecoder().decode(buf).replace(/^\uFEFF/, ''); if (ext === 'tsv') t = t.split('\n').map(l => l.split('\t').map(c => /[",]/.test(c) ? '"' + c.replace(/"/g, '""') + '"' : c).join(',')).join('\n'); const rows = TRA.parseCsv(t); const hdr = (rows[0] || []).map(x => String(x || '').toLowerCase()); if (hdr.some(h => /hypothesis|objective/.test(h)) && tables) tables.push({ name: file.name, rows }); else if (hdr.some(h => /hypothesis|objective/.test(h))) { tables = (tables || []).concat([{ name: file.name, rows }]); } else { tables = (tables || []).concat([{ name: file.name, rows }]); name = name || file.name; } }
        else if (['xlsx', 'xls', 'xlsm', 'ods'].includes(ext)) { const wb = XLSX.read(buf, { type: 'array' }); tables = (tables || []).concat(wb.SheetNames.map(n => ({ name: n, rows: XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1, raw: true, defval: null }) }))); name = name || file.name; }
        else if (ext === 'docx') { briefText = await docxText(buf); briefName = file.name; }
        else if (['txt', 'md'].includes(ext)) { briefText = new TextDecoder().decode(buf); briefName = file.name; }
        else throw new Error('"' + file.name + '" is not a supported type. Results: XLSX, XLS or CSV. Brief: DOCX or TXT, or use the form.'); }
    } catch (e) { $('status').textContent = 'Could not read: ' + e.message; return; }
    let pending = null;
    if (briefText != null) { const b = TRA.parseBriefText(briefText); if (b) { $('briefForm').open = true; fillForm(b); pending = readForm(); $('briefNote').textContent = 'Brief read from ' + briefName + ' (' + Object.keys(b).length + ' fields).'; } else $('briefNote').textContent = 'No "Key: value" lines found in ' + briefName + '.'; }
    if (tables) load(tables, name, pending || (formHasContent() && state.formDirty ? readForm() : null));
    else if (pending && state.sel) applyBrief();
    else if (!tables && briefText == null) $('status').textContent = 'No file chosen.';
  }
  function load(tables, name, pendingBrief) {
    state.tables = tables; state.name = name; state.overrides = {}; state.ai = {}; state.sel = null; state.pending = pendingBrief || null; state.formDirty = false; run(true);
  }
  function run(fresh) {
    const t0 = performance.now();
    try {
      const ing = TRA.ingest(state.tables, ''); const ml = parseFloat($('minlift').value);
      if (state.pending && ing.tests.length === 1) { state.overrides[ing.tests[0].test_id] = state.pending; } state.pending = null;
      state.facts = ing.tests.map(t => { const o = state.overrides[t.test_id]; const test = o ? Object.assign({}, t, { brief: Object.assign({}, t.brief || {}, o) }) : t; return TRA.analyze(test, ing.notes, { minLift: ml >= 0 ? ml / 100 : 0.02 }); });
      $('status').textContent = state.name + ': ' + state.facts.length + ' experiment(s), ' + state.facts.reduce((s, f) => s + f.nRaw, 0).toLocaleString() + ' rows, analysed in ' + Math.round(performance.now() - t0) + ' ms.';
      if (fresh) track('analysis_complete', { tra_experiments: state.facts.length, tra_rows: state.facts.reduce((s, f) => s + f.nRaw, 0), tra_ms: Math.round(performance.now() - t0) });
      $('testsCard').classList.remove('hide'); select(state.sel && state.facts.some(f => f.test_id === state.sel) ? state.sel : state.facts[0].test_id);
    } catch (e) { $('status').textContent = 'Could not analyse this file: ' + e.message; track('analysis_error', { tra_error: String(e.message).slice(0, 80) }); }
  }
  function applyBrief() {
    if (!state.tables) { state.formDirty = true; $('briefNote').textContent = 'Brief saved. It will be applied when you load a results file with one experiment.'; return; }
    const b = readForm(); state.overrides[state.sel] = b; delete state.ai[state.sel]; state.animated = null; run();
    $('briefNote').textContent = 'Brief applied to ' + state.sel + ' and the report was rebuilt.';
  }
  function renderTests() {
    $('tests').innerHTML = state.facts.map(f => { const c = f.flags.filter(x => x.severity === 'critical').length, w = f.flags.filter(x => x.severity === 'warning').length;
      return '<div class="test' + (f.test_id === state.sel ? ' sel' : '') + '" data-id="' + esc(f.test_id) + '"><small>' + esc(f.test_id) + '</small><b>' + esc(f.brief.test_name || 'Untitled test') + '</b><small>' + f.variants.length + ' variants, ' + (f.nDays || '?') + ' days</small><br><span class="badge ' + TONE[f.decision] + '">' + TRA.DECISION_TEXT[f.decision] + '</span> ' + (c ? '<span class="badge bad">' + c + ' critical data flags</span>' : (w ? '<span class="badge warn">' + w + ' cautions</span>' : '<span class="badge good">data clean</span>')) + '</div>'; }).join('');
    $('tests').querySelectorAll('.test').forEach(el => el.onclick = () => select(el.dataset.id));
  }
  function narrativeFor(f) { return state.ai[f.test_id] && state.ai[f.test_id].result ? state.ai[f.test_id].result : f.narrative; }
  function select(id) {
    state.sel = id; const f = state.facts.find(x => x.test_id === id); renderTests(); $('traceCard').classList.remove('hide'); $('reportWrap').classList.remove('hide'); fillForm(f.brief); $('briefFor').textContent = 'Showing the brief for ' + id + (f.briefMissing ? ' (none supplied, fill it in below)' : '') + '.'; render(f);
    if (state.aiEnabled && !state.ai[id]) { state.ai[id] = { pending: true }; render(f); askAI(f).then(res => { state.ai[id] = res; if (state.sel === id) render(state.facts.find(x => x.test_id === id)); }); }
  }
  function askAI(f) {
    return fetch(FN, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ facts: f.llmFacts }) }).then(r => r.json()).then(j => {
      if (!j || !j.narrative) return { error: (j && j.error) || 'no response' };
      if (j.model) { state.aiModel = j.model; aiNote(); } const v = TRA.verifyNarrative(j.narrative, f); track('ai_narrative_checked', { tra_sections_passed: v.accepted }); return { result: v.accepted ? v : null, checks: v.checks, accepted: v.accepted, model: j.model };
    }).catch(e => ({ error: e.message }));
  }
  function render(f) {
    const ai = state.ai[f.test_id], crit = f.flags.filter(x => x.severity === 'critical').length, warn = f.flags.filter(x => x.severity === 'warning').length;
    const steps = [['ok', 'Ingest', f.nRaw + ' rows, ' + f.variants.length + ' variants' + (f.briefMissing ? ', no brief' : ', brief matched')], [crit ? 'alert' : 'ok', 'Audit data', crit + ' critical, ' + warn + ' warnings'], ['ok', 'Compute stats', f.comps.length + ' comparison(s), ' + f.comps.reduce((s, c) => s + c.secondary.length + c.segments.length, 0) + ' supporting tests'], [crit ? 'alert' : 'ok', 'Decide by rules', TRA.DECISION_TEXT[f.decision]],
      !state.aiEnabled ? ['', 'Narrate', 'Rules (AI off)'] : (!ai || ai.pending ? ['run', 'Narrate', 'AI drafting...'] : (ai.error ? ['alert', 'Narrate', 'AI unavailable, rules used: ' + String(ai.error).slice(0, 140)] : ['ok', 'Narrate', 'AI draft received'])),
      !state.aiEnabled ? ['', 'Verify numbers', 'Not needed'] : (!ai || ai.pending ? ['run', 'Verify numbers', 'Waiting'] : (ai.error ? ['', 'Verify numbers', 'Skipped'] : [ai.accepted === 4 ? 'ok' : 'alert', 'Verify numbers', ai.accepted + ' of 4 sections passed' + (ai.accepted < 4 ? '. Rejected: ' + ai.checks.filter(c => !c.accepted).map(c => c.section.replace(/_/g, ' ') + ' (' + c.reason + ')').join('; ').slice(0, 260) + '. Rule-written text used instead.' : '')])), ['ok', 'Publish', 'DOCX ready']];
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
  window.__makeDocx = id => makeDocx(state.facts.find(x => x.test_id === id)); window.__handleFiles = handleFiles; // used by automated checks

  /* ----- wiring ----- */
  $('dl').onclick = () => download(state.facts.find(x => x.test_id === state.sel));
  $('dlAll').onclick = async () => { for (const f of state.facts) { await download(f); await new Promise(r => setTimeout(r, 400)); } };
  $('dlPdf').onclick = () => window.print();
  const sheets = buf => { const wb = XLSX.read(buf, { type: 'array' }); return wb.SheetNames.map(n => ({ name: n, rows: XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1, raw: true, defval: null }) })); };
  $('sample').onclick = () => { $('status').textContent = 'Loading sample...'; fetch('sample/hackathon_raw_test_data.xlsx').then(r => r.arrayBuffer()).then(buf => load(sheets(buf), 'Hackathon sample workbook', null)); };
  $('trap').onclick = () => Promise.all([fetch('sample/trap_results.csv').then(r => r.text()), fetch('sample/trap_brief.txt').then(r => r.text())]).then(([csv, brief]) => { const b = TRA.parseBriefText(brief); fillForm(b); load([{ name: 'trap_results.csv', rows: TRA.parseCsv(csv) }], 'Trap dataset (synthetic)', readForm()); });
  const drop = $('drop'), file = $('file'); drop.onclick = () => file.click(); file.onchange = () => { if (file.files.length) handleFiles([...file.files]); file.value = ''; };
  drop.ondragover = e => { e.preventDefault(); drop.classList.add('over'); }; drop.ondragleave = () => drop.classList.remove('over');
  drop.ondrop = e => { e.preventDefault(); drop.classList.remove('over'); if (e.dataTransfer.files.length) handleFiles([...e.dataTransfer.files]); };
  $('briefFile').onchange = () => { if ($('briefFile').files.length) handleFiles([...$('briefFile').files]); $('briefFile').value = ''; };
  $('briefUpload').onclick = () => $('briefFile').click();
  $('applyBrief').onclick = applyBrief;
  $('clearBrief').onclick = () => { fillForm({}); $('briefNote').textContent = 'Form cleared. Tap Apply to rebuild without these fields.'; };
  document.querySelectorAll('[data-preset]').forEach(el => el.onclick = () => { $('briefForm').open = true; fillForm(PRESETS[el.dataset.preset]); state.formDirty = true; if (state.tables && state.sel) applyBrief(); else $('briefNote').textContent = 'Example brief filled in. Dates are left blank and are taken from the data. Load a results file to use it.'; });
  document.querySelectorAll('#briefForm input, #briefForm textarea').forEach(el => el.addEventListener('input', () => { state.formDirty = true; }));
  $('minlift').onchange = () => { if (state.tables) { state.ai = {}; run(); } };
  const selDecision = () => { const f = state.facts.find(x => x.test_id === state.sel); return f ? { tra_decision: TRA.DECISION_TEXT[f.decision], tra_critical_flags: f.critical } : {}; };
  $('sample').addEventListener('click', () => track('sample_loaded'));
  $('trap').addEventListener('click', () => track('trap_loaded'));
  $('dl').addEventListener('click', () => track('report_downloaded', selDecision()));
  $('dlAll').addEventListener('click', () => track('all_reports_downloaded', { tra_experiments: state.facts.length }));
  $('dlPdf').addEventListener('click', () => track('report_printed', selDecision()));
  $('applyBrief').addEventListener('click', () => track('brief_applied'));
  $('briefUpload').addEventListener('click', () => track('brief_upload_opened'));
  $('tests').addEventListener('click', e => { if (e.target.closest('.test')) track('experiment_selected', selDecision()); });
  document.querySelectorAll('[data-preset]').forEach(el => el.addEventListener('click', () => track('example_brief_used', { tra_preset: el.dataset.preset })));
  document.querySelectorAll('[data-tab]').forEach(el => el.addEventListener('click', () => track('tab_opened', { tra_tab: el.dataset.tab })));
  document.querySelectorAll('#tabSubmit a[download]').forEach(el => el.addEventListener('click', () => track('sample_report_downloaded', { tra_report: el.getAttribute('href').split('/').pop() })));
  document.querySelectorAll('[data-tab]').forEach(el => el.onclick = () => { document.querySelectorAll('[data-tab]').forEach(x => x.classList.toggle('on', x === el)); $('tabAgent').classList.toggle('hide', el.dataset.tab !== 'agent'); $('tabSubmit').classList.toggle('hide', el.dataset.tab !== 'submit'); window.scrollTo(0, 0); });
})();
