import { initializeApp, getApps, getApp } from "firebase/app";
import { initializeAppCheck, ReCaptchaV3Provider } from "firebase/app-check";
import { connectFirestoreEmulator, getFirestore } from "firebase/firestore";
import { connectAuthEmulator, getAuth } from "firebase/auth";

const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
};

/**
 * Local-only mode. Running `next dev` does NOT by itself keep data on
 * your machine: without this flag the client talks to the real
 * Firestore project named in .env.local, which for this repo is a shared
 * demo project whose account passwords are published. Set
 * NEXT_PUBLIC_FIREBASE_USE_EMULATOR=true (and run `npm run emulators`)
 * to point Firestore and Auth at localhost instead, so nothing written
 * while testing leaves the machine.
 *
 * Note this covers storage only. Firebase AI Logic has no emulator: if
 * the SDK routes a generation to the cloud, the document text still goes
 * to the Gemini Developer API. The badge on each generated draft reports
 * which path actually ran.
 */
export const useEmulator = process.env.NEXT_PUBLIC_FIREBASE_USE_EMULATOR === "true";

export const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
export const db = getFirestore(app);
export const auth = getAuth(app);

if (useEmulator) {
  connectFirestoreEmulator(db, "127.0.0.1", 8089);
  connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true });
}

// Firebase AI Logic requires App Check (the Firebase Hybrid AI Hackathon
// rules say so explicitly, and explicitly accept a debug token in
// submissions instead of a production attestation provider like
// reCAPTCHA). A debug token registered for this app in the Firebase
// console is embedded here — fine for a public fictional-data demo, not
// a secret. Client-only: initializeAppCheck touches `self`/`window` and
// must not run during Next.js's server-side build/render.
if (!useEmulator && typeof window !== "undefined" && process.env.NEXT_PUBLIC_FIREBASE_APPCHECK_DEBUG_TOKEN) {
  (self as unknown as { FIREBASE_APPCHECK_DEBUG_TOKEN?: string }).FIREBASE_APPCHECK_DEBUG_TOKEN =
    process.env.NEXT_PUBLIC_FIREBASE_APPCHECK_DEBUG_TOKEN;
  initializeAppCheck(app, {
    // Unused while FIREBASE_APPCHECK_DEBUG_TOKEN is set — the SDK uses the
    // debug provider instead — but initializeAppCheck still requires a
    // syntactically valid provider argument.
    provider: new ReCaptchaV3Provider("unused-in-debug-mode"),
    isTokenAutoRefreshEnabled: true,
  });
}
