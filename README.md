# HybridNotes — private notes, hybrid AI

A #BuildHybridAI 2026 entry (Google / Devpost, deadline 2026-11-30 22:00 UTC).
Built by Lesvere.

## What it does
Paste any note, meeting record, or article. HybridNotes summarizes it, extracts key points,
or rewrites it clearly — choosing the cheapest, most private engine that can do the job:

| Tier | Engine | When it runs | Cost / privacy |
|---|---|---|---|
| 1 | **Gemini Nano on-device** (Chrome Prompt API) | Available in browser and input ≤ 4,000 chars | Free, offline, text never leaves the device |
| 2 | **Firebase AI Logic → Gemini cloud** | On-device unavailable, or input long | Cloud quality; needs your own Firebase config |
| 3 | **Local algorithmic fallback** (pure JS) | No AI tier reachable | Always works, zero setup — extractive summary computed in-page |

The UI always shows **which tier answered and why**. Routing is deterministic code, not an LLM guess.

## Run it (zero setup)
```bash
cd hybrid-notes
python3 -m http.server 8000
# open http://localhost:8000 — Tier 1 (in Chrome with Prompt API) and Tier 3 work immediately
```

## Enable the cloud tier (5 minutes, needs a Google account)
1. https://console.firebase.google.com → create a project.
2. Build → **AI Logic** → Get started → **Gemini Developer API** (free tier is fine).
3. Project settings → Your apps → Web (`</>`) → register the app.
4. Copy `firebase-config.example.js` to `firebase-config.js` and paste your config values.
5. **App Check — required since 2026-11-02** (Firebase auto-enforces it for AI Logic; without it
   cloud calls fail with `401 "Firebase App Check token is invalid"`). Pick one:
   - (a) Quick unblock: console → Security → App Check → APIs → Firebase AI Logic row → delay
     enforcement (latest possible date 2027-01-21). No code change.
   - (b) Proper fix: create a reCAPTCHA Enterprise key in Google Cloud, register the web app under
     Security → App Check → Apps, and paste the site key as `recaptchaEnterpriseSiteKey` in
     `firebase-config.js`. The app initializes App Check automatically when the key is present.
6. Reload the page — long inputs now route to Gemini cloud via Firebase AI Logic.

## Files
- `index.html` — UI (single page, no build step)
- `src/hybrid.js` — the three-tier routing engine (Firebase AI Logic via CDN ES modules)
- `src/localEngine.js` — Tier-3 extractive summarizer + keyword extraction (EN + CJK), tested in Node
- `firebase-config.example.js` — config template

## Known limitations (honest)
- Tier 3 is extractive: it selects the most informative original sentences; it cannot paraphrase,
  and its CJK keyword extraction (character bigrams) is approximate.
- Tier 1 availability depends on the visitor's Chrome build and hardware (Gemini Nano rollout).
- Rewrite in Tier 3 degrades to a condensed version; true rewriting needs Tier 1 or 2.

## Test evidence
`localEngine.js` verified in Node on EN and ZH samples: correct sentence splitting,
sensible 3-sentence extractive summary, sensible keywords; empty/short inputs handled.
Pages served and checked over HTTP (200) on 2026-11-26.

### Cloud-tier live test — 2026-11-27 (real Chromium, headless, this VM)
- Input: 87,982 chars / 13,342 words (Wikipedia "Artificial intelligence" article) — far over the
  4,000-char on-device limit, so routing must pick the cloud tier.
- Gemini Nano: `unavailable` in this Chrome (on-device AI disabled) — correct trigger for cloud routing.
- Result: **cloud tier did NOT return a Gemini answer** — two real bugs found:
  1. **SDK version (FIXED 2026-11-27):** the code imported `firebase-ai.js` from SDK `11.0.0`,
     but that module only exists from SDK `12.0.0` (11.x still shipped it as `firebase-vertexai.js`).
     The dynamic import 404'd, so the cloud tier could never load. Bumped both CDN imports to
     `12.2.0` (verified `getAI` / `getGenerativeModel` / `GoogleAIBackend` are exported there);
     after the fix both SDK modules load with HTTP 200 in the browser.
  2. **App Check enforcement (NEEDS a console action, not a code fix):** with the SDK fixed, the
     browser reached the real endpoint
     `POST firebasevertexai.googleapis.com/v1beta/projects/lesvere-hybrid-notes/models/gemini-2.5-flash:generateContent`
     and got `401 Unauthorized — "Firebase App Check token is invalid"`. Cause: Firebase has
     automatically enforced App Check for AI Logic since **2026-11-02** (project created 2026-11-26,
     so enforcement is on by default) and no App Check provider is configured for this project.
     Fix is console-side: either delay enforcement (Security → App Check → APIs → Firebase AI Logic,
     latest 2027-01-21) or set up reCAPTCHA Enterprise and paste the site key into
     `firebase-config.js` (the code already initializes App Check when the key is present).
     A direct Gemini Developer API call was also tried: `403 PERMISSION_DENIED` — the Generative
     Language API is not enabled in this project, so that path needs the console too.
- Fallback verified working: with the cloud tier failing, the app answered in **~0.5–64 s**
  (64 s was the API round-trip timing out on the 401) with **Tier 3 local-fallback** — a correct
  extractive summary ("It has been a part of AI from the beginning. Generative AI features added
  to Google Search include AI Overviews in May 2024 and AI Mode in May 2025…").
- Environment notes: the test ran in real headless Chromium (Playwright chromium-1255) against a
  local `python3 -m http.server` on port 8000; the VM's browser-tab route could not reach the VM's
  localhost, so the in-browser tab test was replaced by the headless-Chromium run (same engine).
  The VM's Chrome needed a local forward proxy + `--ignore-certificate-errors` to reach the
  internet (egress proxy does TLS interception) — a test-environment quirk, not an app issue.
- Status at end of 2026-11-27 morning: Tier 1 (Nano) and Tier 3 (local fallback) verified
  working; Tier 2 (cloud) blocked on App Check — resolved later the same day, see below.

### Cloud-tier retest — 2026-11-27 (after App Check was set to Unenforced)
- The project owner set Firebase AI Logic's App Check mode to **Unenforced (monitoring only)**
  in the console; after ~10 minutes of propagation the 401s stopped.
- Direct calls to the same endpoint the SDK uses
  (`POST firebasevertexai.googleapis.com/v1beta/projects/lesvere-hybrid-notes/models/<model>:generateContent`,
  project web apiKey, no App Check token) then showed:
  1. `gemini-2.5-flash` → **404 "no longer available to new users"** (retired for new projects).
  2. `gemini-3-flash-preview` → **200, real Gemini answer in ~3.4 s**: a correct 3-sentence
     summary of the hybrid-AI sample paragraph. **Tier 2 cloud is now verified working.**
- `src/hybrid.js` was updated accordingly: model `gemini-2.5-flash` → `gemini-3-flash-preview`.
- Note: the 404 message's suggested `gemini-3.8-flash` hung (no response) from this network,
  and `gemini-flash-latest` alternated 500 "high demand" / timeouts; `gemini-3-flash-preview`
  answered fast and consistently, so it is the pinned model.
