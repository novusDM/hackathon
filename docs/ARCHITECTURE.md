# Architecture

```mermaid
flowchart LR
  A[XLSX / CSV results<br/>+ test brief] --> B[Ingest<br/>schema detection, aliases]
  B --> C[Audit<br/>10 data-quality checks]
  C --> D[Analyze<br/>deterministic statistics]
  D --> E[Decide<br/>fixed rules]
  E --> F{API key set?}
  F -- yes --> G[Narrate<br/>Claude, facts only]
  G --> H[Verify<br/>number check]
  H -- pass --> I[Publish<br/>fixed DOCX template + charts]
  H -- fail --> R[Rule-written narrative]
  F -- no --> R
  R --> I
  C -. flags .-> E
  C -. flags .-> I
```

## Components

| Component | Where it runs | Tools |
|---|---|---|
| Engine (`engine.js`) | Browser and Node, same file | Plain JavaScript, no dependencies |
| Word renderer (`report.js`) | Browser and Node | `docx` library |
| File parsing | Browser and Node | SheetJS |
| Charts | Engine emits SVG; rasterized to PNG by canvas (browser) or resvg (CLI) | none external |
| Narrative writer (`narrate.mjs`) | Netlify Function | Claude Haiku via the Anthropic API, temperature 0 |
| Hosting | Netlify static site from GitHub | no build step |

## Data flow and privacy

- The uploaded file never leaves the browser. Parsing, statistics and the DOCX are all produced client-side.
- Only a compact JSON of aggregated, pre-formatted facts (rates, lifts, p-values, flags, brief text) is sent to the model. No row-level data.
- The API key lives only in the Netlify environment.
- Usage analytics (Google Tag Manager) record which buttons are used and simple counts such as number of experiments and rows. No file names, file contents or results are sent.

## Guardrails

1. **Numbers come from code.** z-test, chi-square, t-test, Holm and power are implemented in the engine and cross-checked against SciPy.
2. **The decision comes from rules.** Critical data issue -> Investigate. Significant gain without revenue harm -> Implement. Significant loss -> Iterate. Positive but underpowered -> Retest with the required sample size.
3. **Nothing is fixed silently.** Each data issue is listed with what was found and exactly how it was treated, plus as-received versus analysed totals.
4. **AI text is verified.** Every numeric token in the model's output must match a value in the computed facts. A failing section is replaced by rule-written text and the report states how many sections passed.
5. **Reproducible.** Same input, same numbers. Each report carries an input fingerprint and engine version.
6. **Fixed structure.** One report model with nine sections feeds both the on-screen preview and the DOCX.

## Statistical methods

| Item | Method |
|---|---|
| Primary metric and rate metrics | Two-proportion z-test, two-sided, pooled standard error |
| Lift confidence interval | Log-ratio (Katz) interval |
| Several variants | Holm adjustment |
| Revenue per visitor, order value, session time | Paired t-test on daily values (visitor-level variance is not in the data) |
| Traffic split | Chi-square goodness of fit against the planned split, fails at p < 0.001 |
| Power | Normal approximation: achieved power, minimum detectable lift at 80% power, sample needed to confirm the observed lift |
