// Copy this file to firebase-config.js and fill in YOUR Firebase web config.
// Steps (5 minutes, needs a Google account):
// 1. https://console.firebase.google.com -> Create a project (any name).
// 2. In the project: Build -> AI Logic -> Get started -> choose "Gemini Developer API" (free tier is fine).
// 3. Project settings -> "Your apps" -> Web app (</>) -> register app -> copy the firebaseConfig object here.
// 4. App Check (REQUIRED since Firebase auto-enforced it for AI Logic on 2026-11-02):
//    either (a) delay enforcement — Firebase console -> Security -> App Check -> APIs ->
//    Firebase AI Logic row -> delay enforcement (latest possible date: 2027-01-21), no code change;
//    or (b) proper fix — create a reCAPTCHA Enterprise key in Google Cloud, register the web app
//    under Security -> App Check -> Apps, and paste the site key below as recaptchaEnterpriseSiteKey.
//    Without (a) or (b), cloud calls are rejected with 401 "Firebase App Check token is invalid"
//    and the app falls back to the local engine (it never hard-fails).
// Without this file the app still works: on-device Gemini Nano + local fallback.
export const firebaseConfig = {
  apiKey: "",
  authDomain: "",
  projectId: "",
  appId: "",
  // Optional: reCAPTCHA Enterprise site key for App Check (see step 4b). Leave out if delaying enforcement.
  recaptchaEnterpriseSiteKey: "",
};
