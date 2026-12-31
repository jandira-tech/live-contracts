/**
 * The reader's shelf: agreements kept whole in this browser's IndexedDB. Nothing is
 * sent anywhere. localStorage would refuse a long agreement (about 5 MB in all).
 */
export interface SavedAgreement {
  id: string;
  title: string;
  filer: string;
  citation: string;
  filingUrl: string;
  truncated: boolean;
  html: string;
  savedAt: number;
}

const STORE = 'agreements';

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const r = indexedDB.open('live-contracts', 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE, { keyPath: 'id' });
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}

async function run<T>(mode: IDBTransactionMode, op: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const req = op(tx.objectStore(STORE));
      // Resolve on commit, not on the request: a full disk fails the commit.
      tx.oncomplete = () => resolve(req.result);
      tx.onabort = tx.onerror = () => reject(tx.error ?? req.error);
    });
  } finally {
    db.close();
  }
}

export const save = (a: SavedAgreement) => run('readwrite', (s) => s.put(a));
export const get = (id: string) => run<SavedAgreement | undefined>('readonly', (s) => s.get(id));
export const all = () => run<SavedAgreement[]>('readonly', (s) => s.getAll());
export const remove = (id: string) => run('readwrite', (s) => s.delete(id));
export const clear = () => run('readwrite', (s) => s.clear());
