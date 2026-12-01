/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** websocket origin of the backend, e.g. wss://api.example.com (no path) */
  readonly VITE_WS_ORIGIN?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
