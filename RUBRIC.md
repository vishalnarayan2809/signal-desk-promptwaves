# Judge checklist

This maps the brief and the reported evaluation categories to reproducible checks. It is not a prediction of the organizer score.

| Category | What to inspect | What to try |
| --- | --- | --- |
| Code quality | Calculation and evidence in engine.js; provider-neutral model adjudication in reviews.cjs; retrospective evaluation in evaluation.js; browser interactivity outside those modules. Canonical HTML builds both distributable entry points. | npm run check:format; python3 build.py --check; run the source and standalone versions. |
| Problem alignment | Dated five-session INFY-vs-NIFTY 50 forecast with independently inspectable filing, market, and news views; separate judge and paper allocation cap; numbered evidence, explicit uncertainty, measured replay. | Baseline 46%. Run Guidance scenario: 61%. Run Rate surprise: 39%. Inspect F-01 and F-03 from the filing reviewer, and the dated source label. |
| Evidence and manipulation resistance | Allowlisted scenario passages; all other text remains outside model input. Source links preserve locator/date; external model outputs cannot invent a citation or place a trade. | Type a fresh unsourced assertion and rerun. Forecast remains 46%, assertion appears in Quarantine. Embedded instruction fixture leaves the clean scenario at 61% with one quarantined line. |
| Security | Bounded loopback request, restricted routes and content security policy; untrusted text rendered as text; strict response shape and no client-side credential. | Run npm test. Check that unexpected citation IDs, duplicate judge indices, bad requests and foreign origins do not lead to a result. |
| Accessibility | Keyboard skip link, visible focus, field instructions, status messages and scoped table headers. | Tab then Enter to skip to main. Open Forecast evaluation and run the example. Run npm run test:browser for axe and responsive verifications at 320, 390 and 1280 pixels. This is not a full WCAG conformance claim. |
| Testing | 26 automated tests plus three Chromium scripts; 2,000 seeded valid portfolio states and time-aware forecast replay. | npm run verify; repeat. Try negative or malformed closes, bracket the 5% drawdown limit, and compare judge citations to their register. |
| Efficiency | Zero runtime dependencies, one self-contained static file, bounded history/CSV input, and no model/network request on the public simulation. | Open the static file offline. Run the desk, try all four scenarios and export the audit. |
| Portfolio risk | 10% position cap; 25% sector cap; 5% freeze; independent stock and sector losses. | Run Guidance scenario with 24,000 IT exposure for a sector-cap case. Then set equity to ₹95,000 against a ₹100,000 high-water mark: forecast remains 61%; proposed new exposure is ₹0. |
| Forecast evaluation | Walk-forward inputs are separated from outcomes; no reuse of later-dated filings on earlier dates; benchmark is a fixed 50% call. | Load synthetic closes and inspect all four completed windows. Brier loss compares squared probability error; lower is better. The example is a mechanics test, not evidence of real market skill. |

## Deliberate limits

- Simulated prices, issuer source excerpts and a one-stock desk. Not a live quote display, broad news crawler or authenticated third-party price store.
- Locally permitted NSE end-of-day history is a separate opt-in path. Its protocol was tested against fixtures, not a real quote response in this build. Manually entered prices describe provenance as unverified.
- Optional Groq / GPT-OSS 20B or Ollama requires local setup to exercise a real model. Browser integration was verified against a mock, not a real paid request. Do not describe it as live-verified.
- Outputs are educational, uncalibrated and not involved in trading. No brokerage or payment integration.
