/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Address of the server, such as `https://example.onrender.com`. Empty: the app's own address. */
  readonly VITE_API_URL?: string;
}
