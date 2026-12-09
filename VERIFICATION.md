# Verification record

- Node: 18 tests passed, including forecast, paper risk caps, evidence admission, malformed data, and model transport validation.
- Chromium: tested the standalone entry point, scenario reruns, a citation jump, drawdown freeze, manual-price state and 390px layout.
- Chromium server flow: all three reviewer outcomes and the judge rendered against a mocked Groq endpoint; private input stayed excluded.
- Demo capture: Chromium generated the included screenshots and walkthrough. The sample audit was exported using the actual UI and checked for the expected 61% forecast with the paper drawdown freeze.
- Provider tests: Groq and Ollama use test doubles in the suite. No real upstream model response is claimed. The optional NSE EOD integration is tested against fixtures; this package has no live-price feed or implied license.
- The static preview is public. No contest submission is claimed.
