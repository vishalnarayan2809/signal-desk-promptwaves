# Netlify: Signal Desk with Groq
This branch is separate from the original PromptWaves preview. It never puts the Groq key in the browser, GitHub, build files, logs, or the history export.

1. In Netlify, link this GitHub repository using the **groq-live** branch, not main. The committed netlify.toml sets build and publish settings.
2. In **Project configuration → Environment variables**, set GROQ_API_KEY and SIGNAL_JUDGE_CODE. The other values below are only for the optional closing-price mode. Scope secrets to Functions if supported on your plan. On free plans use available scope, mark secrets as secret, and do not echo them at build time. Never paste a key or judge code into a repo, chat, screenshot, or published page. Keep the key separate from the judge code. Use a dedicated Groq project/key and its own rate/spend limits.
3. Redeploy that branch. Confirm that its status shows the real mode enabled. Visit the site, enter the separate judge code in the page, and run the desk. Confirm three reviewer results, a judge result or explicit abstention, market evidence with dates, source, and a clear mode label, and a working paper-risk veto. No model/API calls are made on page load.

| Variable | Purpose |
|---|---|
| GROQ_API_KEY | Owner adds it in Netlify. Used only by the backend. |
| SIGNAL_JUDGE_CODE | Owner creates a separate strong random code (16 to 128 characters) for testers. |
| SIGNAL_AUTHORIZED_CLOSES_JSON | Optional owner-supplied closing-price snapshot; see fields below. |
| SIGNAL_DATA_RIGHTS_CONFIRMED | For closing-price mode only. Set to yes only after confirming the right to use the data for this contest, send the derived relative return to Groq, and display that result to judges. |

## Default market evidence
The hosted model defaults to Infosys filings and issuer news plus **ChartMine's historical NIFTY 50 Fear & Greed score**. ChartMine licenses its own calculated series under CC BY 4.0; see [ChartMine's licensing page](https://chartmine.ai/open-data/) and [daily history](https://chartmine.ai/fear-and-greed-index/). The app uses only the published 0–100 score for Oct 28 and Nov 4, 2026, not the exchange prices or day returns shown elsewhere in that table. This is a dated look-back, not a live feed, a stock-relative return measurement, or a fully calibrated prediction. The last observation sets the as-of date; later evidence is excluded.

`/api/status` distinguishes `authorizedReady` (Groq and judge code configured) from `priceDataReady` (authorized closing-price mode configured). `dataMode` distinguishes market context from closing prices; it is not a claim that a model run succeeded.

## Optional snapshot requirements
Provide a JSON object with fields:
- symbol: INFY
- benchmark: NIFTY 50
- kind: historical-eod
- source: name of the licensed or otherwise permitted data source
- sourceUrl: HTTPS provenance link, no credentials, query or fragment
- license: short permission or license label suitable for display
- rows: exactly six consecutive shared, ascending trading sessions; each entry has date (YYYY-MM-DD), infy (positive number), and nifty50 (positive number). Use comparable closes that do not cross an unadjusted corporate action. The earliest row must be on or after Oct 27, 2026, to avoid using future issuer news. This deployment conservatively rejects closes newer than 30 calendar days. If testing Dec 10, Oct 28 to Nov 4 is an illustrative window to verify with a provider, not a supplied dataset.

The schema verifies basic dates, shape, and bounds, not historical accuracy, consecutiveness, data rights or regulator approval. The serve path uses a fixed dataset; it does not fetch a live quote feed. See the [NSE data policy](https://www.nseindia.in/static/market-data/nse-data-policy) and [SEBI's May 2026 circular](https://www.sebi.gov.in/legal/circulars/may-2026/norms-for-sharing-and-usage-of-price-data-for-educational-purposes_101293.html). A time lag alone is not permission. Check the license and specific contest use. Do not activate this mode with fake data or data authorized only for personal use.

The model sees short, fixed issuer evidence or a bounded piece of dated market context, not raw closes, model prompts supplied by visitors, accounts, access codes, or portfolio inputs. The page quarantines pasted unverified feed lines locally; they are not sent to the model and do not change its evidence. A static snapshot will not incorporate newly published real items without operator review. The simulation path remains available for controlled shock cases. The project discloses ChatGPT coding assistance and uses Groq GPT-OSS 20B in the optional hosted agent path.

## Local check
`node --test engine.test.cjs evaluation.test.cjs ui-dom.test.cjs live-agent.test.cjs` checks the rules, no future look-ahead, hosted request filtering, the four-role contract with a test transport, and fail-closed behavior. `node local-live.cjs` gives a local-only copy of the same handler. Use private environment configuration for a real run. The tests use invented prices and a mock transport and do not claim a real provider call, license or deployment.
