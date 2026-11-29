import { initializeApp, getApps, getApp } from "firebase/app";
import { initializeAppCheck, ReCaptchaV3Provider } from "firebase/app-check";
import { connectFirestoreEmulator, getFirestore } from "firebase/firestore";
import { connectAuthEmulator, getAuth } from "firebase/auth";

/**
 * Project id used by the emulators, the seed scripts and the client
 * when running locally. Kept distinct from any real project so a
 * local-only run can never be pointed at cloud data by accident.
 */
export const LOCAL_PROJECT_ID = "puente-local";

const useEmulatorFlag = process.env.NEXT_PUBLIC_FIREBASE_USE_EMULATOR === "true";

/**
 * In local-only mode the emulators authenticate nothing, so no real
 * credentials are needed — but the Auth SDK still refuses to construct
 * without a non-empty apiKey (`auth/invalid-api-key`). Supplying
 * placeholders means trying PUENTE on your own documents needs no
 * Firebase project at all, which is the whole point of that mode.
 */
const firebaseConfig = useEmulatorFlag
  ? {
      apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY || "emulator-local",
      authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN || `${LOCAL_PROJECT_ID}.firebaseapp.com`,
      projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || LOCAL_PROJECT_ID,
      storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET || `${LOCAL_PROJECT_ID}.appspot.com`,
      messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID || "0",
      appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID || "1:0:web:emulator-local",
    }
  : {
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
export const useEmulator = useEmulatorFlag;

export const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
export const db = getFirestore(app);
export const auth = getAuth(app);

if (useEmulator) {
  connectFirestoreEmulator(db, "127.0.0.1", 8089);
  connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true });
}

// Firebase AI Logic requires App Check on firebaseml.googleapis.com. A
// debug token registered for this app in the Firebase console is used
// here instead of a production attestation provider like reCAPTCHA —
// adequate for a public fictional-data demo, not for real use, and not
// a secret. See TECHNICAL.md's gap list.
//
// Runs in local-only mode too, deliberately. App Check gates the AI
// Logic endpoint, which has no emulator and is reached over the network
// either way; skipping it locally made cloud inference fail 401 while
// on-device kept working — the same invisible breakage that hid the
// original App Check bug.
//
// Client-only: initializeAppCheck touches `self`/`window` and must not
// run during Next.js's server-side build/render.
if (typeof window !== "undefined" && process.env.NEXT_PUBLIC_FIREBASE_APPCHECK_DEBUG_TOKEN) {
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
