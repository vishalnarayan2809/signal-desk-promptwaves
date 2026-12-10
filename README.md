# Signal Desk

> **groq-live branch:** This is a separate Netlify build, not the existing static submission. Start with [live setup](LIVE-SETUP.md). The real mode runs three separate Groq reviewers and a judge against dated issuer documents and a [licensed ChartMine market indicator](https://chartmine.ai/open-data/), or an optional authorized closing-price snapshot. A server-side key enables the public, rate-limited agent mode. No judge code is required. The market indicator is not a price feed or proof of stock-relative movement. No real model call or exchange feed has been verified as part of the local test suite.
PromptWaves 2026 · “Signal in the noise” · educational Indian-equities research.

Signal Desk follows INFY against NIFTY 50. It keeps three independent evidence streams separate (filings, relative close-to-close performance, issuer news), shows a judge verdict with a forecast horizon, and lets a skeptical judge add a feed item and rerun it. A separate paper-risk model can veto exposure. The UI is a plain research ledger rather than a promo landing page.

## Start
- **Offline, no install:** open `SignalDesk.html`. This route runs the rules desk with simulation and manual price inputs. It doesn’t access a model or exchange.
- **Server, Node 20+**: `node server.cjs` then open `http://localhost:8765`. The server binds only to localhost. Rebuild the single-file version with `python3 build.py`.
- **Four-agent local run**: start Ollama with a locally installed model that supports JSON schema; then run:
  ```sh
  SIGNAL_OLLAMA_MODEL=YOUR_INSTALLED_MODEL node server.cjs
  ```
  Click **Run the desk**, then **Compare with AI**. Three reviewer calls receive only admitted typed evidence. The separate judge model selects valid reviewer indices; calibrated confidence is not claimed. Rank and forecast mapping are transparent heuristic rules. Results are validated and never drive orders. Raw feed text is not sent to Ollama. The local and Groq transports were tested with mocks; record a real run before describing either as live-verified.
- **Optional Groq review**: `python3 run-groq.py` prompts for a key without displaying or saving it, then launches a localhost-only server. Keep the key out of chat, the repo and the frontend. Use Simulation → Run the desk → Compare with AI. Three reviewers plus a judge use Groq `openai/gpt-oss-20b` with [strict JSON Schema](https://console.groq.com/docs/structured-outputs) via [Chat Completions](https://console.groq.com/docs/api-reference). Model requests send only admitted public/synthetic evidence or prior validated role decisions, not raw pasted text, manual prices, private NSE data or portfolio inputs. Requests are disabled when no key is configured; each click makes four bounded calls, subject to your Groq account limits. Review [Groq data controls](https://console.groq.com/docs/your-data) for your account. No provider is called by the static deployment. Credentials or authorization for a live run were not used in this build.
- **Private research only, subject to permission:** once authorized to use NSE data for the intended workflow, opt in with `SIGNAL_ENABLE_PRIVATE_NSE=1 node server.cjs` (combine with the model variable to run both). Choose **Private NSE history** and run. The server initializes the official NSE Bhavcopy MCP, checks the published tool schemas, requests only INFY and NIFTY 50 history over a bounded range, aligns six shared closing sessions, and exposes exact market dates and provenance. It fails closed if the schema or history is missing. This is historical end-of-day data, **not a live tick feed**. Protocol flow tested with fixtures; the real provider timed out in the build environment. It is disabled by default, and private NSE runs are excluded from the export. Never ship an enabled NSE-backed public instance without permission.
- **Manual**: provide the starting and ending closes for the same six matched sessions and the ending date. Enter only data you’re entitled to use. Input authenticity is not verified. The engine abstains without suitable inputs or if the filing postdates the observation.

## Judge script
1. Run the **46%** synthetic baseline. Open a supporting passage from the reviewer notes.
2. **Guidance scenario** → **61%**; inspect the fictional filing and why the default paper portfolio caps new exposure at ₹10,000. It is admitted from the app’s controlled simulation catalog, not presented as an actual event.
3. **Rate surprise** → **39%**. The scenario models tighter policy as an explicit stress penalty, not a universal empirical rule.
4. **Unverified rumour** → baseline **46%**; see the item in quarantine. **Embedded instruction** → **61%**, the same as the clean filing; the added instruction is excluded. Arbitrary pasted text is not automatically authenticated. Recognized corroboration of an existing catalog passage is not double counted.
5. Set current equity to ₹95,000 with a ₹100,000 high-water mark; rerun the verified update. The 61% thesis is unchanged, but the paper desk freezes new exposure. Open the cash, position/sector and stress-loss cells. Export the simulation audit.
6. If configured, replay one accepted update with the actual AI lane and record the exact model and which reviewer evidence the judge admitted. Show that an unrecognized feed item is quarantined before reaching the model.

## Evidence and guardrails
- F-01: [Infosys exchange filing, Oct 23, 2026, p.25](https://www.infosys.com/investors/documents/exchange-filings/2026/outcome-board-meeting23oct2026.pdf#page=25), guidance quote. N-01: [Infosys Newsroom](https://www.infosys.com/newsroom/press-releases.html), Oct 27 announcement paraphrased and marked issuer-only. F-03: [SEC 6-K Exhibit 99.1](https://www.sec.gov/Archives/edgar/data/1067491/000106749126000044/exv99w01.htm), opening and quarterly highlights covering deal value and free cash flow. The prototype does not crawl the news or offer broad social sentiment coverage; the news function explicitly abstains from inferring a catalyst from an uncorroborated source.
- M-01, F-02 and R-01: locally authored synthetic inputs. M-02: manual or opt-in official historical closes. [NSE official integration and conditions](https://www.nseindia.in/nse-mcp). [Exchange data policy](https://www.nseindia.in/static/market-data/nse-data-policy). [Upstox](https://upstox.com/developer/api-documentation/api-usage-policy/) and [Yahoo Finance](https://in.help.yahoo.com/kb/SLN2310.html) restrict data redistribution. Use only a licensed or organizer-authorized source for any shared real-price deployment.
- Risk: long-only educational simulation; 10% position cap, 25% sector cap, 5% peak-to-current drawdown freeze, 12% stock shock, 8% IT-sector shock. Exposures outside this single-sector exercise are treated as cash. No brokerage, investments, or real funds. The probabilities are not calibrated and have no performance claim.
- ChatGPT Dot assisted during the hackathon with design, research, code and tests. Default: rules only; optional: disclose the exact Ollama model used, or Groq / openai/gpt-oss-20b when used. Checked-in output and capture scripts are in this kit; nothing has been published or submitted.

## Verification and capture
```sh
node --test engine.test.cjs server.test.cjs nse.test.cjs ui-dom.test.cjs
```
Tests cover the risk controls, each shock path, optional-model response validation, the local HTTP pipeline, simulated NSE request/response and aligned trading days, and UI event wiring in a minimal DOM harness. The Chrome smoke test and judge capture were run in Chromium, including a narrow 390px viewport and actual audit download. Neither the real exchange adapter nor a live model request was verified. See SUBMISSION.md for the two submission gates.

## Forecast evaluation lab

Open **Forecast evaluation → Open evaluation lab → Run evaluation**. The walk-forward replay takes the preceding five matched closes, records the forecast as of that date, then checks the next five observations. Forecast windows are five sessions apart. A forecast only sees disclosures already dated on or before its as-of date; earlier dates abstain. The report shows binary Brier loss alongside a fixed 50% baseline, count and abstentions. A tie is not outperformance.

The built-in series is only a synthetic test of this calculation. To bring your own data, use licensed aligned closing observations: one row per trading session, in ascending order, header `date,infy,nifty50`. The app does not authenticate the sessions or source. All replay calculations run in your browser and do not send pasted prices to Groq or the exchange.

## Reproduce the release checks

- `npm test`: no npm packages needed for the 26 core, server and UI-wiring tests.
- `npm ci && npx playwright install chromium`: optional browser tooling. Then `npm run verify` checks generated artifacts, the core tests, desktop/mobile a11y, and the browser-to-server model flow with a mock.
- `npm run check:format`: source formatting gate; distributable files are generated, not edited.
- See [judge checklist](RUBRIC.md) for scenario inputs and expected outputs.
