import { openDB } from 'idb';

const DB_NAME = 'PathSmartSessionReplay';
const STORE_NAME = 'sessions';

export const initDB = async () => {
  return openDB(DB_NAME, 1, {
    upgrade(db) {
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    },
  });
};

export const saveSessionVideo = async (id: string, blob: Blob) => {
  const db = await initDB();
  await db.put(STORE_NAME, { id, blob, timestamp: Date.now() });
};

export const getSessionVideo = async (id: string): Promise<Blob | null> => {
  const db = await initDB();
  const result = await db.get(STORE_NAME, id);
  return result ? result.blob : null;
};
