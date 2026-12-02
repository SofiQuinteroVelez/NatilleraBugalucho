"use client";

import { getApp, getApps, initializeApp } from "firebase/app";
import { connectAuthEmulator, getAuth } from "firebase/auth";
import { connectFirestoreEmulator, getFirestore } from "firebase/firestore";

// Los valores de respaldo solo permiten compilar (`next build`) sin .env.local;
// en el navegador se usan siempre las variables reales.
const config = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY || "sin-configurar",
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || "demo-natillera",
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
};

const yaIniciada = getApps().length > 0;
export const app = yaIniciada ? getApp() : initializeApp(config);
export const auth = getAuth(app);
export const db = getFirestore(app);

if (!yaIniciada && process.env.NEXT_PUBLIC_USE_EMULATORS === "true") {
  connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true });
  connectFirestoreEmulator(db, "127.0.0.1", 8080);
}
