/** A small key and value store in the browser's database, for things too big for localStorage. */
const NAME = 'astrobucket';
const TABLE = 'saved';

let opening: Promise<IDBDatabase> | null = null;

const open = () =>
  (opening ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(NAME, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(TABLE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  }));

async function run<T>(mode: IDBTransactionMode, work: (table: IDBObjectStore) => IDBRequest): Promise<T | undefined> {
  try {
    const table = (await open()).transaction(TABLE, mode).objectStore(TABLE);
    return await new Promise<T>((resolve, reject) => {
      const request = work(table);
      request.onsuccess = () => resolve(request.result as T);
      request.onerror = () => reject(request.error);
    });
  } catch {
    // Private windows and full disks can refuse. Everything here can be fetched again.
    return undefined;
  }
}

export const readDisk = <T>(key: string) => run<T>('readonly', (table) => table.get(key));
export const writeDisk = (key: string, value: unknown) => run<void>('readwrite', (table) => table.put(value, key));
export const clearDisk = () => run<void>('readwrite', (table) => table.clear());
