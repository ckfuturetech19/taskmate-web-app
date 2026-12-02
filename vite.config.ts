import { defineConfig, loadEnv, ViteDevServer } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";
import { componentTagger } from "lovable-tagger";
import { mkdirSync, writeFileSync } from "fs";

const buildFirebaseConfigScript = (mode: string) => {
  const env = { ...loadEnv(mode, process.cwd(), "VITE_"), ...process.env };
  const config = {
    apiKey: env.VITE_FIREBASE_API_KEY || "",
    authDomain: env.VITE_FIREBASE_AUTH_DOMAIN || "",
    projectId: env.VITE_FIREBASE_PROJECT_ID || "",
    storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET || "",
    messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID || "",
    appId: env.VITE_FIREBASE_APP_ID || "",
    measurementId: env.VITE_FIREBASE_MEASUREMENT_ID || "",
  };

  return `// Firebase configuration for service worker (generated from VITE_FIREBASE_* env vars)
const firebaseConfig = ${JSON.stringify(config, null, 2)};
`;
};

// Plugin to serve and emit firebase-config.js dynamically from environment variables
const generateFirebaseConfig = (mode: string) => {
  return {
    name: "generate-firebase-config",
    configureServer(server: ViteDevServer) {
      server.middlewares.use((req, res, next) => {
        const urlPath = req.url?.split("?")[0];
        if (urlPath === "/firebase-config.js") {
          res.setHeader("Content-Type", "application/javascript; charset=utf-8");
          res.end(buildFirebaseConfigScript(mode));
          return;
        }
        next();
      });
    },
    closeBundle() {
      const distDir = path.resolve(__dirname, "dist");
      mkdirSync(distDir, { recursive: true });
      writeFileSync(
        path.join(distDir, "firebase-config.js"),
        buildFirebaseConfigScript(mode),
        "utf-8"
      );
    },
  };
};

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => ({
  server: {
    host: "::",
    port: 8080,
  },
  plugins: [
    generateFirebaseConfig(mode),
    react(),
    mode === "development" && componentTagger(),
  ].filter(Boolean),
  // Dev only: pre-bundle these up front so a lazily-discovered dependency does not trigger a mid-session re-optimise (504 on the first route that uses it).
  optimizeDeps: {
    include: ["@radix-ui/react-alert-dialog", "@radix-ui/react-dropdown-menu", "@radix-ui/react-dialog", "@tiptap/react", "@tiptap/starter-kit", "@tiptap/extension-task-list", "@tiptap/extension-task-item", "@tiptap/extension-placeholder", "lottie-web/build/player/lottie_light"],
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
}));
