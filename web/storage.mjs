// Sizes cover application keys and payloads. The browser manages its own indexes.
export const limit = 200_000_000, warning = 160_000_000;
export const libraryKey = 'kairos.web.library.v1';
export const fileKey = 'open/workout';
export const tilePrefix = 'terrain/';
const tileLimit = 12_000_000;
const encoder = new TextEncoder();
const metaKey = '@usage';
export const totalBytes = sizes => Object.values(sizes).reduce((sum, value) => sum + value, 0);
export function byteSize(key, value) {
  const bytes = encoder.encode(key).length;
  if (typeof value === 'string') return bytes + encoder.encode(value).length;
  if (value instanceof Blob) return bytes + value.size + encoder.encode((value.name ?? '') + value.type).length;
  throw new TypeError('本机记录必须是文本或文件。');
}

export class StorageFull extends Error {
  constructor(browser = false) {
    super(browser ? '浏览器可用空间不足，未能保存本次更改。' : '本次保存会超过 200 MB，请先清理本机数据。');
    this.browser = browser;
  }
}

export function nextUsage(sizes, changes) {
  const next = { ...sizes };
  for (const [key, value] of Object.entries(changes)) {
    if (value === null) delete next[key];
    else next[key] = byteSize(key, value);
  }
  // Drop the oldest re-downloadable tiles before they can crowd out a
  // plan. Decide inside the same transaction as the user's write.
  const tiles = Object.keys(next).filter(key => key.startsWith(tilePrefix));
  let used = totalBytes(next), cached = tiles.reduce((sum, key) => sum + next[key], 0);
  for (const key of tiles) {
    if (cached <= tileLimit && used < warning) break;
    used -= next[key];
    cached -= next[key];
    delete next[key];
  }
  if (used > limit) throw new StorageFull();
  return next;
}

function connect() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('kairos', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('records');
    request.onblocked = () => reject(new Error('请关闭其他 Kairos 标签页后重试。'));
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => db.close();
      resolve(db);
    };
  });
}

function read(db, keys) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction('records'), store = tx.objectStore('records');
    const values = new Map();
    for (const key of keys) {
      const request = store.get(key);
      request.onsuccess = () => values.set(key, request.result ?? null);
    }
    tx.oncomplete = () => resolve(values);
    tx.onabort = () => reject(tx.error);
  });
}

// Only preload small settings, the plan index and the current editing session.
// Routes and historical profiles are fetched individually when opened.
export async function openStorage(keys = []) {
  let db, cache, meta;
  try {
    db = await connect();
    cache = await read(db, [metaKey, ...keys]);
    meta = cache.get(metaKey) ?? { sizes: {}, revision: 0 };
  } catch (error) {
    db?.close();
    cache = new Map();
    meta = { sizes: {}, revision: 0 };
    db = null;
  }
  const unavailable = () => new Error('浏览器无法打开本机数据库，请允许网站存储后重试。');
  const storage = {
    available: !!db,
    get sizes() { return meta.sizes; },
    getItem(key) {
      if (!db) throw unavailable();
      return cache.get(key) ?? null;
    },
    async read(key) {
      if (!db) throw unavailable();
      return (await read(db, [key])).get(key);
    },
    setItem(key, value) { return storage.write({ [key]: value }); },
    async write(changes) {
      if (!db) throw unavailable();
      const version = meta.revision;
      const library = Object.hasOwn(changes, libraryKey);
      try {
        // The quota check and all changes share a read/write transaction even across tabs.
        await new Promise((resolve, reject) => {
          const tx = db.transaction('records', 'readwrite'), store = tx.objectStore('records');
          const request = store.get(metaKey);
          let failure, next;
          request.onsuccess = () => {
            try {
              const current = request.result ?? { sizes: {}, revision: 0 };
              if (library && current.revision !== version) throw new Error('原计划或路线已更改，请刷新页面后重试。');
              meta.sizes = current.sizes;
              next = { sizes: nextUsage(current.sizes, changes), revision: current.revision + Number(library) };
              for (const key of Object.keys(current.sizes)) {
                if (key.startsWith(tilePrefix) && !Object.hasOwn(next.sizes, key) && !Object.hasOwn(changes, key)) store.delete(key);
              }
              for (const [key, value] of Object.entries(changes)) {
                if (value === null || !Object.hasOwn(next.sizes, key)) store.delete(key);
                else store.put(value, key);
              }
              store.put(next, metaKey);
            } catch (error) { failure = error; tx.abort(); }
          };
          tx.onabort = () => reject(failure ?? tx.error ?? new Error('本机保存中断，请重试。'));
          tx.oncomplete = () => {
            const before = totalBytes(meta.sizes);
            meta = { sizes: next.sizes, revision: library ? next.revision : meta.revision };
            for (const [key, value] of Object.entries(changes)) if (cache.has(key)) cache.set(key, value);
            resolve();
            if (before < limit && totalBytes(next.sizes) === limit) storage.onFull?.();
          };
        });
      } catch (cause) {
        const error = cause?.name === 'QuotaExceededError' ? new StorageFull(true) : cause;
        if (error instanceof StorageFull && !Object.keys(changes).every(key => key.startsWith(tilePrefix))) storage.onFull?.(error);
        throw error;
      }
    },
    close() { db?.close(); },
  };
  return storage;
}
