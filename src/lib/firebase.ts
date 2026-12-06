import { initializeApp } from 'firebase/app';
import { getDatabase, ref, type Database, type DatabaseReference } from 'firebase/database';

const env = import.meta.env;

const config = {
  apiKey: env.VITE_FIREBASE_API_KEY,
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
  databaseURL: env.VITE_FIREBASE_DATABASE_URL,
  projectId: env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: env.VITE_FIREBASE_APP_ID,
};

function init(): { db: Database | null; error: string | null } {
  if (!config.apiKey || !config.databaseURL) return { db: null, error: null };
  try {
    return { db: getDatabase(initializeApp(config)), error: null };
  } catch (e) {
    console.error(e);
    return { db: null, error: (e as Error).message };
  }
}

const initResult = init();
export const db = initResult.db;
export const firebaseInitError = initResult.error;
export const isFirebaseConfigured = db !== null;

export const GAME_ID = (env.VITE_GAME_ID || 'default').replace(/[.#$[\]/]/g, '_');

export const ADMIN_PIN = env.VITE_ADMIN_PIN ?? '';

/** Reference inside the current game room: games/{GAME_ID}/{path}. */
export function gameRef(path = ''): DatabaseReference {
  if (!db) throw new Error('Firebase is not configured.');
  return ref(db, `games/${GAME_ID}${path ? `/${path}` : ''}`);
}

export function rootRef(path: string): DatabaseReference {
  if (!db) throw new Error('Firebase is not configured.');
  return ref(db, path);
}
