// =========================================================
// The last copy of the account's data, kept on the device in IndexedDB.
//
// Two jobs: the app opens instantly from this copy while a fresh one loads in
// the background, and it opens at all when there is no network. IndexedDB
// rather than localStorage because a year of tasks and logs outgrows
// localStorage's ~5 MB, and because it does not block the main thread.
//
// Every failure here is swallowed. A missing cache costs a slower boot, never
// a broken one.
// =========================================================

const DB_NAME = "qalamchi";
const STORE = "snapshots";
const VERSION = 1;

export interface Snapshot {
  savedAt: string;
  profile: unknown;
  collections: Record<string, unknown[]>;
}

function open(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === "undefined") return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, VERSION);
      req.onupgradeneeded = () => {
        if (!req.result.objectStoreNames.contains(STORE)) req.result.createObjectStore(STORE);
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
      req.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function loadSnapshot(userId: string): Promise<Snapshot | null> {
  const db = await open();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const req = db.transaction(STORE, "readonly").objectStore(STORE).get(userId);
      req.onsuccess = () => resolve((req.result as Snapshot | undefined) ?? null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function saveSnapshot(userId: string, snapshot: Snapshot): Promise<void> {
  const db = await open();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE, "readwrite");
      tx.objectStore(STORE).put(snapshot, userId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
      tx.onabort = () => resolve();
    } catch {
      resolve();
    }
  });
}

/** Signing out takes the account's data off the device with it. */
export async function clearSnapshot(userId: string): Promise<void> {
  const db = await open();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE, "readwrite");
      tx.objectStore(STORE).delete(userId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}
