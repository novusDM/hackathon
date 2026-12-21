# Test Reporting Agent

AI Hackathon 2026. Raw A/B or multivariate test data in, a standardized, decision-ready Word report out, with no manual steps.

**Design rule: the language model never touches a number.** Code computes every statistic, audits the data, and picks the recommendation. The model only words the narrative, and its text is rejected unless every number in it matches a computed value.

## Try it (no setup)

Open https://iquantihackathon.netlify.app/, tap **Use hackathon sample data**, pick an experiment, tap **Download this report (DOCX)**.
Tap **Try the trap** for a synthetic test where the variant "wins" at p < 0.0001 but the traffic split is broken: the agent refuses to recommend it.
You can also drop in your own XLSX or CSV, with the brief as a sheet in the workbook or pasted as text.

## Run it yourself

```bash
git clone https://github.com/novusDM/hackathon && cd hackathon
npm install
node cli.js                                   # all four sample experiments -> reports/*.docx
node cli.js path/to/data.xlsx --out out       # your own workbook
node cli.js samples/illustrative_aggregate.csv --brief samples/illustrative_brief.txt
```

Web app locally: `npx serve public` (rule-written narrative), or `npx netlify dev` with `ANTHROPIC_API_KEY` set for the AI narrative.

Deploy: connect this repo to Netlify. `netlify.toml` sets everything. Add `ANTHROPIC_API_KEY` as an environment variable to switch the AI narrative on. Without a key the agent still runs end to end.

## What it does

| Stage | What happens | Done by |
|---|---|---|
| Ingest | Reads XLSX or CSV, finds the results table and brief by their columns, accepts a text brief | Code |
| Audit | Label mismatches, duplicates, impossible values, missing days, missing metrics, out-of-window dates, traffic split mismatch, short duration, low power | Code |
| Analyze | Lift, two-proportion z-test, confidence intervals, Holm correction for multiple variants, power, paired t-tests for revenue and time metrics, device segments, trend | Code |
| Decide | Implement, Iterate, Retest or Investigate from fixed rules, shown as a pass/fail decision trace. Any critical data issue forces Investigate. A rollout needs practical as well as statistical significance (default 2% minimum lift, configurable) | Code |
| Narrate | Executive summary, insights, business impact, next steps | Claude (or rules if no key) |
| Verify | Every number in the AI text must exist in the computed facts with the right sign, and the text may not contradict the decision, or that section falls back to rule-written text | Code |
| Publish | Fixed nine-section DOCX with charts and a data-quality log | Code |

## Inputs it accepts

| Input | Formats |
|---|---|
| Test results | XLSX, XLS, CSV (also XLSM, ODS, TSV). Daily or aggregated, one or many experiments per file |
| Test brief | A sheet in the workbook, a DOCX or TXT file, or the on-screen form (all fields from section 5.1 of the challenge: name, objective, hypothesis, audience, traffic allocation, variant descriptions, dates, platform, device, region) |
| Output | DOCX (PDF through the browser print button) |

Shapes it handles (all in `samples/stress/`, run `node test/stress.js samples/stress`): renamed columns and A/B labels, title rows above the header, total rows, weekly data, any segment column (device, user type, region), roll-up rows mixed with detail rows, rate-only files, one column group per variant, one sheet per experiment, semicolon-delimited CSV, junk values, and a 43,800-row file (analysed in about half a second).

Required columns: variant, visitors, conversions (or a conversion rate). Column names are matched by alias (for example visitors, users or sessions). A missing brief or metric is reported, not guessed. The site also has a **Submission pack** tab with every deliverable in one place.

## Report structure (identical every run)

1. Executive Summary 2. Experiment Overview 3. Performance Summary 4. Statistical Analysis 5. Key Findings & Insights 6. Business Impact 7. Recommendations & Next Steps 8. Data Quality & Limitations 9. Method & Reproducibility

## Results on the supplied data

| Test | Result | Recommendation |
|---|---|---|
| EXP-001 Checkout button | +17.39% lift, p < 0.0001 | Implement |
| EXP-002 Homepage hero | B +4.33%, adjusted p = 0.2312; C -1.86% | Retest B, drop C |
| EXP-003 Pricing layout | -15.47% lift, p < 0.0001 | Iterate, keep control |
| EXP-004 Sign-up form | 4 critical data issues found | Investigate further |

Statistics were cross-checked against SciPy (`test/crosscheck.py`): z, p-values, chi-square and paired t-tests agree to at least 10 significant figures.

## Files

- `public/engine.js` analysis engine, data audit, decision rules, charts, report model (no dependencies)
- `public/report.js` Word renderer
- `public/app.js`, `public/index.html` web app
- `netlify/functions/narrate.mjs` AI narrative writer
- `cli.js` command line runner
- `reports/` generated sample reports
- `docs/ARCHITECTURE.md`, `docs/SUMMARY.md`
