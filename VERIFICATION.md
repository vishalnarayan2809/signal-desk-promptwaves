# Revision verification record

1. Run `npm run check:format`, then `npm run verify`. The verification command checks both generated standalone entry points against canonical source, runs 26 Node checks, then tests the app in Chromium.
2. Node verifies both forecast directions, 2,000 deterministic risk states, malformed and time-ordered price input, no future-price leakage, protocol fixtures, constrained-model response checks and HTTP controls.
3. Chromium covers clickable evidence, scenario and drawdown reruns, manual-closes state, actual audit export, and the full model UI with a mocked Groq transport. The accessibility script includes keyboard skip navigation, changed-input/error feedback, no page-wide horizontal overflow and axe checks at 1280, 390 and 320 CSS pixels.
4. The 47-second captioned walkthrough and four screenshots in the release kit come from the rendered browser. Its scenario and evaluation numbers are synthetic.
5. Verification does not include an organizer rescore, a real-model request, a licensed live market feed, or a complete manual accessibility audit.
