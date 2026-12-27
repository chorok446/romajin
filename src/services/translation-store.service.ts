const DATABASE = 'romajin';
const STORE = 'translations';
/** Increase it when the instructions for the engines improve, so that songs are translated again. */
const VERSION = 2;

function toPromise<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

/** Keeps translated songs on this computer. Without a working database, songs are just translated again. */
export class TranslationStoreService {
  private database: Promise<IDBDatabase> | null = null;

  public get(key: string): Promise<string[] | undefined> {
    return this.run<string[] | undefined>('readonly', (store) => store.get(key));
  }

  public async set(key: string, translations: string[]) {
    await this.run('readwrite', (store) => store.put(translations, key));
  }

  public async delete(key: string) {
    await this.run('readwrite', (store) => store.delete(key));
  }

  public async clear() {
    await this.run('readwrite', (store) => store.clear());
  }

  private async run<T>(mode: IDBTransactionMode, task: (store: IDBObjectStore) => IDBRequest): Promise<T | undefined> {
    try {
      const database = await (this.database ??= this.open());
      return await toPromise<T>(task(database.transaction(STORE, mode).objectStore(STORE)));
    } catch (e) {
      this.database = null;
      console.warn('[romajin]', e);
      return undefined;
    }
  }

  private open(): Promise<IDBDatabase> {
    const request = indexedDB.open(DATABASE, VERSION);
    request.onupgradeneeded = () => {
      const { result: database } = request;
      if (database.objectStoreNames.contains(STORE)) database.deleteObjectStore(STORE);
      database.createObjectStore(STORE);
    };
    return toPromise(request);
  }
}

export const translationStoreService = new TranslationStoreService()
