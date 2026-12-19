export type MountName = 'cache' | 'files';

/** What the page is told about the app and its two storages, as it happens. */
export type StorageEvent =
  /** The app's process: gone, coming up, or running with this in its storages. */
  | { type: 'app'; state: 'off' | 'starting' }
  | { type: 'app'; state: 'on'; keys: Record<MountName, string[]> }
  | { type: 'saved'; mount: MountName; key: string }
  | { type: 'removed'; mount: MountName; key: string }
  | { type: 'read'; mount: MountName; key: string; found: boolean };
