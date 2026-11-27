// Firebase configuration read strictly from environment variables (or runtime window.__FIREBASE_CONFIG__)
export const getFirebaseConfig = () => {
  const hasImportMeta = typeof import.meta !== 'undefined';
  const windowConfig =
    typeof window !== 'undefined' ? (window as any).__FIREBASE_CONFIG__ : undefined;

  const config = {
    apiKey:
      (hasImportMeta && import.meta.env?.VITE_FIREBASE_API_KEY) ||
      windowConfig?.apiKey ||
      "",

    authDomain:
      (hasImportMeta && import.meta.env?.VITE_FIREBASE_AUTH_DOMAIN) ||
      windowConfig?.authDomain ||
      "",

    projectId:
      (hasImportMeta && import.meta.env?.VITE_FIREBASE_PROJECT_ID) ||
      windowConfig?.projectId ||
      "",

    storageBucket:
      (hasImportMeta && import.meta.env?.VITE_FIREBASE_STORAGE_BUCKET) ||
      windowConfig?.storageBucket ||
      "",

    messagingSenderId:
      (hasImportMeta && import.meta.env?.VITE_FIREBASE_MESSAGING_SENDER_ID) ||
      windowConfig?.messagingSenderId ||
      "",

    appId:
      (hasImportMeta && import.meta.env?.VITE_FIREBASE_APP_ID) ||
      windowConfig?.appId ||
      "",

    measurementId:
      (hasImportMeta && import.meta.env?.VITE_FIREBASE_MEASUREMENT_ID) ||
      windowConfig?.measurementId ||
      "",
  };

  if (typeof window !== 'undefined' && (!config.apiKey || !config.projectId)) {
    console.warn(
      'Missing Firebase environment configuration (VITE_FIREBASE_API_KEY / VITE_FIREBASE_PROJECT_ID). Ensure .env or hosting environment variables are set.'
    );
  }

  return config;
};

export const firebaseConfig = getFirebaseConfig();
