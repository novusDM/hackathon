/* Test Reporting Agent: deterministic analysis engine.
   Pure JavaScript, no dependencies. Runs identically in the browser and in Node.
   Every number in a report is produced here. The language model never computes anything. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.TRA = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const VERSION = '1.0.0';

  /* ---------- math ---------- */
  function normCdf(x) {
    const z = Math.abs(x); let c;
    if (z > 37) c = 0;
    else {
      const e = Math.exp(-z * z / 2);
      if (z < 7.07106781186547) {
        let n = 3.52624965998911e-02 * z + 0.700383064443688; n = n * z + 6.37396220353165; n = n * z + 33.912866078383;
        n = n * z + 112.079291497871; n = n * z + 221.213596169931; n = n * z + 220.206867912376;
        let d = 8.83883476483184e-02 * z + 1.75566716318264; d = d * z + 16.064177579207; d = d * z + 86.7807322029461;
        d = d * z + 296.564248779674; d = d * z + 637.333633378831; d = d * z + 793.826512519948; d = d * z + 440.413735824752;
        c = e * n / d;
      } else { let b = z + 0.65; b = z + 4 / b; b = z + 3 / b; b = z + 2 / b; b = z + 1 / b; c = e / b / 2.506628274631; }
    }
    return x > 0 ? 1 - c : c;
  }
  function normInv(p) {
    if (p <= 0) return -Infinity; if (p >= 1) return Infinity;
    const a = [-3.969683028665376e+01, 2.209460984245205e+02, -2.759285104469687e+02, 1.383577518672690e+02, -3.066479806614716e+01, 2.506628277459239e+00];
    const b = [-5.447609879822406e+01, 1.615858368580409e+02, -1.556989798598866e+02, 6.680131188771972e+01, -1.328068155288572e+01];
    const c = [-7.784894002430293e-03, -3.223964580411365e-01, -2.400758277161838e+00, -2.549732539343734e+00, 4.374664141464968e+00, 2.938163982698783e+00];
    const d = [7.784695709041462e-03, 3.224671290700398e-01, 2.445134137142996e+00, 3.754408661907416e+00];
    let x, q, r;
    if (p < 0.02425) { q = Math.sqrt(-2 * Math.log(p)); x = (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1); }
    else if (p <= 1 - 0.02425) { q = p - 0.5; r = q * q; x = (((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q / (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1); }
    else { q = Math.sqrt(-2 * Math.log(1 - p)); x = -(((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1); }
    for (let i = 0; i < 2; i++) { // Newton refinement
      const e = normCdf(x) - p; const u = e * Math.sqrt(2 * Math.PI) * Math.exp(x * x / 2); x = x - u / (1 + x * u / 2);
    }
    return x;
  }
  function lgamma(x) {
    const g = [76.18009172947146, -86.50532032941677, 24.01409824083091, -1.231739572450155, 0.1208650973866179e-2, -0.5395239384953e-5];
    let y = x, t = x + 5.5; t -= (x + 0.5) * Math.log(t); let s = 1.000000000190015;
    for (let j = 0; j < 6; j++) s += g[j] / ++y;
    return -t + Math.log(2.5066282746310005 * s / x);
  }
  function betacf(a, b, x) {
    const FPMIN = 1e-300; let qab = a + b, qap = a + 1, qam = a - 1, c = 1, d = 1 - qab * x / qap;
    if (Math.abs(d) < FPMIN) d = FPMIN; d = 1 / d; let h = d;
    for (let m = 1; m <= 400; m++) {
      const m2 = 2 * m; let aa = m * (b - m) * x / ((qam + m2) * (a + m2));
      d = 1 + aa * d; if (Math.abs(d) < FPMIN) d = FPMIN; c = 1 + aa / c; if (Math.abs(c) < FPMIN) c = FPMIN; d = 1 / d; h *= d * c;
      aa = -(a + m) * (qab + m) * x / ((a + m2) * (qap + m2));
      d = 1 + aa * d; if (Math.abs(d) < FPMIN) d = FPMIN; c = 1 + aa / c; if (Math.abs(c) < FPMIN) c = FPMIN; d = 1 / d;
      const del = d * c; h *= del; if (Math.abs(del - 1) < 1e-15) break;
    }
    return h;
  }
  function betai(a, b, x) {
    if (x <= 0) return 0; if (x >= 1) return 1;
    const bt = Math.exp(lgamma(a + b) - lgamma(a) - lgamma(b) + a * Math.log(x) + b * Math.log(1 - x));
    return x < (a + 1) / (a + b + 2) ? bt * betacf(a, b, x) / a : 1 - bt * betacf(b, a, 1 - x) / b;
  }
  function gammq(a, x) { // upper regularized incomplete gamma
    if (x <= 0) return 1;
    if (x < a + 1) { let ap = a, sum = 1 / a, del = sum; for (let n = 0; n < 1000; n++) { ap++; del *= x / ap; sum += del; if (Math.abs(del) < Math.abs(sum) * 1e-15) break; } return 1 - sum * Math.exp(-x + a * Math.log(x) - lgamma(a)); }
    const FPMIN = 1e-300; let b = x + 1 - a, c = 1 / FPMIN, d = 1 / b, h = d;
    for (let i = 1; i < 1000; i++) { const an = -i * (i - a); b += 2; d = an * d + b; if (Math.abs(d) < FPMIN) d = FPMIN; c = b + an / c; if (Math.abs(c) < FPMIN) c = FPMIN; d = 1 / d; const del = d * c; h *= del; if (Math.abs(del - 1) < 1e-15) break; }
    return Math.exp(-x + a * Math.log(x) - lgamma(a)) * h;
  }
  const chi2Sf = (x, df) => gammq(df / 2, x / 2);
  const tTwoSidedP = (t, df) => betai(df / 2, 0.5, df / (df + t * t));
  function tCrit(alpha, df) { let lo = 0, hi = 1000; for (let i = 0; i < 200; i++) { const m = (lo + hi) / 2; if (tTwoSidedP(m, df) > alpha) lo = m; else hi = m; } return (lo + hi) / 2; }

  /* ---------- statistical tests ---------- */
  // Two-proportion z-test (pooled SE for the test, unpooled SE for the interval). a = control, b = variant.
  function propTest(xa, na, xb, nb, alpha) {
    if (!(na > 0) || !(nb > 0)) return null;
    const pa = xa / na, pb = xb / nb, diff = pb - pa, pp = (xa + xb) / (na + nb);
    const sePool = Math.sqrt(pp * (1 - pp) * (1 / na + 1 / nb));
    const seUn = Math.sqrt(pa * (1 - pa) / na + pb * (1 - pb) / nb);
    const z = sePool > 0 ? diff / sePool : 0, p = 2 * (1 - normCdf(Math.abs(z))), zc = normInv(1 - alpha / 2);
    const lift = pa > 0 ? pb / pa - 1 : null; let liftLo = null, liftHi = null;
    if (xa > 0 && xb > 0) { const sl = Math.sqrt((1 - pa) / xa + (1 - pb) / xb); liftLo = Math.exp(Math.log(pb / pa) - zc * sl) - 1; liftHi = Math.exp(Math.log(pb / pa) + zc * sl) - 1; }
    return { method: 'Two-proportion z-test (two-sided, pooled SE)', pa, pb, diff, diffLo: diff - zc * seUn, diffHi: diff + zc * seUn, lift, liftLo, liftHi, z, p, confidence: 1 - p, significant: p < alpha };
  }
  // Paired t-test on daily values (used where visitor-level variance is not in the data).
  function pairedT(a, b, alpha) {
    const n = Math.min(a.length, b.length); if (n < 3) return null;
    const d = []; for (let i = 0; i < n; i++) d.push(b[i] - a[i]);
    const mean = d.reduce((s, v) => s + v, 0) / n, sd = Math.sqrt(d.reduce((s, v) => s + (v - mean) * (v - mean), 0) / (n - 1)), se = sd / Math.sqrt(n);
    if (!(se > 0)) return null;
    const t = mean / se, df = n - 1, p = tTwoSidedP(t, df), tc = tCrit(alpha, df);
    return { method: 'Paired t-test on period values (n = ' + n + ')', n, mean, lo: mean - tc * se, hi: mean + tc * se, t, df, p, confidence: 1 - p, significant: p < alpha };
  }
  function srmTest(counts, ratios) {
    const tot = counts.reduce((s, v) => s + v, 0), rs = ratios.reduce((s, v) => s + v, 0); let chi = 0;
    const expected = ratios.map(r => tot * r / rs);
    counts.forEach((c, i) => { chi += (c - expected[i]) * (c - expected[i]) / expected[i]; });
    return { chi2: chi, df: counts.length - 1, p: chi2Sf(chi, counts.length - 1), expected };
  }
  function holm(ps) {
    const idx = ps.map((p, i) => [p, i]).sort((x, y) => x[0] - y[0]), m = ps.length, out = new Array(m); let run = 0;
    idx.forEach(([p, i], k) => { run = Math.max(run, Math.min(1, (m - k) * p)); out[i] = run; });
    return out;
  }
  function powerInfo(pa, pb, na, nb, alpha) {
    const za = normInv(1 - alpha / 2), zb = normInv(0.8), d = Math.abs(pb - pa);
    const se = Math.sqrt(pa * (1 - pa) / na + pb * (1 - pb) / nb);
    const power = se > 0 ? normCdf(d / se - za) + normCdf(-d / se - za) : null;
    const mdeAbs = (za + zb) * Math.sqrt(pa * (1 - pa) * (1 / na + 1 / nb));
    const pbar = (pa + pb) / 2;
    const nReq = d > 0 ? Math.ceil(Math.pow(za * Math.sqrt(2 * pbar * (1 - pbar)) + zb * Math.sqrt(pa * (1 - pa) + pb * (1 - pb)), 2) / (d * d)) : null;
    return { power, mdeAbs, mdeRel: pa > 0 ? mdeAbs / pa : null, nReqPerArm: nReq };
  }

  /* ---------- formatting ---------- */
  const F = {
    int: v => v == null || isNaN(v) ? 'n/a' : Math.round(v).toLocaleString('en-US'),
    pct: (v, d) => v == null || isNaN(v) ? 'n/a' : (v * 100).toFixed(d == null ? 2 : d) + '%',
    spct: (v, d) => v == null || isNaN(v) ? 'n/a' : (v >= 0 ? '+' : '') + (v * 100).toFixed(d == null ? 2 : d) + '%',
    pp: v => v == null || isNaN(v) ? 'n/a' : (v >= 0 ? '+' : '') + (v * 100).toFixed(2) + ' pp',
    usd: (v, d) => v == null || isNaN(v) ? 'n/a' : (v < 0 ? '-' : '') + '$' + Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: d == null ? 2 : d, maximumFractionDigits: d == null ? 2 : d }),
    susd: (v, d) => v == null || isNaN(v) ? 'n/a' : (v >= 0 ? '+' : '-') + '$' + Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: d == null ? 2 : d, maximumFractionDigits: d == null ? 2 : d }),
    p: v => v == null || isNaN(v) ? 'n/a' : (v < 0.0001 ? '<0.0001' : v.toFixed(4)),
    conf: v => v == null || isNaN(v) ? 'n/a' : (v > 0.9999 ? '>99.99%' : (v * 100).toFixed(2) + '%'),
    num: (v, d) => v == null || isNaN(v) ? 'n/a' : v.toLocaleString('en-US', { minimumFractionDigits: d == null ? 1 : d, maximumFractionDigits: d == null ? 1 : d }),
    snum: (v, d) => v == null || isNaN(v) ? 'n/a' : (v >= 0 ? '+' : '') + F.num(v, d)
  };

  /* ---------- ingestion ---------- */
  const ALIAS = {
    test_id: ['test_id', 'experiment_id', 'experiment', 'test', 'exp_id', 'experiment_name'], date: ['date', 'day', 'week', 'week_start', 'week_starting', 'week_commencing', 'period', 'report_date'],
    variant: ['variant', 'variation', 'group', 'arm', 'variant_name', 'variation_name', 'test_group', 'cell', 'experience', 'treatment'], device: ['device', 'device_type', 'device_category'],
    visitors: ['visitors', 'users', 'sessions', 'visits', 'unique_visitors', 'unique_users', 'traffic', 'sample_size', 'participants', 'exposures', 'total_visitors', 'total_users'], add_to_cart: ['add_to_cart', 'add_to_carts', 'atc', 'adds_to_cart'],
    conversions: ['conversions', 'orders', 'purchases', 'signups', 'sign_ups', 'transactions', 'converted', 'conversion_count', 'goals', 'goal_completions', 'completions', 'leads', 'total_conversions'], revenue: ['revenue_usd', 'revenue', 'sales', 'revenue_', 'total_revenue', 'gross_revenue'], rate: ['conv_rate', 'conversion_rate', 'cvr', 'cr', 'conv_rate_'],
    bounces: ['bounces', 'bounce_count', 'bounced'], session_seconds: ['total_session_seconds', 'session_seconds', 'total_session_time']
  };
  const BRIEF_ALIAS = {
    test_id: ['test_id', 'experiment_id', 'id'], test_name: ['test_name', 'name', 'experiment_name', 'title'], objective: ['objective', 'goal'], hypothesis: ['hypothesis'],
    audience: ['audience', 'target_audience', 'segment'], test_type: ['test_type', 'type'], variants: ['variants', 'variant_descriptions'], planned_split: ['planned_split', 'traffic_allocation', 'split', 'traffic_split'],
    start_date: ['start_date', 'start'], end_date: ['end_date', 'end'], primary_metric: ['primary_metric'], secondary_metrics: ['secondary_metrics'], confidence_level: ['confidence_level', 'confidence'], min_lift: ['minimum_practical_lift', 'min_practical_lift', 'min_lift', 'minimum_lift', 'practical_threshold'], notes: ['notes', 'key_details', 'details'], platform: ['platform', 'testing_platform', 'tool'], device_scope: ['device', 'devices', 'device_scope'], region: ['region', 'regions', 'market', 'geo', 'geography']
  };
  const normKey = s => String(s == null ? '' : s).trim().toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
  function mapCols(header, alias) { const m = {}; const keys = header.map(normKey); for (const k in alias) { const i = keys.findIndex(h => alias[k].includes(h)); if (i >= 0) m[k] = i; } return m; }
  function toDate(v) {
    if (v == null || v === '') return null;
    if (typeof v === 'number') { const d = new Date(Math.round((v - 25569) * 86400000)); return isNaN(d) ? null : d.toISOString().slice(0, 10); }
    if (v instanceof Date) return isNaN(v) ? null : v.getFullYear() + '-' + String(v.getMonth() + 1).padStart(2, '0') + '-' + String(v.getDate()).padStart(2, '0');
    const s = String(v).trim(); const m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/); if (m) return m[1] + '-' + m[2].padStart(2, '0') + '-' + m[3].padStart(2, '0');
    const u = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/); if (u) { const mdy = +u[1] <= 12; return u[3] + '-' + (mdy ? u[1] : u[2]).padStart(2, '0') + '-' + (mdy ? u[2] : u[1]).padStart(2, '0'); }
    const d = new Date(s); return isNaN(d) ? null : toDate(d);
  }
  function toNum(v) { if (v == null) return null; if (typeof v === 'number') return isNaN(v) ? null : v; let s = String(v).replace(/[$,\s\u00a3\u20ac]/g, ''); if (s === '' || /^(na|n\/a|null|nan|none|-|--)$/i.test(s)) return null; const pct = /%$/.test(s); if (pct) s = s.slice(0, -1); const n = Number(s); return isNaN(n) ? NaN : (pct ? n / 100 : n); }
  function parseCsv(text) {
    text = String(text).replace(/^\uFEFF/, ''); const first = text.split(/\r?\n/).find(l => l.trim()) || ''; const cnt = d => first.split(d).length - 1; const D = [',', ';', '\t', '|'].sort((x, y) => cnt(y) - cnt(x))[0];
    const rows = []; let row = [], cur = '', q = false;
    for (let i = 0; i < text.length; i++) { const ch = text[i];
      if (q) { if (ch === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += ch; }
      else if (ch === '"') q = true; else if (ch === D) { row.push(cur); cur = ''; } else if (ch === '\n') { row.push(cur); rows.push(row); row = []; cur = ''; } else if (ch !== '\r') cur += ch; }
    if (cur !== '' || row.length) { row.push(cur); rows.push(row); }
    return rows.map(r => r.map(c => c === '' ? null : c));
  }
  function parseBriefText(text) {
    const b = {}; const lines = String(text || '').split(/\r?\n/);
    for (const ln of lines) { const m = ln.match(/^\s*[-*]?\s*([A-Za-z][A-Za-z _\/-]{1,40}?)\s*[:=]\s*(.+)$/); if (!m) continue; const k = normKey(m[1]); for (const key in BRIEF_ALIAS) if (BRIEF_ALIAS[key].includes(k) && b[key] == null) b[key] = m[2].trim(); }
    return Object.keys(b).length ? b : null;
  }
  const WIDE_METRIC = { visitors: 'visitors', users: 'visitors', sessions: 'visitors', visits: 'visitors', conversions: 'conversions', orders: 'conversions', purchases: 'conversions', signups: 'conversions', transactions: 'conversions', revenue: 'revenue', revenue_usd: 'revenue', sales: 'revenue', bounces: 'bounces', add_to_cart: 'add_to_cart' };
  function wideMap(header) { // e.g. control_visitors, control_conversions, variant_b_visitors ...
    const pre = {}; header.forEach((h, i) => { const k = normKey(h), m = k.match(/^(.+)_(visitors|users|sessions|visits|conversions|orders|purchases|signups|transactions|revenue_usd|revenue|sales|bounces|add_to_cart)$/); if (m && !/^(total|unique|gross|all)$/.test(m[1])) (pre[m[1]] = pre[m[1]] || {})[WIDE_METRIC[m[2]]] = i; });
    const ok = Object.keys(pre).filter(k => pre[k].visitors != null && pre[k].conversions != null); return ok.length >= 2 ? { pre, ok } : null;
  }
  const niceName = k => String(k).replace(/_/g, ' ').replace(/\b[a-z]/g, c => c.toUpperCase());
  function findHeader(aoa) {
    for (let i = 0; i < Math.min(aoa.length, 25); i++) { const dm = mapCols(aoa[i], ALIAS), bm = mapCols(aoa[i], BRIEF_ALIAS);
      if (dm.visitors != null && dm.variant != null && (dm.conversions != null || dm.rate != null)) return { i, kind: 'data', dm };
      const w = wideMap(aoa[i]); if (w) return { i, kind: 'wide', w, dm };
      if (bm.hypothesis != null || bm.objective != null || (bm.test_name != null && Object.keys(bm).length >= 3)) return { i, kind: 'brief', bm }; }
    return null;
  }
  // tables: [{name, rows: array of arrays}], briefText: optional free text brief
  function ingest(tables, briefText) {
    const notes = [], preFlags = {}; let briefs = [], rows = [];
    const found = tables.map(t => { const aoa = (t.rows || []).filter(r => r && r.some(c => c != null && c !== '')); return { t, aoa, h: findHeader(aoa) }; }).filter(x => x.h);
    const nData = found.filter(x => x.h.kind !== 'brief').length;
    if (!nData) throw new Error('No results table found. Expected columns for variant, visitors and conversions (for example: variant, visitors, conversions).');
    const pf = (id, f) => (preFlags[id] = preFlags[id] || []).push(f);
    for (const { t, aoa, h } of found) {
      let header = aoa[h.i], body = aoa.slice(h.i + 1), dm = h.dm;
      if (h.kind === 'brief') { const bm = h.bm; body.forEach(r => { const b = {}; for (const k in bm) { const v = r[bm[k]]; b[k] = v == null ? null : (/date/.test(k) ? toDate(v) : String(v).trim()); } if (bm.confidence_level != null && typeof r[bm.confidence_level] === 'number') b.confidence_level = String(r[bm.confidence_level] <= 1 ? r[bm.confidence_level] * 100 : r[bm.confidence_level]) + '%'; if (Object.values(b).some(v => v)) briefs.push(b); }); continue; }
      if (h.kind === 'wide') { // unpivot one-row-per-period, one-column-group-per-variant into long format
        const w = h.w, keep = ['test_id', 'date', 'device'].filter(k => dm[k] != null), nh = keep.concat(['variant', 'visitors', 'conversions', 'revenue', 'bounces', 'add_to_cart']), nb = [];
        body.forEach(r => w.ok.forEach(p => nb.push(keep.map(k => r[dm[k]]).concat([niceName(p), r[w.pre[p].visitors], r[w.pre[p].conversions], w.pre[p].revenue == null ? null : r[w.pre[p].revenue], w.pre[p].bounces == null ? null : r[w.pre[p].bounces], w.pre[p].add_to_cart == null ? null : r[w.pre[p].add_to_cart]]))));
        header = nh; body = nb; dm = mapCols(header, ALIAS); notes.push('"' + t.name + '" had one column group per variant (' + w.ok.map(niceName).join(', ') + ') and was reshaped to one row per variant.'); }
      const used = new Set(Object.values(dm)), dimCols = [], extra = [];
      if (dm.device != null) dimCols.push({ ci: dm.device, name: 'Device' });
      header.forEach((hh, ci) => { if (hh == null || used.has(ci)) return; const vals = body.map(r => r[ci]).filter(v => v != null && v !== ''); if (!vals.length) return; const strs = vals.filter(v => typeof v === 'string' && isNaN(Number(String(v).replace(/[$,%\s]/g, '')))), distinct = new Set(vals.map(v => String(v).trim().toLowerCase()));
        if (strs.length >= vals.length * 0.9 && distinct.size >= 2 && distinct.size <= 12) dimCols.push({ ci, name: niceName(normKey(hh)) }); else extra.push(String(hh)); });
      if (extra.length) notes.push('Columns not used by the analysis in "' + t.name + '": ' + extra.join(', ') + '.');
      ['date', 'add_to_cart', 'revenue', 'bounces', 'session_seconds'].forEach(k => { if (dm[k] == null) notes.push('No ' + k.replace(/_/g, ' ') + ' column in "' + t.name + '"; related metrics are not reported.'); });
      if (!dimCols.length) notes.push('No segment column (such as device) in "' + t.name + '"; segment analysis is not reported.');
      const tableId = dm.test_id == null ? (nData > 1 ? t.name : 'TEST-1') : null; let totals = 0, derived = 0; const rateBad = [], aggDrop = {}, idsHere = new Set();
      const aggVals = dimCols.map(d => { const vs = [...new Set(body.map(r => r[d.ci]).filter(v => v != null).map(v => String(v).trim()))]; return vs.length > 1 ? vs.filter(v => /^(all|total|overall|grand total|subtotal)( .*)?$/i.test(v)) : []; });
      body.forEach((r, i) => {
        const g = k => dm[k] == null ? null : r[dm[k]]; const vraw = g('variant') == null ? '' : String(g('variant')).trim();
        if (/^(grand\s*)?(sub)?totals?$|^overall$|^all( variants)?$|^sum$/i.test(vraw)) { totals++; return; }
        if (vraw === '' && g('visitors') == null) return;
        const id = tableId || String(g('test_id') == null ? '' : g('test_id')).trim() || 'TEST-1'; idsHere.add(id);
        const dims = {}; let isAgg = false; dimCols.forEach((d, di) => { const v = r[d.ci] == null ? '(blank)' : String(r[d.ci]).trim(); dims[d.name] = v; if (aggVals[di].includes(v)) { isAgg = true; (aggDrop[id] = aggDrop[id] || {})[d.name + ' = ' + v] = 1; } });
        if (isAgg) return;
        const visitors = toNum(g('visitors')); let conversions = toNum(g('conversions')), rate = toNum(g('rate')); if (rate != null && !isNaN(rate) && rate > 1) rate = rate / 100;
        if (dm.conversions == null && rate != null && visitors != null) { conversions = Math.round(rate * visitors); derived++; }
        else if (rate != null && visitors > 0 && conversions != null && Math.abs(rate - conversions / visitors) > 0.0006) rateBad.push(t.name + ' row ' + (h.i + i + 2) + ': reported ' + F.pct(rate) + ', counts give ' + F.pct(conversions / visitors));
        rows.push({ src: t.name + ' row ' + (h.i + i + 2), test_id: id, date: toDate(g('date')), variant_raw: vraw, dims, device: dimCols.length ? dimCols.map(d => dims[d.name]).join(' / ') : 'All', visitors, add_to_cart: toNum(g('add_to_cart')), conversions, revenue: toNum(g('revenue')), bounces: toNum(g('bounces')), session_seconds: toNum(g('session_seconds')) });
      });
      if (totals) notes.push(totals + ' total or subtotal row(s) in "' + t.name + '" were ignored so that traffic is not counted twice.');
      for (const id in aggDrop) pf(id, { severity: 'warning', title: 'Roll-up rows mixed with detail rows', detail: 'Rows for ' + Object.keys(aggDrop[id]).join(', ') + ' appear alongside the individual segment rows. Counting both would double the traffic.', treatment: 'Roll-up rows excluded; segment-level rows used.' });
      if (derived) idsHere.forEach(id => pf(id, { severity: 'warning', title: 'Conversions derived from conversion rate', detail: 'The file has a conversion rate but no conversion count. Counts were reconstructed as rate x visitors and rounded, on ' + derived + ' row(s).', treatment: 'Derived counts used for all tests. Rounding of the reported rate limits precision.' }));
      if (rateBad.length) idsHere.forEach(id => pf(id, { severity: 'warning', title: 'Reported conversion rate does not match the counts', detail: rateBad.length + ' row(s) where the conversion rate column disagrees with conversions divided by visitors: ' + rateBad.slice(0, 6).join('; ') + (rateBad.length > 6 ? '; and more' : '') + '.', treatment: 'Counts used; the reported rate column was ignored.' }));
    }
    if (!rows.length) throw new Error('The results table has a header but no data rows.');
    const tb = parseBriefText(briefText);
    const ids = [...new Set(rows.map(r => r.test_id))];
    if (tb) { if (tb.start_date) tb.start_date = toDate(tb.start_date); if (tb.end_date) tb.end_date = toDate(tb.end_date); if (!tb.test_id) tb.test_id = ids.length === 1 ? ids[0] : null; if (tb.test_id) { const ex = briefs.find(b => b.test_id === tb.test_id) || {}; briefs = briefs.filter(b => b.test_id !== tb.test_id); briefs.push(Object.assign({}, ex, tb)); } }
    if (briefs.length === 1 && !briefs[0].test_id && ids.length === 1) briefs[0].test_id = ids[0];
    const matchBrief = id => briefs.find(b => b.test_id === id) || briefs.find(b => b.test_name && normKey(b.test_name) === normKey(id)) || null;
    const tests = ids.map(id => ({ test_id: id, brief: matchBrief(id), rows: rows.filter(r => r.test_id === id), preFlags: preFlags[id] || [] }));
    return { tests, notes };
  }

  /* ---------- analysis ---------- */
  function canonVariant(s) { let k = String(s || '').toLowerCase(); if (/\bcontrol\b|\bbaseline\b/.test(k)) return 'control'; k = k.replace(/\(.*?\)/g, '').replace(/[^a-z0-9]+/g, ''); k = k.replace(/^(variant|variation|var|group|arm|treatment)(?=.)/, ''); if (['control', 'a', 'baseline', 'original', 'ctrl', 'default'].includes(k)) return 'control'; return k; }
  function hash(str) { let h1 = 0x811c9dc5, h2 = 0x1000193; for (let i = 0; i < str.length; i++) { const c = str.charCodeAt(i); h1 = Math.imul(h1 ^ c, 16777619) >>> 0; h2 = Math.imul(h2 + c, 2654435761) >>> 0; } return (h1.toString(16).padStart(8, '0') + h2.toString(16).padStart(8, '0')); }
  const addDays = (iso, n) => { const d = new Date(iso + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
  const dayDiff = (a, b) => Math.round((new Date(b + 'T00:00:00Z') - new Date(a + 'T00:00:00Z')) / 86400000);

  function analyze(test, ingestNotes, opts) {
    opts = opts || {};
    const flags = (test.preFlags || []).slice(); const flag = (severity, title, detail, treatment) => flags.push({ severity, title, detail, treatment }); const cap = (arr, n) => arr.slice(0, n).join('; ') + (arr.length > n ? '; and ' + (arr.length - n) + ' more' : '');
    const b = Object.assign({}, test.brief || {}); const briefMissing = !test.brief;
    if (briefMissing) flag('warning', 'No test brief supplied', 'No brief was found for ' + test.test_id + '. Experiment metadata below is inferred from the data.', 'Variants, dates and split inferred from the results table; a 95% confidence level is assumed.');
    let alpha = 0.05; const cl = b.confidence_level ? parseFloat(String(b.confidence_level)) : NaN; if (cl > 50 && cl < 100) alpha = +(1 - cl / 100).toFixed(6); else if (cl > 0.5 && cl < 1) alpha = +(1 - cl).toFixed(6);
    const confLabel = (100 * (1 - alpha)).toFixed(0) + '%';
    let minLift = 0.02; const ml = b.min_lift != null ? parseFloat(String(b.min_lift)) : NaN; if (ml >= 0) minLift = String(b.min_lift).includes('%') || ml >= 1 ? ml / 100 : ml; else if (opts.minLift >= 0) minLift = opts.minLift;

    // variants from the brief
    let briefVariants = [];
    if (b.variants) briefVariants = String(b.variants).split(/\s*[|;\n]\s*/).filter(Boolean).map(s => { const i = s.indexOf(':'); return i > 0 ? { name: s.slice(0, i).trim(), desc: s.slice(i + 1).trim() } : { name: s.trim(), desc: '' }; });
    const byCanon = {}; briefVariants.forEach(v => { byCanon[canonVariant(v.name)] = v.name; });
    const rawLabels = {}; let unmapped = [];
    const rows = test.rows.map(r => { const c = canonVariant(r.variant_raw); let name = byCanon[c]; if (!name) { if (briefVariants.length) { if (!unmapped.includes(r.variant_raw)) unmapped.push(r.variant_raw); } name = c === 'control' ? (byCanon[c] = (briefVariants.length || /^(control|ctrl)$/i.test(r.variant_raw.trim()) ? 'Control' : (r.variant_raw.trim().length <= 2 ? 'Control (' + r.variant_raw.trim() + ')' : r.variant_raw.trim()))) : (byCanon[c] = (/^[a-z]$/.test(c) ? 'Variant ' + c.toUpperCase() : r.variant_raw.trim() || '(blank)')); } (rawLabels[name] = rawLabels[name] || {})[r.variant_raw] = (rawLabels[name][r.variant_raw] || 0) + 1; return Object.assign({}, r, { variant: name }); });
    if (unmapped.length) flag('critical', 'Variant labels not described in the brief', 'Labels found in the data with no matching variant in the brief: ' + unmapped.map(u => '"' + u + '"').join(', ') + '.', 'Kept as separate variants; confirm what they are before using the result.');
    for (const name in rawLabels) { const ls = Object.keys(rawLabels[name]); if (ls.length > 1) flag('warning', 'Inconsistent variant labels', '"' + name + '" appears under ' + ls.length + ' different labels: ' + ls.map(l => '"' + l + '" (' + rawLabels[name][l] + ' rows)').join(', ') + '.', 'Labels merged into "' + name + '" for analysis. Source data was not changed.'); }
    let variantNames = briefVariants.length ? briefVariants.map(v => v.name) : []; Object.keys(rawLabels).forEach(n => { if (!variantNames.includes(n)) variantNames.push(n); });
    const control = variantNames.find(n => canonVariant(n) === 'control') || variantNames[0];
    if (!variantNames.some(n => canonVariant(n) === 'control')) flag('warning', 'Control not identified', 'No variant is labelled as control.', '"' + control + '" was used as the baseline.');
    variantNames = [control].concat(variantNames.filter(n => n !== control));
    variantNames.forEach(n => { if (!rawLabels[n]) flag('critical', 'Variant has no data', '"' + n + '" is in the brief but has no rows in the results.', 'Variant excluded from the analysis.'); });
    const variants = variantNames.filter(n => rawLabels[n]); const treatments = variants.filter(n => n !== control);

    // row-level checks
    let work = rows.slice(); const nRaw = work.length;
    const seen = {}, dups = [], conflicts = [];
    work = work.filter(r => { const key = [r.date, r.variant, r.device].join('|'), val = [r.visitors, r.add_to_cart, r.conversions, r.revenue, r.bounces, r.session_seconds].join('|'); if (seen[key] === undefined) { seen[key] = val; return true; } if (seen[key] === val) { dups.push(r); return false; } conflicts.push(r); return true; });
    if (dups.length) flag('critical', 'Duplicate rows', dups.length + ' exact duplicate row(s): ' + cap(dups.map(r => [r.date, r.variant, r.device].filter(Boolean).join(' / ') + ' (' + r.src + ')'), 8) + '. Counting them would inflate ' + [...new Set(dups.map(r => r.variant))].join(', ') + ' by ' + F.int(dups.reduce((s, r) => s + (r.visitors || 0), 0)) + ' visitors and ' + F.int(dups.reduce((s, r) => s + (r.conversions || 0), 0)) + ' conversions.', 'Duplicates excluded from the analysis (first occurrence kept).');
    if (conflicts.length) flag('critical', 'Conflicting rows for the same period, variant and segment', conflicts.length + ' row(s) repeat a date / variant / device combination with different values: ' + cap(conflicts.map(r => [r.date, r.variant, r.device].filter(Boolean).join(' / ')), 8) + '.', 'All rows kept. It is not possible to tell which is correct.');
    const presentAll = new Set(work.map(r => [r.date, r.variant, r.device].join('|')));
    const bad = [];
    work = work.filter(r => { const why = [];
      ['visitors', 'add_to_cart', 'conversions', 'revenue', 'bounces', 'session_seconds'].forEach(k => { if (typeof r[k] === 'number' && isNaN(r[k])) why.push(k + ' is not a number'); else if (r[k] != null && r[k] < 0) why.push(k + ' is negative (' + r[k] + ')'); });
      if (r.visitors == null) why.push('visitors is blank'); if (r.conversions == null) why.push('conversions is blank');
      if (r.visitors != null && r.conversions != null && r.conversions > r.visitors) why.push('conversions (' + F.int(r.conversions) + ') exceed visitors (' + F.int(r.visitors) + ')');
      if (r.visitors != null && r.add_to_cart != null && r.add_to_cart > r.visitors) why.push('add-to-cart (' + F.int(r.add_to_cart) + ') exceeds visitors (' + F.int(r.visitors) + ')');
      if (r.visitors != null && r.bounces != null && r.bounces > r.visitors) why.push('bounces (' + F.int(r.bounces) + ') exceed visitors (' + F.int(r.visitors) + ')');
      if (r.date == null && test.rows.some(x => x.date)) why.push('date is missing or unreadable');
      if (why.length) { bad.push({ r, why }); return false; } return true; });
    if (bad.length) flag('critical', 'Impossible or invalid values', cap(bad.map(x => [x.r.date, x.r.variant, x.r.device].filter(Boolean).join(' / ') + ': ' + x.why.join(', ') + ' (' + x.r.src + ')'), 8) + '.', bad.length + ' row(s) excluded from the analysis. The correct values cannot be recovered from this file.');
    const hasDates = work.some(r => r.date);
    let start = b.start_date || null, end = b.end_date || null; const dataDates = [...new Set(work.map(r => r.date).filter(Boolean))].sort();
    if (hasDates) {
      if (!start) start = dataDates[0]; if (!end) end = dataDates[dataDates.length - 1];
      const out = work.filter(r => r.date < start || r.date > end);
      if (out.length) { flag('warning', 'Rows outside the test window', out.length + ' row(s) dated outside ' + start + ' to ' + end + ' (' + [...new Set(out.map(r => r.date))].join(', ') + ').', 'Rows outside the stated window excluded from the analysis.'); work = work.filter(r => r.date >= start && r.date <= end); }
    }
    // coverage
    const devices = [...new Set(work.map(r => r.device))].sort();
    let step = 1; if (dataDates.length >= 2) { let mg = Infinity; for (let i = 1; i < dataDates.length; i++) mg = Math.min(mg, dayDiff(dataDates[i - 1], dataDates[i])); if (mg >= 7 && dataDates.every(d => dayDiff(dataDates[0], d) % 7 === 0)) step = 7; else if (mg >= 28) step = mg; }
    const unit = step === 1 ? 'day' : (step === 7 ? 'week' : 'period');
    const expDates = []; if (hasDates) { if (step === 1) for (let d = start; d <= end; d = addDays(d, 1)) expDates.push(d); else if (step === 7) for (let d = dataDates.filter(x => x >= start)[0] || start; d <= end; d = addDays(d, 7)) expDates.push(d); else dataDates.filter(d => d >= start && d <= end).forEach(d => expDates.push(d)); }
    if (step > 1) flag('info', 'Data is ' + (step === 7 ? 'weekly' : 'by period') + ', not daily', 'Rows are one per ' + unit + ' (' + expDates.length + ' ' + unit + 's). Trend and variance-based tests use ' + unit + '-level values, which gives them less power than daily data.', 'None.');
    const present = presentAll;
    const missingDays = {}, missingCells = [];
    if (hasDates) variants.forEach(v => expDates.forEach(d => { const miss = devices.filter(dev => !present.has([d, v, dev].join('|'))); if (miss.length === devices.length) (missingDays[v] = missingDays[v] || []).push(d); else miss.forEach(dev => missingCells.push(d + ' / ' + v + ' / ' + dev)); }));
    const matchedDates = expDates.filter(d => variants.every(v => !(missingDays[v] || []).includes(d)));
    Object.keys(missingDays).forEach(v => flag('critical', step === 1 ? 'Missing days of data' : 'Missing periods of data', '"' + v + '" has no data on ' + missingDays[v].length + ' of ' + expDates.length + ' test ' + unit + 's: ' + cap(missingDays[v], 10) + '.', 'Nothing imputed. Totals compare unequal exposure periods, so a matched-periods comparison is also reported.'));
    if (missingCells.length) flag('warning', 'Missing segment rows', missingCells.length + ' date / variant / segment combination(s) have no row: ' + missingCells.slice(0, 12).join('; ') + (missingCells.length > 12 ? '; and more' : '') + '.', 'Nothing imputed.');
    const nDays = hasDates ? (step === 1 ? expDates.length : Math.max(expDates.length * step, dayDiff(start, end) + 1)) : null;
    if (hasDates && nDays < 14) flag('warning', 'Short test duration', 'The test ran for ' + nDays + ' days. Tests shorter than two full weeks may not capture weekly cycles or novelty effects.', 'None. Treat the result with caution.');
    else if (hasDates && nDays % 7 !== 0) flag('info', 'Test does not cover whole weeks', 'The test ran for ' + nDays + ' days, which is not a whole number of weeks, so weekdays are not equally represented.', 'None.');
    if (!hasDates) flag('info', 'No daily breakdown', 'Results are aggregated with no dates, so trend, novelty and daily-variance tests are not available.', 'Proportion metrics only.');

    // metric availability
    const colInfo = {}; ['add_to_cart', 'revenue', 'bounces', 'session_seconds'].forEach(k => { const n = work.filter(r => r[k] != null).length; colInfo[k] = { n, all: n === work.length, none: n === 0 }; });
    const label = { add_to_cart: 'Add-to-cart', revenue: 'Revenue', bounces: 'Bounces', session_seconds: 'Session time' };
    for (const k in colInfo) { const c = colInfo[k]; if (c.none) flag('info', label[k] + ' not available', 'The ' + label[k].toLowerCase() + ' column is blank or absent for every row of this test.', label[k] + ' metrics are not reported.'); else if (!c.all) { const miss = work.filter(r => r[k] == null); const by = [...new Set(miss.map(r => r.device))]; flag('warning', label[k] + ' partly missing', label[k] + ' is blank on ' + miss.length + ' of ' + work.length + ' rows (segments affected: ' + cap(by, 8) + ').', 'Metric computed only on rows where it is present; affected rows are left out of its denominator.'); } }

    // segment dimensions
    const dimNames = []; work.forEach(r => { for (const k in (r.dims || {})) if (!dimNames.includes(k)) dimNames.push(k); });
    const dimValues = {}; dimNames.forEach(d => { dimValues[d] = [...new Set(work.map(r => r.dims[d]))].sort(); });
    const byVD = {}; work.forEach(r => { const k = r.variant + '|' + r.date; (byVD[k] = byVD[k] || []).push(r); });
    // aggregation
    const sumBy = (list) => { const a = { visitors: 0, conversions: 0, add_to_cart: 0, atc_den: 0, revenue: 0, rev_den: 0, rev_conv: 0, bounces: 0, bnc_den: 0, session_seconds: 0, ses_den: 0, rows: list.length };
      list.forEach(r => { a.visitors += r.visitors; a.conversions += r.conversions; if (r.add_to_cart != null) { a.add_to_cart += r.add_to_cart; a.atc_den += r.visitors; } if (r.revenue != null) { a.revenue += r.revenue; a.rev_den += r.visitors; a.rev_conv += r.conversions; } if (r.bounces != null) { a.bounces += r.bounces; a.bnc_den += r.visitors; } if (r.session_seconds != null) { a.session_seconds += r.session_seconds; a.ses_den += r.visitors; } });
      a.cr = a.visitors ? a.conversions / a.visitors : null; a.atc = a.atc_den ? a.add_to_cart / a.atc_den : null; a.bounce = a.bnc_den ? a.bounces / a.bnc_den : null; a.rpv = a.rev_den ? a.revenue / a.rev_den : null; a.aov = a.rev_conv ? a.revenue / a.rev_conv : null; a.avg_session = a.ses_den ? a.session_seconds / a.ses_den : null; return a; };
    const agg = {}; variants.forEach(v => { agg[v] = sumBy(work.filter(r => r.variant === v)); });
    const asReceived = {}; variants.forEach(v => { const l = rows.filter(r => r.variant === v); asReceived[v] = { rows: l.length, visitors: l.reduce((s, r) => s + (r.visitors || 0), 0), conversions: l.reduce((s, r) => s + (r.conversions || 0), 0) }; });
    const C = agg[control];

    // sample ratio mismatch
    let ratios = b.planned_split ? String(b.planned_split).split(/[\/:\-,]/).map(s => parseFloat(s)).filter(x => x > 0) : [];
    let splitAssumed = false; if (ratios.length !== variants.length) { ratios = variants.map(() => 1); splitAssumed = true; }
    const srm = variants.length > 1 ? srmTest(variants.map(v => agg[v].visitors), ratios) : null;
    if (srm) { srm.planned = splitAssumed ? 'equal split (assumed)' : b.planned_split; srm.observed = variants.map(v => F.pct(agg[v].visitors / variants.reduce((s, x) => s + agg[x].visitors, 0), 1)).join(' / ');
      let srmMatched = '';
      if (hasDates && matchedDates.length && matchedDates.length < expDates.length) { const cnt = variants.map(v => work.filter(r => r.variant === v && matchedDates.includes(r.date)).reduce((s, r) => s + r.visitors, 0)); const m = srmTest(cnt, ratios); const tot = cnt.reduce((s, x) => s + x, 0); srm.matched = { p: m.p, observed: cnt.map(c => F.pct(c / tot, 1)).join(' / '), days: matchedDates.length }; srmMatched = ' Restricted to the ' + matchedDates.length + ' days on which every variant has data, the split is ' + srm.matched.observed + ' (p = ' + F.p(m.p) + '), so missing days ' + (m.p < 0.001 ? 'do not fully explain the mismatch.' : 'explain the mismatch.'); }
      if (srm.p < 0.001) flag('critical', 'Sample ratio mismatch', 'Planned split ' + srm.planned + ', observed ' + srm.observed + ' (' + variants.map(v => v + ' ' + F.int(agg[v].visitors)).join(', ') + '). Chi-square = ' + F.num(srm.chi2, 2) + ', p = ' + F.p(srm.p) + '. A mismatch this large means traffic was not split as designed, which can bias every metric.' + srmMatched, 'None possible. Find the cause before trusting the result.');
      else if (srm.p < 0.01) flag('warning', 'Possible sample ratio mismatch', 'Planned split ' + srm.planned + ', observed ' + srm.observed + '. Chi-square p = ' + F.p(srm.p) + '.', 'None. Monitor allocation.'); }

    // daily series
    const daily = {}; variants.forEach(v => { daily[v] = expDates.map(d => sumBy(byVD[v + '|' + d] || [])); });
    const pairDates = (v) => expDates.map((d, i) => i).filter(i => daily[control][i].visitors > 0 && daily[v][i].visitors > 0);

    // comparisons
    const comps = treatments.map(v => {
      const T = agg[v]; const primary = propTest(C.conversions, C.visitors, T.conversions, T.visitors, alpha);
      const pw = primary ? powerInfo(primary.pa, primary.pb, C.visitors, T.visitors, alpha) : null;
      const sec = []; const idx = pairDates(v);
      const addProp = (key, name, num, den, better) => { if (C[den] > 0 && T[den] > 0) { const t = propTest(C[num], C[den], T[num], T[den], alpha); sec.push({ key, name, better, kind: 'rate', control: t.pa, variant: t.pb, lift: t.lift, diff: t.diff, lo: t.diffLo, hi: t.diffHi, p: t.p, significant: t.significant, method: t.method, good: t.significant ? ((t.diff > 0) === (better === 'higher')) : null }); } };
      const addDaily = (key, name, field, den, better, kind) => { if (C[field] == null || T[field] == null) return; const ok = idx.filter(i => daily[control][i][field] != null && daily[v][i][field] != null); const t = pairedT(ok.map(i => daily[control][i][field]), ok.map(i => daily[v][i][field]), alpha); const diff = T[field] - C[field]; sec.push({ key, name, better, kind, control: C[field], variant: T[field], lift: C[field] ? T[field] / C[field] - 1 : null, diff, lo: t ? t.lo : null, hi: t ? t.hi : null, p: t ? t.p : null, significant: t ? t.significant : false, method: t ? t.method : 'Not tested (needs at least 3 matched days)', good: t && t.significant ? ((diff > 0) === (better === 'higher')) : null }); };
      addProp('atc', 'Add-to-cart rate', 'add_to_cart', 'atc_den', 'higher'); addProp('bounce', 'Bounce rate', 'bounces', 'bnc_den', 'lower');
      addDaily('rpv', 'Revenue per visitor', 'rpv', 'rev_den', 'higher', 'usd'); addDaily('aov', 'Average order value', 'aov', 'rev_conv', 'higher', 'usd'); addDaily('avg_session', 'Avg. session time (sec)', 'avg_session', 'ses_den', 'higher', 'sec');
      const segments = []; dimNames.forEach(dn => { if (dimValues[dn].length < 2) return; dimValues[dn].forEach(val => { const c = sumBy(work.filter(r => r.variant === control && r.dims[dn] === val)), t = sumBy(work.filter(r => r.variant === v && r.dims[dn] === val)); const pt = propTest(c.conversions, c.visitors, t.conversions, t.visitors, alpha); if (pt) segments.push(Object.assign({ dim: dn, device: val, nC: c.visitors, nT: t.visitors, xC: c.conversions, xT: t.conversions }, pt)); }); });
      let trend = null;
      if (idx.length >= 4) { const won = idx.filter(i => daily[v][i].cr > daily[control][i].cr).length; const h = Math.floor(idx.length / 2); const half = (ii) => { const c = ii.reduce((s, i) => ({ x: s.x + daily[control][i].conversions, n: s.n + daily[control][i].visitors }), { x: 0, n: 0 }), t = ii.reduce((s, i) => ({ x: s.x + daily[v][i].conversions, n: s.n + daily[v][i].visitors }), { x: 0, n: 0 }); return (t.x / t.n) / (c.x / c.n) - 1; }; trend = { days: idx.length, daysWon: won, firstHalfLift: half(idx.slice(0, h)), secondHalfLift: half(idx.slice(h)) }; }
      let matched = null;
      if (hasDates && matchedDates.length && matchedDates.length < expDates.length) { const c = sumBy(work.filter(r => r.variant === control && matchedDates.includes(r.date))), t = sumBy(work.filter(r => r.variant === v && matchedDates.includes(r.date))); matched = Object.assign({ days: matchedDates.length, nC: c.visitors, nT: t.visitors, xC: c.conversions, xT: t.conversions }, propTest(c.conversions, c.visitors, t.conversions, t.visitors, alpha)); }
      return { variant: v, primary, power: pw, secondary: sec, segments, trend, matched };
    });
    const adj = holm(comps.map(c => c.primary ? c.primary.p : 1)); comps.forEach((c, i) => { c.pAdj = adj[i]; c.sigAdj = adj[i] < alpha; });
    const multi = comps.length > 1;
    comps.forEach(c => { if (c.power && c.power.mdeRel > 0.10 && !c.sigAdj) flag('warning', 'Low statistical power', 'With ' + F.int(C.visitors) + ' control and ' + F.int(agg[c.variant].visitors) + ' ' + c.variant + ' visitors, the smallest lift this test could reliably detect (80% power, ' + confLabel + ' confidence) is about ' + F.pct(c.power.mdeRel, 1) + ' relative.', 'None. A non-significant result here does not show there is no effect.'); });

    // decision (rules, not the language model)
    const critical = flags.filter(f => f.severity === 'critical');
    const ranked = comps.slice().sort((x, y) => (y.primary ? y.primary.lift : -9) - (x.primary ? x.primary.lift : -9)); const best = ranked[0] || null;
    const winners = comps.filter(c => c.sigAdj && c.primary.lift > 0).sort((x, y) => y.primary.lift - x.primary.lift), losers = comps.filter(c => c.sigAdj && c.primary.lift < 0);
    let decision, rationale, focus = best;
    if (!comps.length || !best || !best.primary) { decision = 'INVESTIGATE'; rationale = 'There is no valid control versus variant comparison in the data.'; }
    else if (critical.length) { decision = 'INVESTIGATE'; rationale = critical.length + ' critical data-quality issue(s) (' + [...new Set(critical.map(f => f.title.toLowerCase()))].join(', ') + ') mean the measured result cannot be trusted as it stands.'; }
    else if (winners.length) { focus = winners[0]; const harm = focus.secondary.filter(s => s.good === false);
      if (focus.primary.lift < minLift) { decision = 'ITERATE'; rationale = focus.variant + ' is statistically ahead of ' + control + ', but its lift of ' + F.spct(focus.primary.lift) + ' is below the minimum practical lift of ' + F.pct(minLift, 1) + ', so the gain is too small to justify a rollout.'; }
      else if (harm.some(s => s.key === 'rpv')) { decision = 'ITERATE'; rationale = focus.variant + ' wins on conversion rate but significantly reduces revenue per visitor, so shipping it as is would trade revenue for conversions.'; }
      else { decision = 'IMPLEMENT'; rationale = focus.variant + ' beats ' + control + ' on the primary metric at the ' + confLabel + ' confidence level' + (multi ? ' after correcting for multiple comparisons' : '') + (harm.length ? ', with one secondary metric to monitor (' + harm.map(s => s.name.toLowerCase()).join(', ') + ')' : ', with no significant harm to secondary metrics') + '.'; } }
    else if (losers.length === comps.length) { focus = losers.slice().sort((x, y) => x.primary.lift - y.primary.lift)[0]; decision = 'ITERATE'; rationale = (comps.length > 1 ? 'Every variant performs' : focus.variant + ' performs') + ' significantly worse than ' + control + ' on the primary metric. Keep ' + control + ' and rework the hypothesis.'; }
    else if (best.primary.lift > 0 && best.power.power < 0.8) { decision = 'RETEST'; rationale = best.variant + ' is ahead of ' + control + ' but the difference is not statistically significant, and the test had only ' + F.pct(best.power.power, 0) + ' power to detect a lift of the size observed.'; }
    else { decision = 'ITERATE'; rationale = 'No variant shows a statistically significant improvement over ' + control + ' on the primary metric. Keep ' + control + ' and test a stronger change.'; }

    // decision trace: the checks that determined the recommendation
    const trace = [], tr = (check, result, detail) => trace.push({ check, result, detail });
    if (focus && focus.primary) { const fp = focus.primary, harm = focus.secondary.filter(s => s.good === false), srmBad = srm && srm.p < 0.001;
      tr('Data quality gate', critical.length ? 'FAIL' : 'PASS', critical.length ? critical.length + ' critical issue(s): ' + [...new Set(critical.map(f => f.title.toLowerCase()))].join(', ') : 'No critical issues');
      tr('Traffic split as designed', srm ? (srmBad ? 'FAIL' : 'PASS') : 'N/A', srm ? 'Planned ' + srm.planned + ', observed ' + srm.observed + ', p = ' + F.p(srm.p) : 'Single variant');
      tr('Statistically significant', focus.sigAdj ? 'PASS' : 'FAIL', focus.variant + ' vs ' + control + ': ' + (multi ? 'adjusted p = ' + F.p(focus.pAdj) : 'p = ' + F.p(fp.p)) + ' against a threshold of ' + F.num(alpha, 2));
      tr('Practically significant', fp.lift >= minLift ? 'PASS' : 'FAIL', 'Lift ' + F.spct(fp.lift) + ' against a minimum practical lift of ' + F.pct(minLift, 1));
      tr('No harm to guardrail metrics', harm.length ? 'FAIL' : 'PASS', harm.length ? 'Significantly worse: ' + harm.map(s => s.name.toLowerCase() + ' ' + F.spct(s.lift)).join(', ') : 'No secondary metric is significantly worse');
      tr('Adequate power', focus.power.power >= 0.8 ? 'PASS' : 'FAIL', F.pct(focus.power.power, 0) + ' power for the observed effect; target 80%');
      tr('Test duration', hasDates ? (nDays >= 14 ? 'PASS' : 'FAIL') : 'N/A', hasDates ? nDays + ' days; at least 14 expected' : 'No dates in the data');
      trace.forEach(t => { t.detail = t.detail.replace(/= </g, '< '); }); }
    const flip = { IMPLEMENT: 'This would change to Investigate if a data issue or traffic split problem were found, or to Iterate if revenue per visitor fell significantly after launch.', RETEST: 'This would change to Implement if a retest at the stated sample size reached significance with a lift above the practical threshold, or to Iterate if the lead disappeared.', ITERATE: 'This would change to Implement only if a revised variant showed a statistically and practically significant gain with no guardrail harm.', INVESTIGATE: 'This would change once the critical data issues are corrected at source and the report is rerun on clean data.' }[decision];
    const risk = { IMPLEMENT: 'Main risk: the gain measured over ' + (nDays || 'the test') + (nDays ? ' days' : '') + ' may shrink after launch, so post-launch monitoring is part of the recommendation.', RETEST: 'Main risk: acting now on a lead that may be noise.', ITERATE: 'Main risk: discarding the underlying idea when only this execution of it failed.', INVESTIGATE: 'Main risk: acting on a result that the data problems, not the change, may have produced.' }[decision];

    // business projection
    let proj = null;
    if (focus && focus.primary && hasDates) { const totalVis = variants.reduce((s, v) => s + agg[v].visitors, 0), observedDays = dataDates.filter(d => d >= start && d <= end).length || nDays; const monthly = totalVis / observedDays * 30; const rp = focus.secondary.find(s => s.key === 'rpv');
      proj = { monthlyVisitors: monthly, conv: monthly * focus.primary.diff, convLo: monthly * focus.primary.diffLo, convHi: monthly * focus.primary.diffHi, rev: rp ? monthly * rp.diff : null, revLo: rp && rp.lo != null ? monthly * rp.lo : null, revHi: rp && rp.hi != null ? monthly * rp.hi : null }; }

    const facts = { version: VERSION, test_id: test.test_id, alpha, confLabel, brief: b, briefMissing, briefVariants, control, variants, treatments, devices, start, end, nDays, hasDates, unit, step, dimNames, dimValues, minLift, trace, flip, risk, nRaw, nUsed: work.length, agg, asReceived, srm, comps, multi, flags, critical: critical.length, decision, rationale, focus: focus ? focus.variant : null, best: best ? best.variant : null, proj, daily, expDates, colInfo, ingestNotes: ingestNotes || [],
      fingerprint: hash(JSON.stringify([test.brief, test.rows.map(r => [r.date, r.variant_raw, r.device, r.visitors, r.add_to_cart, r.conversions, r.revenue, r.bounces, r.session_seconds])])) };
    facts.narrative = rulesNarrative(facts); facts.llmFacts = llmFacts(facts);
    return facts;
  }

  /* ---------- narrative written by rules (always available, also the fallback) ---------- */
  const DECISION_TEXT = { IMPLEMENT: 'Implement', ITERATE: 'Iterate', RETEST: 'Retest', INVESTIGATE: 'Investigate further' };
  function primarySentence(f, c) { const p = c.primary; return c.variant + ' converted at ' + F.pct(p.pb) + ' versus ' + F.pct(p.pa) + ' for ' + f.control + ', a relative lift of ' + F.spct(p.lift) + ' (' + f.confLabel + ' CI ' + F.spct(p.liftLo) + ' to ' + F.spct(p.liftHi) + ', p = ' + F.p(p.p) + (f.multi ? ', adjusted p = ' + F.p(c.pAdj) : '') + ')'; }
  function rulesNarrative(f) {
    const ex = [], ins = [], biz = [], next = []; const fc = f.comps.find(c => c.variant === f.focus); const metric = (f.brief.primary_metric || 'conversion rate').replace(/\s*\(.*\)/, '').toLowerCase();
    ex.push('Recommendation: ' + DECISION_TEXT[f.decision] + '. ' + f.rationale);
    if (fc && fc.primary) ex.push(primarySentence(f, fc) + '. ' + (fc.sigAdj ? 'The result is statistically significant at the ' + f.confLabel + ' level.' : 'The result is not statistically significant at the ' + f.confLabel + ' level.') + (f.critical ? ' These figures come from data with critical quality issues and should not be relied on.' : ''));
    if (f.critical) ex.push('Data quality: ' + f.flags.filter(x => x.severity === 'critical').map(x => x.title.toLowerCase()).join('; ') + '. Each issue is detailed in section 8, with the treatment applied.');
    else { const w = f.flags.filter(x => x.severity === 'warning').length; ex.push(w ? 'Data quality: no critical issues; ' + w + ' caution(s) noted in section 8.' : 'Data quality: all automated checks passed, including traffic split, duplicates, value ranges and date coverage.'); }
    if (f.proj && fc && fc.sigAdj && !f.critical) ex.push('At the traffic seen during the test (about ' + F.int(f.proj.monthlyVisitors) + ' visitors per 30 days), ' + fc.variant + ' is projected to change conversions by ' + F.snum(f.proj.conv, 0) + ' per 30 days (' + f.confLabel + ' CI ' + F.snum(f.proj.convLo, 0) + ' to ' + F.snum(f.proj.convHi, 0) + ')' + (f.proj.rev != null ? ' and revenue by ' + F.susd(f.proj.rev, 0) + ' per 30 days' : '') + '.');

    if (fc && fc.primary && f.brief.hypothesis) { const verdict = f.critical ? 'cannot be judged until the data issues are resolved' : (fc.sigAdj && fc.primary.lift > 0 ? 'is supported by the data' : (fc.sigAdj ? 'is contradicted by the data' : 'is not proven either way')); let extra = ''; const dev = fc.segments.find(s => new RegExp('\\b' + s.device + '\\b', 'i').test(f.brief.hypothesis)); if (dev) extra = ' The hypothesis singles out ' + dev.device + ', where the lift was ' + F.spct(dev.lift) + ' (p = ' + F.p(dev.p) + ').'; ins.push('Hypothesis ("' + f.brief.hypothesis + '") ' + verdict + '.' + extra); }
    f.comps.forEach(c => { if (!c.primary) return; const p = c.primary;
      ins.push((f.critical ? 'Measured, but not yet trustworthy: ' : (c.sigAdj ? (p.lift > 0 ? 'Winner: ' : 'Loser: ') : 'Inconclusive: ')) + primarySentence(f, c) + '.');
      const sg = c.secondary.filter(s => s.significant), ns = c.secondary.filter(s => !s.significant);
      if (sg.length) ins.push(c.variant + ' secondary metrics with a significant change: ' + sg.map(s => s.name + ' ' + F.spct(s.lift) + ' (p = ' + F.p(s.p) + ', ' + (s.good ? 'favourable' : 'unfavourable') + ')').join('; ') + '.');
      if (ns.length) ins.push(c.variant + ' secondary metrics with no significant change: ' + ns.map(s => s.name + ' ' + F.spct(s.lift)).join('; ') + '.');
      f.dimNames.slice(0, 3).forEach(dn => { const all = c.segments.filter(x => x.dim === dn); if (all.length < 2) return; const s = all.slice().sort((x, y) => y.lift - x.lift), sig = all.filter(x => x.significant); ins.push('By ' + dn.toLowerCase() + ', ' + c.variant + ' lift ranges from ' + F.spct(s[s.length - 1].lift) + ' on ' + s[s.length - 1].device + ' to ' + F.spct(s[0].lift) + ' on ' + s[0].device + '. ' + (sig.length ? 'Significant on its own for: ' + sig.map(x => x.device + ' (p = ' + F.p(x.p) + ')').join(', ') + '.' : 'No single segment is significant on its own.') + ' Segment results are exploratory and not corrected for multiple comparisons.'); });
      if (c.trend) ins.push(c.variant + ' beat ' + f.control + ' on ' + c.trend.daysWon + ' of ' + c.trend.days + ' ' + f.unit + 's. Lift was ' + F.spct(c.trend.firstHalfLift) + ' in the first half of the test and ' + F.spct(c.trend.secondHalfLift) + ' in the second half' + (Math.sign(c.trend.firstHalfLift) !== Math.sign(c.trend.secondHalfLift) ? ', so the direction changed during the test.' : (Math.abs(c.trend.secondHalfLift) < Math.abs(c.trend.firstHalfLift) * 0.5 ? ', so the gap narrowed as the test went on (a possible novelty effect).' : ', so the effect was stable over time.')));
      if (c.matched) ins.push('On the ' + c.matched.days + ' ' + f.unit + 's where every variant has data, ' + c.variant + ' converted at ' + F.pct(c.matched.pb) + ' versus ' + F.pct(c.matched.pa) + ' (lift ' + F.spct(c.matched.lift) + ', p = ' + F.p(c.matched.p) + ').');
    });
    if (f.srm) ins.push('Traffic split check: planned ' + f.srm.planned + ', observed ' + f.srm.observed + ' (sample ratio mismatch p = ' + F.p(f.srm.p) + '). ' + (f.srm.p < 0.001 ? 'The split is not as designed.' : 'The split is consistent with the design.'));

    if (!fc || !fc.primary) biz.push('No business impact can be estimated because there is no valid comparison.');
    else if (f.decision === 'INVESTIGATE') { biz.push('No business impact should be claimed from this test yet. The measured difference (' + F.spct(fc.primary.lift) + ' on ' + metric + ') may be produced by the data problems rather than by the change itself.'); biz.push('The practical risk is acting on a false signal: shipping a change that does not help, or discarding one that does. Fixing the data first is cheaper than either mistake.'); }
    else if (f.decision === 'IMPLEMENT') { biz.push(fc.variant + ' raises ' + metric + ' from ' + F.pct(fc.primary.pa) + ' to ' + F.pct(fc.primary.pb) + '. For users this means more of them complete the goal with the new experience; the true relative lift is likely between ' + F.spct(fc.primary.liftLo) + ' and ' + F.spct(fc.primary.liftHi) + '.'); if (f.proj) biz.push('Projection at test traffic levels (about ' + F.int(f.proj.monthlyVisitors) + ' visitors per 30 days, all served ' + fc.variant + '): ' + F.snum(f.proj.conv, 0) + ' conversions per 30 days (' + f.confLabel + ' CI ' + F.snum(f.proj.convLo, 0) + ' to ' + F.snum(f.proj.convHi, 0) + ')' + (f.proj.rev != null ? ' and ' + F.susd(f.proj.rev, 0) + ' revenue per 30 days (' + f.confLabel + ' CI ' + F.susd(f.proj.revLo, 0) + ' to ' + F.susd(f.proj.revHi, 0) + ')' : '') + '. This assumes traffic and behaviour stay as they were during the test.'); }
    else if (f.decision === 'RETEST') { biz.push('The observed lift of ' + F.spct(fc.primary.lift) + ' on ' + metric + ' would be worth having, but the ' + f.confLabel + ' confidence interval (' + F.spct(fc.primary.liftLo) + ' to ' + F.spct(fc.primary.liftHi) + ') includes zero, so the true effect could be nil or slightly negative.'); const g = fc.secondary.filter(s => s.good === true); if (g.length) biz.push('User experience signals are positive: ' + g.map(s => s.name.toLowerCase() + ' ' + F.spct(s.lift)).join(', ') + '. Engagement improved even though the conversion gain is not yet proven.'); biz.push('No revenue or conversion gain should be forecast from this test.'); }
    else { const neg = fc.primary.lift < 0 && fc.sigAdj; if (neg) { biz.push('Shipping ' + fc.variant + ' would have reduced ' + metric + ' from ' + F.pct(fc.primary.pa) + ' to ' + F.pct(fc.primary.pb) + '. The test prevented that loss.'); if (f.proj) biz.push('Projection at test traffic levels if ' + fc.variant + ' had been rolled out: ' + F.snum(f.proj.conv, 0) + ' conversions per 30 days (' + f.confLabel + ' CI ' + F.snum(f.proj.convLo, 0) + ' to ' + F.snum(f.proj.convHi, 0) + ')' + (f.proj.rev != null ? ' and ' + F.susd(f.proj.rev, 0) + ' revenue per 30 days' : '') + '.'); } else biz.push('There is no evidence that any variant changes ' + metric + '. Rolling one out would carry build and maintenance cost with no demonstrated return.'); }

    if (f.decision === 'IMPLEMENT') { next.push('Roll out ' + fc.variant + ' to 100% of the test audience.'); next.push('Monitor ' + metric + ' for two to four weeks after launch and confirm it stays within the measured interval (' + F.pct(fc.primary.pb + (fc.primary.diffLo - fc.primary.diff)) + ' to ' + F.pct(fc.primary.pb + (fc.primary.diffHi - fc.primary.diff)) + ').'); const worse = f.comps.filter(c => c.variant !== fc.variant && c.sigAdj && c.primary.lift < 0).map(c => c.variant + ' (' + F.spct(c.primary.lift) + ')'); if (worse.length) next.push('Retire ' + worse.join(', ') + ', which performed significantly worse than ' + f.control + '.'); const harm = fc.secondary.filter(s => s.good === false); if (harm.length) next.push('Watch ' + harm.map(s => s.name.toLowerCase()).join(', ') + ', which moved in the wrong direction during the test.'); if (fc.segments.length) { const s = fc.segments.slice().sort((x, y) => x.lift - y.lift)[0]; next.push('Follow up on ' + s.device + ', the weakest ' + s.dim.toLowerCase() + ' segment (' + F.spct(s.lift) + '), with a targeted test.'); } }
    else if (f.decision === 'RETEST') { next.push('Rerun ' + fc.variant + ' against ' + f.control + ' with about ' + F.int(fc.power.nReqPerArm) + ' visitors per variant, the sample needed for 80% power to confirm a lift of the size observed.'); if (f.multi) { const drop = f.comps.filter(c => c.variant !== fc.variant && c.primary && c.primary.lift <= 0).map(c => c.variant); if (drop.length) next.push('Drop ' + drop.join(', ') + ' from the retest to concentrate traffic on the leading variant.'); } next.push('Fix the sample size and duration before the retest starts and do not stop early.'); next.push('Keep ' + f.control + ' live in the meantime.'); }
    else if (f.decision === 'INVESTIGATE') { f.flags.filter(x => x.severity === 'critical').forEach(x => next.push('Resolve: ' + x.title.toLowerCase() + '. ' + ({ 'Sample ratio mismatch': 'Check the assignment logic, redirects, bot filtering and tracking on each variant.', 'Missing days of data': 'Recover the missing days from the source system or confirm the variant was paused.', 'Missing periods of data': 'Recover the missing periods from the source system or confirm the variant was paused.', 'Conflicting rows for the same period, variant and segment': 'Ask the data owner which row is correct.', 'Variant labels not described in the brief': 'Confirm what each label is, or correct the brief.', 'Variant has no data': 'Check whether the variant ran, or remove it from the brief.', 'Duplicate rows': 'Check the export or pipeline for double loading.', 'Impossible or invalid values': 'Correct the values at source.', 'Inconsistent variant labels': 'Standardise variant naming at source.' }[x.title] || 'Confirm with the data owner.'))); next.push('Re-export the data and rerun this report once the issues are fixed. If they cannot be fixed, rerun the test for at least two full weeks.'); next.push('Do not ship or reject the variant on the basis of this dataset.'); }
    else { const neg = fc && fc.primary.lift < 0 && fc.sigAdj; next.push('Keep ' + f.control + ' live. Do not roll out ' + (f.multi ? 'any variant' : fc.variant) + '.'); if (neg) { const bad = fc.secondary.filter(s => s.good === false); next.push('Review why ' + fc.variant + ' underperformed' + (bad.length ? ', starting with ' + bad.map(s => s.name.toLowerCase() + ' (' + F.spct(s.lift) + ')').join(', ') : '') + ', then form a revised hypothesis.'); if (fc.segments.length) { const s = fc.segments.slice().sort((x, y) => x.lift - y.lift)[0]; next.push('Look first at ' + s.device + ', where the drop was largest (' + F.spct(s.lift) + ').'); } } else next.push('Design a bolder variant; the changes tested were too small to move the primary metric.'); next.push('Test the revised variant with a pre-registered sample size.'); }
    const fx = a => a.map(t => t.replace(/= </g, '< '));
    return { executive_summary: fx(ex), key_insights: fx(ins), business_impact: fx(biz), next_steps: fx(next), source: 'rules' };
  }

  /* ---------- facts for the language model, and the checker for what comes back ---------- */
  function llmFacts(f) {
    return { test: { id: f.test_id, name: f.brief.test_name, objective: f.brief.objective, hypothesis: f.brief.hypothesis, audience: f.brief.audience, primary_metric: f.brief.primary_metric || 'Conversion rate', duration_days: f.nDays, start: f.start, end: f.end, variants: f.briefVariants },
      confidence_level: f.confLabel, minimum_practical_lift: F.pct(f.minLift, 1), decision_checks: f.trace, decision_risk: f.risk, decision: DECISION_TEXT[f.decision], decision_rationale: f.rationale, focus_variant: f.focus,
      performance: f.variants.map(v => ({ variant: v, visitors: F.int(f.agg[v].visitors), conversions: F.int(f.agg[v].conversions), conversion_rate: F.pct(f.agg[v].cr), add_to_cart_rate: F.pct(f.agg[v].atc), bounce_rate: F.pct(f.agg[v].bounce), revenue: F.usd(f.agg[v].revenue_den === 0 ? null : (f.agg[v].rev_den ? f.agg[v].revenue : null)), revenue_per_visitor: F.usd(f.agg[v].rpv), avg_order_value: F.usd(f.agg[v].aov), avg_session_seconds: F.num(f.agg[v].avg_session) })),
      comparisons: f.comps.map(c => ({ variant: c.variant, vs: f.control, relative_lift: F.spct(c.primary.lift), lift_ci: F.spct(c.primary.liftLo) + ' to ' + F.spct(c.primary.liftHi), absolute_difference: F.pp(c.primary.diff), p_value: F.p(c.primary.p), adjusted_p_value: F.p(c.pAdj), significant: c.sigAdj, power_for_observed_effect: F.pct(c.power.power, 0), minimum_detectable_lift: F.pct(c.power.mdeRel, 1), visitors_needed_per_variant: F.int(c.power.nReqPerArm),
        secondary: c.secondary.map(s => ({ metric: s.name, change: F.spct(s.lift), p_value: F.p(s.p), significant: s.significant, direction: s.good == null ? 'no significant change' : (s.good ? 'favourable' : 'unfavourable') })),
        by_segment: c.segments.map(s => ({ dimension: s.dim, segment: s.device, lift: F.spct(s.lift), p_value: F.p(s.p), significant: s.significant })),
        trend: c.trend ? { days_variant_ahead: c.trend.daysWon, days: c.trend.days, first_half_lift: F.spct(c.trend.firstHalfLift), second_half_lift: F.spct(c.trend.secondHalfLift) } : null,
        matched_days: c.matched ? { days: c.matched.days, lift: F.spct(c.matched.lift), p_value: F.p(c.matched.p) } : null })),
      traffic_split: f.srm ? { planned: f.srm.planned, observed: f.srm.observed, p_value: F.p(f.srm.p) } : null,
      projection_per_30_days: f.proj ? { visitors: F.int(f.proj.monthlyVisitors), conversions: F.snum(f.proj.conv, 0), conversions_ci: F.snum(f.proj.convLo, 0) + ' to ' + F.snum(f.proj.convHi, 0), revenue: F.susd(f.proj.rev, 0) } : null,
      data_quality: f.flags.map(x => ({ severity: x.severity, issue: x.title, detail: x.detail, treatment: x.treatment })) };
  }
  const numTokens = s => (String(s).match(/\d[\d,]*(?:\.\d+)?/g) || []).map(t => t.replace(/,/g, '').replace(/(\.\d*?)0+$/, '$1').replace(/\.$/, ''));
  // Accept model prose only if every number in it already exists in the computed facts.
  function verifyNarrative(candidate, f) {
    const allowed = new Set(numTokens(JSON.stringify(f.llmFacts))); numTokens(JSON.stringify(f.narrative)).forEach(t => allowed.add(t)); ['80', '30', '100'].forEach(t => allowed.add(t));
    const out = { source: 'ai', checks: [] }; const keys = ['executive_summary', 'key_insights', 'business_impact', 'next_steps'];
    const banned = { IMPLEMENT: /\b(do not (implement|roll out|ship))\b/i, INVESTIGATE: /\b(roll out|ship) (the )?variant\b(?!.*\bnot\b)/i };
    keys.forEach(k => { const arr = candidate && Array.isArray(candidate[k]) ? candidate[k].filter(x => typeof x === 'string' && x.trim()).map(x => x.trim().replace(/\u2014/g, ', ')) : null; let ok = !!(arr && arr.length && arr.length <= 8), why = ok ? '' : 'missing or malformed';
      if (ok) { const joined = arr.join(' '); const signed = (joined.match(/[+\-\u2212]\$?\d[\d,]*(?:\.\d+)?%?/g) || []).map(t => t.replace('\u2212', '-').replace(/,/g, '')); const factText = (JSON.stringify(f.llmFacts) + JSON.stringify(f.narrative)).replace(/,/g, ''); const wrongSign = signed.filter(t => /^[+-]/.test(t) && /%$/.test(t) && !factText.includes(t));
        const other = Object.keys(DECISION_TEXT).filter(d => d !== f.decision).map(d => DECISION_TEXT[d]); const recs = joined.match(/Recommendation:\s*([A-Za-z ]+?)[.,:;]/g) || []; const wrongRec = recs.some(r => other.some(o => r.toLowerCase().includes(o.toLowerCase())) && !r.toLowerCase().includes(DECISION_TEXT[f.decision].toLowerCase()));
        const pushShip = f.decision !== 'IMPLEMENT' && arr.some(t => /\b(roll(ed)? ?out|deploy|ship|launch|implement)\b/i.test(t) && !/\b(not|no|never|before|until|unless|if|once|would|without|rather than|instead)\b/i.test(t));
        const ppClaims = (joined.match(/\d[\d,]*(?:\.\d+)?\s*(?:percentage[- ]points?|pp\b|points\b)/gi) || []).map(t => t.match(/\d[\d,]*(?:\.\d+)?/)[0].replace(/,/g, '')); const wrongUnit = ppClaims.filter(n => !new RegExp('(^|[^\\d.])' + n.replace('.', '\\.') + ' pp').test(factText));
        if (wrongUnit.length) { ok = false; why = 'relative change described as percentage points: ' + wrongUnit.slice(0, 4).join(', '); } else if (wrongSign.length) { ok = false; why = 'direction of a figure does not match computed facts: ' + wrongSign.slice(0, 4).join(', '); } else if (wrongRec) { ok = false; why = 'states a different recommendation from the computed decision'; } else if (pushShip) { ok = false; why = 'recommends rollout although the computed decision is ' + DECISION_TEXT[f.decision]; } }
      if (ok) { const badNums = [...new Set(numTokens(arr.join(' ')).filter(t => !allowed.has(t)))]; if (badNums.length) { ok = false; why = 'numbers not in computed facts: ' + badNums.slice(0, 6).join(', '); } }
      out[k] = ok ? arr : f.narrative[k]; out.checks.push({ section: k, accepted: ok, reason: why }); });
    out.accepted = out.checks.filter(c => c.accepted).length; if (!out.accepted) out.source = 'rules';
    return out;
  }

  /* ---------- charts (SVG, deterministic) ---------- */
  const COLORS = ['#58595b', '#f7941e', '#2563eb', '#10b981', '#a855f7'];
  const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  function svgWrap(w, h, title, body) { return '<svg xmlns="http://www.w3.org/2000/svg" width="' + w + '" height="' + h + '" viewBox="0 0 ' + w + ' ' + h + '" font-family="Arial, Helvetica, sans-serif"><rect width="' + w + '" height="' + h + '" fill="#ffffff"/><text x="24" y="34" font-size="20" font-weight="bold" fill="#0f172a">' + esc(title) + '</text>' + body + '</svg>'; }
  function niceTicks(lo, hi, n) { const span = hi - lo || 1, step0 = span / n, mag = Math.pow(10, Math.floor(Math.log10(step0))), step = [1, 2, 2.5, 5, 10].map(m => m * mag).find(s => s >= step0); const t = []; for (let v = Math.ceil(lo / step) * step; v <= hi + 1e-12; v += step) t.push(+v.toFixed(10)); return t; }
  function charts(f) {
    const W = 900, H = 420, L = 70, R = 30, T = 60, B = 60, out = {}; const zc = normInv(1 - f.alpha / 2);
    { const d = f.variants.map(v => { const a = f.agg[v], se = Math.sqrt(a.cr * (1 - a.cr) / a.visitors); return { v, cr: a.cr, lo: a.cr - zc * se, hi: a.cr + zc * se }; }); const max = Math.max(...d.map(x => x.hi)) * 1.18, y = v => H - B - v / max * (H - T - B), bw = Math.min(140, (W - L - R) / d.length * 0.5); let s = '';
      niceTicks(0, max, 5).forEach(t => { s += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + y(t) + '" y2="' + y(t) + '" stroke="#e2e8f0"/><text x="' + (L - 8) + '" y="' + (y(t) + 5) + '" font-size="13" text-anchor="end" fill="#475569">' + (t * 100).toFixed(2) + '%</text>'; });
      d.forEach((x, i) => { const cx = L + (W - L - R) * (i + 0.5) / d.length; s += '<rect x="' + (cx - bw / 2) + '" y="' + y(x.cr) + '" width="' + bw + '" height="' + (H - B - y(x.cr)) + '" fill="' + COLORS[i % 5] + '" rx="3"/><line x1="' + cx + '" x2="' + cx + '" y1="' + y(x.hi) + '" y2="' + y(x.lo) + '" stroke="#0f172a" stroke-width="2"/><line x1="' + (cx - 10) + '" x2="' + (cx + 10) + '" y1="' + y(x.hi) + '" y2="' + y(x.hi) + '" stroke="#0f172a" stroke-width="2"/><line x1="' + (cx - 10) + '" x2="' + (cx + 10) + '" y1="' + y(x.lo) + '" y2="' + y(x.lo) + '" stroke="#0f172a" stroke-width="2"/><text x="' + cx + '" y="' + (y(x.hi) - 10) + '" font-size="16" font-weight="bold" text-anchor="middle" fill="#0f172a">' + F.pct(x.cr) + '</text><text x="' + cx + '" y="' + (H - B + 24) + '" font-size="15" text-anchor="middle" fill="#0f172a">' + esc(x.v) + '</text>'; });
      out.rates = svgWrap(W, H, 'Conversion rate by variant (' + f.confLabel + ' confidence intervals)', s); }
    if (f.hasDates && f.expDates.length > 2) { const series = f.variants.map(v => { let x = 0, n = 0; return f.daily[v].map(d => { x += d.conversions; n += d.visitors; return d.visitors > 0 && n > 0 ? x / n : null; }); }); const all = [].concat(...series).filter(v => v != null), lo = Math.min(...all) * 0.97, hi = Math.max(...all) * 1.03, N = f.expDates.length, X = i => L + (W - L - R - 110) * i / (N - 1), Y = v => H - B - (v - lo) / (hi - lo) * (H - T - B); let s = '';
      niceTicks(lo, hi, 5).forEach(t => { s += '<line x1="' + L + '" x2="' + (W - R - 110) + '" y1="' + Y(t) + '" y2="' + Y(t) + '" stroke="#e2e8f0"/><text x="' + (L - 8) + '" y="' + (Y(t) + 5) + '" font-size="13" text-anchor="end" fill="#475569">' + (t * 100).toFixed(2) + '%</text>'; });
      const step = Math.max(1, Math.round(N / 7)); f.expDates.forEach((d, i) => { if (i % step === 0 || i === N - 1) s += '<text x="' + X(i) + '" y="' + (H - B + 22) + '" font-size="12" text-anchor="middle" fill="#475569">' + d.slice(5) + '</text>'; });
      series.forEach((ser, k) => { let path = '', pen = false; ser.forEach((v, i) => { if (v == null) { pen = false; return; } path += (pen ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(v).toFixed(1) + ' '; pen = true; s += '<circle cx="' + X(i).toFixed(1) + '" cy="' + Y(v).toFixed(1) + '" r="3" fill="' + COLORS[k % 5] + '"/>'; }); s += '<path d="' + path + '" fill="none" stroke="' + COLORS[k % 5] + '" stroke-width="3"/><rect x="' + (W - R - 95) + '" y="' + (T + 10 + k * 26) + '" width="14" height="14" fill="' + COLORS[k % 5] + '"/><text x="' + (W - R - 75) + '" y="' + (T + 22 + k * 26) + '" font-size="14" fill="#0f172a">' + esc(f.variants[k]) + '</text>'; });
      out.trend = svgWrap(W, H, 'Cumulative conversion rate over the test (gaps = ' + f.unit + 's with no data)', s); }
    { const rowsD = []; f.comps.forEach((c, ci) => { if (!c.primary) return; rowsD.push({ label: c.variant + ': overall', lift: c.primary.lift, lo: c.primary.liftLo, hi: c.primary.liftHi, bold: true, ci }); c.segments.filter(sg => sg.dim === f.dimNames.find(d => f.dimValues[d].length > 1)).slice(0, 8).forEach(sg => rowsD.push({ label: c.variant + ': ' + sg.device, lift: sg.lift, lo: sg.liftLo, hi: sg.liftHi, ci })); });
      if (rowsD.length) { const LL = 230, lo = Math.min(0, ...rowsD.map(r => r.lo)) * 1.1 - 0.005, hi = Math.max(0, ...rowsD.map(r => r.hi)) * 1.1 + 0.005, X = v => LL + (v - lo) / (hi - lo) * (W - LL - R - 90), rh = Math.min(46, (H - T - B) / rowsD.length); let s = '';
        niceTicks(lo, hi, 6).forEach(t => { s += '<line x1="' + X(t) + '" x2="' + X(t) + '" y1="' + T + '" y2="' + (H - B) + '" stroke="#e2e8f0"/><text x="' + X(t) + '" y="' + (H - B + 22) + '" font-size="13" text-anchor="middle" fill="#475569">' + (t * 100).toFixed(0) + '%</text>'; });
        s += '<line x1="' + X(0) + '" x2="' + X(0) + '" y1="' + T + '" y2="' + (H - B) + '" stroke="#0f172a" stroke-width="1.5" stroke-dasharray="5 4"/>';
        rowsD.forEach((r, i) => { const y = T + rh * (i + 0.5), col = r.lo > 0 ? '#059669' : (r.hi < 0 ? '#dc2626' : '#64748b'); s += '<text x="' + (LL - 12) + '" y="' + (y + 5) + '" font-size="14" text-anchor="end" fill="#0f172a"' + (r.bold ? ' font-weight="bold"' : '') + '>' + esc(r.label) + '</text><line x1="' + X(r.lo) + '" x2="' + X(r.hi) + '" y1="' + y + '" y2="' + y + '" stroke="' + col + '" stroke-width="3"/><circle cx="' + X(r.lift) + '" cy="' + y + '" r="' + (r.bold ? 7 : 5) + '" fill="' + col + '"/><text x="' + (W - R - 80) + '" y="' + (y + 5) + '" font-size="14" fill="' + col + '" font-weight="bold">' + F.spct(r.lift, 1) + '</text>'; });
        out.segments = svgWrap(W, H, 'Relative lift vs ' + f.control + ' with ' + f.confLabel + ' CI (green = significant gain, red = significant loss)', s); } }
    return out;
  }

  /* ---------- report model: one fixed structure, rendered to DOCX and to HTML ---------- */
  function buildReport(f, narrative) {
    const n = narrative || f.narrative, B = [], b = f.brief; const h = t => B.push({ type: 'h', text: t }), p = t => B.push({ type: 'p', text: String(t).replace(/= </g, '< ') }), ul = items => B.push({ type: 'ul', items }), table = (head, rows, widths, opts) => B.push(Object.assign({ type: 'table', head, rows, widths }, opts || {}));
    const tone = { IMPLEMENT: 'good', ITERATE: 'warn', RETEST: 'warn', INVESTIGATE: 'bad' }[f.decision];
    B.push({ type: 'title', text: 'Test Report: ' + (b.test_name || f.test_id), sub: f.test_id + (f.start ? '  |  ' + f.start + ' to ' + f.end : '') + '  |  Primary metric: ' + (b.primary_metric || 'Conversion rate') });
    B.push({ type: 'verdict', tone, label: 'RECOMMENDATION: ' + DECISION_TEXT[f.decision].toUpperCase(), text: f.rationale });
    h('1. Executive Summary'); ul(n.executive_summary);
    h('2. Experiment Overview');
    table(['Item', 'Detail'], [['Test ID', f.test_id], ['Test name', b.test_name || 'Not provided'], ['Objective', b.objective || 'Not provided'], ['Hypothesis', b.hypothesis || 'Not provided'], ['Audience', b.audience || 'Not provided'], ['Test type', b.test_type || (f.multi ? 'Multivariate' : 'A/B')], ['Variants', f.briefVariants.length ? f.briefVariants.map(v => v.name + (v.desc ? ': ' + v.desc : '')).join('\n') : f.variants.join(', ') + ' (inferred from data)'], ['Planned traffic split', b.planned_split || 'Not provided (equal split assumed)'], ['Test duration', f.hasDates ? f.start + ' to ' + f.end + ' (' + f.nDays + ' days' + (f.step > 1 ? ', reported by ' + f.unit : '') + ')' : 'Not provided'], ['Platform', b.platform || 'Not provided'], ['Device scope', b.device_scope || 'Not provided'], ['Region', b.region || 'Not provided'], ['Segments in data', f.dimNames.length ? f.dimNames.map(d => d + ': ' + f.dimValues[d].slice(0, 12).join(', ')).join('\n') : 'None'], ['Primary metric', b.primary_metric || 'Conversion rate'], ['Secondary metrics', b.secondary_metrics || 'Not provided'], ['Confidence level', f.confLabel], ['Minimum practical lift', F.pct(f.minLift, 1) + ' relative (a significant result below this is not recommended for rollout)'], ['Brief notes', b.notes || 'None']], [26, 74]);
    h('3. Performance Summary');
    p('Totals per variant across the full test, after the data-quality treatments listed in section 8. "n/a" means the metric was not tracked for this test.');
    table(['Metric'].concat(f.variants), [['Visitors'].concat(f.variants.map(v => F.int(f.agg[v].visitors))), ['Conversions'].concat(f.variants.map(v => F.int(f.agg[v].conversions))), ['Conversion rate (primary)'].concat(f.variants.map(v => F.pct(f.agg[v].cr))), ['Add-to-cart rate'].concat(f.variants.map(v => F.pct(f.agg[v].atc))), ['Bounce rate'].concat(f.variants.map(v => F.pct(f.agg[v].bounce))), ['Avg. session time (sec)'].concat(f.variants.map(v => F.num(f.agg[v].avg_session))), ['Revenue'].concat(f.variants.map(v => f.agg[v].rev_den ? F.usd(f.agg[v].revenue) : 'n/a')), ['Revenue per visitor'].concat(f.variants.map(v => F.usd(f.agg[v].rpv))), ['Average order value'].concat(f.variants.map(v => F.usd(f.agg[v].aov)))], [34].concat(f.variants.map(() => 66 / f.variants.length)), { boldRow: 2 });
    B.push({ type: 'img', key: 'rates', caption: 'Figure 1. Conversion rate by variant.' });
    h('4. Statistical Analysis');
    p('Primary metric. Each variant is compared with ' + f.control + ' using a two-sided two-proportion z-test at the ' + f.confLabel + ' confidence level.' + (f.multi ? ' Because there are ' + f.comps.length + ' comparisons, p-values are adjusted with the Holm method and significance is judged on the adjusted value.' : ''));
    table(['Comparison', 'Control rate', 'Variant rate', 'Abs. diff.', 'Relative lift', f.confLabel + ' CI (lift)', 'z', 'p-value', f.multi ? 'Adj. p' : 'Confid. (1 - p)', 'Signif.'], f.comps.map(c => [c.variant + ' vs ' + f.control, F.pct(c.primary.pa), F.pct(c.primary.pb), F.pp(c.primary.diff), F.spct(c.primary.lift), F.spct(c.primary.liftLo) + ' to ' + F.spct(c.primary.liftHi), F.num(c.primary.z, 2), F.p(c.primary.p), f.multi ? F.p(c.pAdj) : F.conf(c.primary.confidence), c.sigAdj ? 'Yes' : 'No']), [15, 8, 8, 9, 9, 16, 6, 9, 11, 9], { small: true });
    f.comps.forEach(c => { if (c.matched) { p('Matched-periods comparison for ' + c.variant + ' (only the ' + c.matched.days + ' ' + f.unit + 's on which every variant has data):'); table(['Comparison', 'Control', 'Variant', 'Relative lift', f.confLabel + ' CI (lift)', 'p-value', 'Signif.'], [[c.variant + ' vs ' + f.control, F.pct(c.matched.pa) + ' (' + F.int(c.matched.xC) + ' / ' + F.int(c.matched.nC) + ')', F.pct(c.matched.pb) + ' (' + F.int(c.matched.xT) + ' / ' + F.int(c.matched.nT) + ')', F.spct(c.matched.lift), F.spct(c.matched.liftLo) + ' to ' + F.spct(c.matched.liftHi), F.p(c.matched.p), c.matched.significant ? 'Yes' : 'No']], [18, 19, 19, 11, 15, 9, 9], { small: true }); } });
    p('Interpretation. ' + f.comps.map(c => { const pr = c.primary; return c.sigAdj ? 'The difference between ' + c.variant + ' and ' + f.control + ' is statistically significant: if there were truly no difference, a gap this large would occur by chance with probability ' + F.p(pr.p) + '. The true relative lift is estimated to lie between ' + F.spct(pr.liftLo) + ' and ' + F.spct(pr.liftHi) + '.' : 'The difference between ' + c.variant + ' and ' + f.control + ' is not statistically significant (p = ' + F.p(f.multi ? c.pAdj : pr.p) + ', above the ' + F.num(f.alpha, 2) + ' threshold). The interval ' + F.spct(pr.liftLo) + ' to ' + F.spct(pr.liftHi) + ' includes zero, so the data are consistent with no effect.'; }).join(' ') + (f.critical ? ' Important: these statistics are computed on data with critical quality issues (section 8) and are shown for transparency, not as a reliable result.' : ''));
    p('Sample size and power.');
    table(['Comparison', 'Power for observed effect', 'Minimum detectable lift (80% power)', 'Visitors per variant needed to confirm observed effect'], f.comps.map(c => [c.variant + ' vs ' + f.control, F.pct(c.power.power, 0), F.pct(c.power.mdeRel, 1) + ' relative', F.int(c.power.nReqPerArm)]), [25, 22, 26, 27], { small: true });
    p('Traffic split (sample ratio mismatch check). ' + (f.srm ? 'Planned ' + f.srm.planned + '; observed ' + f.srm.observed + '. Chi-square = ' + F.num(f.srm.chi2, 2) + ', p = ' + F.p(f.srm.p) + '. ' + (f.srm.p < 0.001 ? 'FAILED: traffic was not split as designed.' : (f.srm.p < 0.01 ? 'Borderline: monitor allocation.' : 'Passed: the split matches the design.')) : 'Not applicable.'));
    p('Secondary metrics. Rates use the two-proportion z-test. Revenue and time metrics use a paired t-test on ' + (f.unit === 'day' ? 'daily' : f.unit + '-level') + ' values, because visitor-level variance is not in the data. Secondary metrics are not corrected for multiple comparisons and should be read as supporting evidence.');
    { const rows = []; f.comps.forEach(c => c.secondary.forEach(s => { const fm = v => s.kind === 'rate' ? F.pct(v) : (s.kind === 'usd' ? F.usd(v) : F.num(v)); rows.push([c.variant, s.name, fm(s.control), fm(s.variant), F.spct(s.lift), F.p(s.p), s.significant ? (s.good ? 'Yes, favourable' : 'Yes, unfavourable') : 'No', /Paired/.test(s.method) ? 'Paired t (daily)' : (/z-test/.test(s.method) ? 'z-test' : 'Not tested')]); })); table(['Variant', 'Metric', 'Control', 'Variant', 'Change', 'p-value', 'Significant', 'Test'], rows.length ? rows : [['n/a', 'No secondary metrics available', '', '', '', '', '', '']], [12, 21, 11, 11, 10, 9, 14, 12], { small: true }); }
    h('5. Key Findings & Insights'); ul(n.key_insights);
    { const rows = []; f.comps.forEach(c => c.segments.slice(0, 40).forEach(s => rows.push([c.variant, s.dim + ': ' + s.device, F.pct(s.pa) + ' (' + F.int(s.nC) + ')', F.pct(s.pb) + ' (' + F.int(s.nT) + ')', F.spct(s.lift), F.spct(s.liftLo) + ' to ' + F.spct(s.liftHi), F.p(s.p), s.significant ? 'Yes' : 'No']))); p('Segments (exploratory).'); table(['Variant', 'Segment', 'Control rate (visitors)', 'Variant rate (visitors)', 'Relative lift', f.confLabel + ' CI (lift)', 'p-value', 'Signif.'], rows.length ? rows : [['n/a', 'No segment column in the data', '', '', '', '', '', '']], [10, 16, 16, 16, 10, 15, 8, 9], { small: true }); }
    B.push({ type: 'img', key: 'segments', caption: 'Figure 2. Relative lift overall and by segment.' });
    B.push({ type: 'img', key: 'trend', caption: 'Figure 3. Cumulative conversion rate over time.' });
    h('6. Business Impact'); n.business_impact.forEach(p);
    h('7. Recommendations & Next Steps');
    B.push({ type: 'verdict', tone, label: DECISION_TEXT[f.decision].toUpperCase(), text: f.rationale }); p('Decision trace. The recommendation is the output of these checks, applied in order by fixed rules.');
    table(['Check', 'Result', 'Evidence'], f.trace.length ? f.trace.map(t => [t.check, t.result, t.detail]) : [['No valid comparison', 'FAIL', 'Nothing to evaluate']], [28, 10, 62], { small: true, sev: true });
    p(f.risk); p('What would change this decision. ' + f.flip);
    p('Next steps.'); B.push({ type: 'ol', items: n.next_steps });
    h('8. Data Quality & Limitations');
    p(f.flags.length ? f.flags.filter(x => x.severity === 'critical').length + ' critical, ' + f.flags.filter(x => x.severity === 'warning').length + ' warning and ' + f.flags.filter(x => x.severity === 'info').length + ' informational item(s) were found. Nothing was changed silently: every treatment applied to the data is listed here.' : 'All automated checks passed: variant labels, duplicates, value ranges, date coverage, missing metrics, traffic split and test duration.');
    table(['Severity', 'Issue', 'What was found', 'Treatment in this report'], f.flags.length ? f.flags.map(x => [x.severity.toUpperCase(), x.title, x.detail.replace(/= </g, '< '), x.treatment]) : [['OK', 'No issues found', 'All checks passed.', 'None needed.']], [10, 18, 44, 28], { small: true, sev: true });
    p('Rows received: ' + F.int(f.nRaw) + '. Rows used in the analysis: ' + F.int(f.nUsed) + '.');
    table(['Variant', 'Rows as received', 'Visitors as received', 'Conversions as received', 'Rows analysed', 'Visitors analysed', 'Conversions analysed'], f.variants.map(v => [v, F.int(f.asReceived[v].rows), F.int(f.asReceived[v].visitors), F.int(f.asReceived[v].conversions), F.int(f.agg[v].rows), F.int(f.agg[v].visitors), F.int(f.agg[v].conversions)]), [16, 14, 14, 14, 14, 14, 14], { small: true });
    ul(['Results describe the test period and audience only; seasonality and later behaviour change are not modelled.', 'The data are aggregates, so revenue and time metrics are tested on period-level values rather than visitor-level values.', 'Projections assume traffic and behaviour remain as observed during the test.'].concat(f.ingestNotes));
    h('9. Method & Reproducibility');
    ul(['All figures in this report were computed by deterministic code (Test Reporting Agent engine v' + f.version + '). The same input file always produces the same numbers.', 'Input fingerprint: ' + f.fingerprint + '.', 'Primary test: two-proportion z-test, two-sided, pooled standard error. Lift interval: log-ratio (Katz) method. Multiple comparisons: Holm. Traffic split: chi-square goodness of fit, failing at p < 0.001. Power: normal approximation at 80% power.', 'Assumptions: each visitor is counted once and assigned to one variant at random; visitors behave independently; the sample size was fixed in advance (results were not stopped early on a peek). Paired daily tests assume day-to-day differences are roughly independent; strong weekly cycles or autocorrelation would make those p-values optimistic, which is why revenue and time metrics are treated as supporting evidence only.', 'The recommendation is selected by fixed rules from the statistics and data-quality checks, not by a language model.', n.source === 'ai' ? 'Narrative wording in sections 1, 5, 6 and 7 was drafted by a language model from the computed facts only. ' + n.accepted + ' of 4 sections passed the automatic number check (every figure and its direction must match a computed value, and the text may not contradict the decision); any section that failed was replaced by rule-written text.' : 'Narrative wording in sections 1, 5, 6 and 7 was written by rules from the computed facts. No language model was used for this run.']);
    return B;
  }

  return { VERSION, toDate, canonVariant, ingest, analyze, buildReport, charts, verifyNarrative, parseCsv, parseBriefText, F, DECISION_TEXT, stats: { normCdf, normInv, propTest, pairedT, srmTest, holm, powerInfo, chi2Sf, tTwoSidedP, tCrit } };
});
