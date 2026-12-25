/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_RELEASE_VERSION?: string;
  readonly VITE_RELEASE_NAME?: string;
  readonly VITE_RELEASE_DATE?: string;
  readonly VITE_RELEASE_URL?: string;
  readonly VITE_DOWNLOAD_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
