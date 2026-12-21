# Summary Note: Test Reporting Agent

## Approach
Analysts lose hours assembling test reports, and a language model asked to "read the data and write the report" will produce fluent numbers that nobody can trust. We split the job. Deterministic code does everything that must be right: ingestion, a data-quality audit, the statistics, and the recommendation. The language model does the one thing it is best at, wording, and its output is checked against the computed facts before it is allowed into the report. The result is a fixed nine-section Word report, with charts, an executive summary and a data-quality log, produced in a few seconds from a raw workbook.

## What it showed on the supplied data
- EXP-001: Implement. +17.39% lift (95% CI +12.02% to +23.01%), p < 0.0001, with revenue per visitor up 18.08%.
- EXP-002: Retest. Variant B +4.33% but not significant after Holm correction (adjusted p = 0.2312); only 35% power. Engagement improved significantly, so B is worth a properly sized retest without C.
- EXP-003: Iterate. Variant B is significantly worse (-15.47%), keep control.
- EXP-004: Investigate. The agent found three variant label spellings, a duplicate row, a row with more conversions than visitors, two missing days for the variant, blank revenue, partly blank bounces, and a failed traffic split check, and refused to call a winner.

## Assumptions
- The primary metric is conversions divided by visitors. Visitors are independent between variants.
- The confidence level comes from the brief (95% if absent). Tests are two-sided.
- A rollout needs practical as well as statistical significance: the default minimum practical lift is 2% relative and is configurable.
- With daily aggregates only, revenue and time metrics are tested on day-level values.
- Variant labels that differ only in spelling ("B", "variant_b", "Variant B") are the same variant; this is always reported.
- Exact duplicate rows and rows with impossible values are excluded from the analysis and listed in the report.

## Limitations
- Frequentist fixed-horizon tests only; no sequential or Bayesian analysis, so peeking is not corrected for.
- Segment results (device, user type, region or any other category column) are exploratory and not corrected for multiple comparisons.
- Business projections extrapolate test traffic and are not a forecast.
- AI wording varies slightly between runs; numbers and structure do not.
- Output is DOCX (PDF through the browser print button).

## Next steps
- Connect directly to testing and analytics platforms instead of file upload.
- Add visitor-level data support, CUPED variance reduction and sequential testing.
- Portfolio view across experiments and clients, since every report shares one structure.
- Let analysts set house thresholds (confidence level, guardrail metrics, minimum test length).

## Business value
Test reporting today is manual and the format varies by team. This produces a report in seconds, in one structure, and catches data problems that are easy to miss by eye. We could not find a verified internal figure for analyst hours per report, so we do not quote one. As an illustration only: at an assumed 3 hours per report, every 10 reports automated returns about 30 analyst hours to insight work.
