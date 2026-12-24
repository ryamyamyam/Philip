/// <reference types="vite/client" />
declare const __APP_VERSION__: string;
/** Story 36.5: file names in public/body at build time. */
declare const __BODY_RENDERS__: readonly string[];

interface ImportMetaEnv {
  /** Rest-alert Worker URL (Story 6 §8.2), from the GitHub Actions variable. */
  readonly VITE_PUSH_URL?: string;
  /** Public VAPID key for rest alerts. */
  readonly VITE_PUSH_VAPID_KEY?: string;
}
