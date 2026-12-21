import { libraryKey, nextUsage, openStorage } from '../storage.mjs';
import { loadLibrary, loadTrack, storeLibrary, validateLibrary } from '../library.mjs';

export function memoryStore() {
  const values = new Map();
  return {
    values, sizes: {},
    getItem: key => values.get(key) ?? null,
    read: async key => values.get(key) ?? null,
    setItem(key, value) { this.write({ [key]: value }); },
    write(changes) {
      this.sizes = nextUsage(this.sizes, changes);
      for (const [key, value] of Object.entries(changes)) value === null ? values.delete(key) : values.set(key, value);
    },
  };
}

export async function readAll(storage) {
  const { library } = loadLibrary(storage);
  await Promise.all([...library.plans, ...library.history].map(item => loadTrack(storage, item)));
  return validateLibrary(library);
}

export async function storedLibrary() {
  const storage = await openStorage([libraryKey]);
  try { return await readAll(storage); } finally { storage.close(); }
}
export async function replaceLibrary(library) {
  const storage = await openStorage([libraryKey]);
  try { await storeLibrary(storage, library, await readAll(storage)); } finally { storage.close(); }
}
