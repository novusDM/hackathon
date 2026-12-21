/* Renders the fixed report model (from engine.buildReport) to a Word document. Same code in browser and Node. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.TRAReport = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const TONE = { good: { fill: 'DCFCE7', ink: '166534' }, warn: { fill: 'FEF3C7', ink: '92400E' }, bad: { fill: 'FEE2E2', ink: '991B1B' } };
  const SEV = { CRITICAL: 'FEE2E2', WARNING: 'FEF3C7', INFO: 'E0F2FE', OK: 'DCFCE7', PASS: 'DCFCE7', FAIL: 'FEE2E2', 'N/A': 'F1F5F9' };
  const W = 9648; // content width in DXA: US Letter with 0.9 inch margins

  function buildDocument(docx, blocks, images, meta) {
    const { Document, Paragraph, TextRun, Table, TableRow, TableCell, ImageRun, HeadingLevel, WidthType, ShadingType, AlignmentType, BorderStyle, Header, Footer, PageNumber, LevelFormat } = docx;
    const FONT = 'Arial', INK = '2B2C2E';
    const run = (text, o) => new TextRun(Object.assign({ text: String(text), font: FONT, size: 20, color: INK }, o || {}));
    const para = (text, o, ro) => new Paragraph(Object.assign({ spacing: { before: 60, after: 100 }, children: [run(text, ro)] }, o || {}));
    const border = { style: BorderStyle.SINGLE, size: 4, color: 'CBD5E1' }, borders = { top: border, bottom: border, left: border, right: border };
    const cell = (text, w, o) => new TableCell({ width: { size: w, type: WidthType.DXA }, borders, margins: { top: 60, bottom: 60, left: 90, right: 90 }, shading: o.fill ? { type: ShadingType.CLEAR, color: 'auto', fill: o.fill } : undefined,
      children: String(text == null ? '' : text).split('\n').map(t => new Paragraph({ spacing: { before: 0, after: 0 }, children: [run(t, { size: o.size, bold: o.bold, color: o.color || INK })] })) });
    const out = [];
    for (const b of blocks) {
      if (b.type === 'title') { if (meta.logo) out.push(new Paragraph({ spacing: { before: 0, after: 120 }, children: [new ImageRun({ type: 'png', data: meta.logo.data, transformation: { width: 84, height: Math.round(84 * meta.logo.h / meta.logo.w) } })] })); out.push(new Paragraph({ spacing: { before: 0, after: 60 }, children: [run(b.text, { size: 40, bold: true })] })); out.push(new Paragraph({ spacing: { before: 0, after: 200 }, border: { bottom: { style: BorderStyle.SINGLE, size: 12, color: 'F7941E', space: 6 } }, children: [run(b.sub, { size: 18, color: '475569' })] })); }
      else if (b.type === 'h') out.push(new Paragraph({ heading: HeadingLevel.HEADING_1, children: [new TextRun({ text: b.text })] }));
      else if (b.type === 'p') out.push(para(b.text));
      else if (b.type === 'ul' || b.type === 'ol') b.items.forEach(t => out.push(new Paragraph({ numbering: { reference: b.type === 'ul' ? 'bullets' : 'numbers', level: 0 }, spacing: { before: 40, after: 60 }, children: [run(t)] })));
      else if (b.type === 'verdict') { const t = TONE[b.tone] || TONE.warn; out.push(new Table({ width: { size: W, type: WidthType.DXA }, columnWidths: [W], rows: [new TableRow({ children: [new TableCell({ width: { size: W, type: WidthType.DXA }, shading: { type: ShadingType.CLEAR, color: 'auto', fill: t.fill }, margins: { top: 140, bottom: 140, left: 200, right: 200 }, borders: { top: { style: BorderStyle.SINGLE, size: 4, color: t.ink }, bottom: { style: BorderStyle.SINGLE, size: 4, color: t.ink }, right: { style: BorderStyle.SINGLE, size: 4, color: t.ink }, left: { style: BorderStyle.SINGLE, size: 36, color: t.ink } }, children: [new Paragraph({ spacing: { before: 0, after: 60 }, children: [run(b.label, { bold: true, size: 26, color: t.ink })] }), new Paragraph({ spacing: { before: 0, after: 0 }, children: [run(b.text, { color: t.ink })] })] })] })] })); out.push(new Paragraph({ spacing: { before: 0, after: 80 }, children: [] })); }
      else if (b.type === 'table') { let ws = b.widths.map(p => Math.floor(W * p / 100)); ws[ws.length - 1] += W - ws.reduce((s, x) => s + x, 0); const size = b.small ? 16 : 19;
        const rows = [new TableRow({ tableHeader: true, children: b.head.map((t, i) => cell(t, ws[i], { fill: '3F4042', color: 'FFFFFF', bold: true, size })) })];
        b.rows.forEach((r, ri) => rows.push(new TableRow({ cantSplit: true, children: b.head.map((_, i) => cell(r[i], ws[i], { size, bold: i === 0 || b.boldRow === ri, fill: b.sev && (i === 0 || SEV[r[i]] && i === 1) ? SEV[r[i]] : (b.boldRow === ri ? 'FDEBD3' : (ri % 2 ? 'FBFAF8' : undefined)) })) })));
        out.push(new Table({ width: { size: W, type: WidthType.DXA }, columnWidths: ws, rows })); out.push(new Paragraph({ spacing: { before: 0, after: 100 }, children: [] })); }
      else if (b.type === 'img') { const im = images && images[b.key]; if (im) { out.push(new Paragraph({ alignment: AlignmentType.CENTER, keepNext: true, spacing: { before: 120, after: 40 }, children: [new ImageRun({ type: 'png', data: im.data, transformation: { width: 620, height: Math.round(620 * im.h / im.w) } })] })); out.push(new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 0, after: 160 }, children: [run(b.caption, { size: 16, italics: true, color: '475569' })] })); } else out.push(para(b.caption + ' Not available for this dataset.', null, { size: 16, italics: true, color: '475569' })); }
    }
    return new Document({
      creator: 'Test Reporting Agent', title: meta.title, description: 'Generated by Test Reporting Agent',
      styles: { default: { document: { run: { font: FONT, size: 20 } }, heading1: { run: { font: FONT, size: 28, bold: true, color: '333436' }, paragraph: { spacing: { before: 320, after: 120 }, keepNext: true, border: { left: { style: 'single', size: 24, color: 'F7941E', space: 8 } } } } } },
      numbering: { config: [{ reference: 'bullets', levels: [{ level: 0, format: LevelFormat.BULLET, text: '\u2022', alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 500, hanging: 260 } } } }] }, { reference: 'numbers', levels: [{ level: 0, format: LevelFormat.DECIMAL, text: '%1.', alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 500, hanging: 320 } } } }] }] },
      sections: [{ properties: { page: { size: { width: 12240, height: 15840 }, margin: { top: 1296, bottom: 1200, left: 1296, right: 1296 } } },
        headers: { default: new Header({ children: [new Paragraph({ alignment: AlignmentType.RIGHT, children: [run('iQuanti  |  Test Reporting Agent  |  ' + meta.testId, { size: 15, color: '64748B' })] })] }) },
        footers: { default: new Footer({ children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [run('Generated automatically. All figures computed by code. Input fingerprint ' + meta.fingerprint + '.  Page ', { size: 15, color: '64748B' }), new TextRun({ children: [PageNumber.CURRENT], font: FONT, size: 15, color: '64748B' })] })] }) },
        children: out }]
    });
  }
  return { buildDocument };
});
