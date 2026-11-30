// HybridNotes hybrid inference engine — the heart of the #BuildHybridAI entry.
//
// Tier 1 (on-device): Chrome Prompt API / Gemini Nano (window.LanguageModel).
//   Private, free, offline. Used first whenever available.
// Tier 2 (cloud): Firebase AI Logic -> Gemini cloud models.
//   Used when on-device is unavailable or the input is long/complex.
//   Requires the user's own Firebase config (see firebase-config.example.js).
// Tier 3 (local algorithmic): pure-JS extractive summarizer (localEngine.js).
//   Always available, zero setup — the app never hard-fails.
//
// Routing policy (deterministic, in code — not left to an LLM):
//   - task=summarize and chars <= 4000 and Nano available  -> Tier 1
//   - Nano unavailable or input long                        -> Tier 2 (if configured)
//   - cloud not configured / fails                          -> Tier 3
// The UI always shows which tier produced the answer and why.

import { summarizeLocal, keywordsLocal } from "./localEngine.js";

const NANO_CHAR_LIMIT = 4000;

export async function nanoAvailability() {
  try {
    const LM = globalThis.LanguageModel;
    if (!LM || typeof LM.availability !== "function") return "unavailable";
    return await LM.availability(); // 'available' | 'downloadable' | 'downloading' | 'unavailable'
  } catch {
    return "unavailable";
  }
}

async function runNano(prompt, onProgress) {
  const LM = globalThis.LanguageModel;
  const session = await LM.create({
    expectedInputs: [{ type: "text", languages: ["en", "zh"] }],
    expectedOutputs: [{ type: "text", languages: ["en", "zh"] }],
    monitor(m) {
      if (onProgress) m.addEventListener("downloadprogress", (e) => onProgress(e.loaded));
    },
  });
  try {
    return await session.prompt(prompt);
  } finally {
    if (session.destroy) session.destroy();
  }
}

let cloudModelPromise = null;
async function runCloud(prompt) {
  if (!cloudModelPromise) {
    cloudModelPromise = (async () => {
      const cfgMod = await import("../firebase-config.js").catch(() => null);
      const cfg = cfgMod && cfgMod.firebaseConfig;
      if (!cfg || !cfg.apiKey) throw new Error("cloud-not-configured");
      const { initializeApp } = await import("https://www.gstatic.com/firebasejs/12.2.0/firebase-app.js");
      const app = initializeApp(cfg);
      // App Check (optional, needs a reCAPTCHA Enterprise site key in firebase-config.js):
      // Firebase has enforced App Check for AI Logic since 2026-11-02 — without a
      // valid App Check token the generateContent call is rejected with 401
      // ("Firebase App Check token is invalid"). When no key is configured we skip
      // this and the call fails over to the local fallback; see README for the
      // two console-side fixes (delay enforcement, or set up reCAPTCHA Enterprise).
      if (cfg.recaptchaEnterpriseSiteKey) {
        const { initializeAppCheck, ReCaptchaEnterpriseProvider } = await import(
          "https://www.gstatic.com/firebasejs/12.2.0/firebase-app-check.js"
        );
        initializeAppCheck(app, {
          provider: new ReCaptchaEnterpriseProvider(cfg.recaptchaEnterpriseSiteKey),
          isTokenAutoRefreshEnabled: true,
        });
      }
      const { getAI, getGenerativeModel, GoogleAIBackend } = await import(
        "https://www.gstatic.com/firebasejs/12.2.0/firebase-ai.js"
      );
      const ai = getAI(app, { backend: new GoogleAIBackend() });
      // Model note (2026-11-27): gemini-2.5-flash is retired for new users
      // (API returns 404 "no longer available to new users"); the current
      // working Flash model on this project is gemini-3-flash-preview
      // (verified live, see README test evidence).
      return getGenerativeModel(ai, { model: "gemini-3-flash-preview" });
    })();
  }
  const model = await cloudModelPromise;
  const res = await model.generateContent(prompt);
  return res.response.text();
}

const PROMPTS = {
  summarize: (t) =>
    `Summarize the following text in at most 3 concise sentences, keeping the original language of the text:\n\n${t}`,
  keypoints: (t) =>
    `Extract the key points of the following text as a short bullet list (max 6 bullets), in the text's original language:\n\n${t}`,
  rewrite: (t) =>
    `Rewrite the following text to be clearer and more concise, keeping its original language and meaning:\n\n${t}`,
};

export async function runHybrid(task, text, hooks = {}) {
  const prompt = (PROMPTS[task] || PROMPTS.summarize)(text);
  const nano = await nanoAvailability();

  if (nano === "available" && text.length <= NANO_CHAR_LIMIT) {
    try {
      const out = await runNano(prompt, hooks.onDownloadProgress);
      return { text: out, tier: "on-device", why: "Gemini Nano available and input within on-device limit — private, offline, free." };
    } catch (e) {
      hooks.onTierFail && hooks.onTierFail("on-device", e);
    }
  }

  try {
    const out = await runCloud(prompt);
    return {
      text: out,
      tier: "cloud",
      why:
        nano !== "available"
          ? "On-device model not available in this browser — routed to Firebase AI Logic (Gemini cloud)."
          : "Input exceeds the on-device limit — routed to Firebase AI Logic (Gemini cloud) for quality.",
    };
  } catch (e) {
    hooks.onTierFail && hooks.onTierFail("cloud", e);
  }

  if (task === "summarize") {
    return { text: summarizeLocal(text, 3), tier: "local-fallback", why: "No AI tier reachable — pure-JS extractive summary, computed locally." };
  }
  if (task === "keypoints") {
    const kws = keywordsLocal(text, 8);
    const s = summarizeLocal(text, 4);
    return { text: `Key terms: ${kws.join(", ")}\n\n${s}`, tier: "local-fallback", why: "No AI tier reachable — local keyword + extractive fallback." };
  }
  return { text: summarizeLocal(text, 5), tier: "local-fallback", why: "Rewrite needs an AI tier; showing a condensed local version instead." };
}

export { nanoAvailability as checkNano };
