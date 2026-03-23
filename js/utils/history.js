/**
 * @module history
 * @description IndexedDB persistence for compression history & presets using idb.
 */

// Lightweight idb wrapper - inline minimal version to avoid CDN dependency
const DB_NAME = 'compresskit';
const DB_VERSION = 1;

/**
 * Open (or create) the IndexedDB database.
 * @returns {Promise<IDBDatabase>}
 */
function openDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = (e) => {
      const db = e.target.result;
      if (!db.objectStoreNames.contains('history')) {
        const store = db.createObjectStore('history', { keyPath: 'id', autoIncrement: true });
        store.createIndex('timestamp', 'timestamp');
      }
      if (!db.objectStoreNames.contains('presets')) {
        db.createObjectStore('presets', { keyPath: 'name' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

/**
 * Generic store helper for get/put/getAll/delete.
 */
async function dbOp(storeName, mode, fn) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, mode);
    const store = tx.objectStore(storeName);
    const result = fn(store);
    if (result && result.onsuccess !== undefined) {
      result.onsuccess = () => resolve(result.result);
      result.onerror = () => reject(result.error);
    } else {
      tx.oncomplete = () => resolve(result);
      tx.onerror = () => reject(tx.error);
    }
  });
}

// ═══ History ═══

/**
 * Add a compression entry to history. Keeps last 20 entries.
 * @param {Object} entry - {filename, category, originalSize, compressedSize, ratio, config, timestamp}
 */
export async function addHistoryEntry(entry) {
  entry.timestamp = Date.now();
  await dbOp('history', 'readwrite', (store) => store.add(entry));
  // Purge old entries beyond 20
  await purgeOldHistory();
}

/**
 * Get all history entries, newest first.
 * @returns {Promise<Array>}
 */
export async function getHistory() {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('history', 'readonly');
    const store = tx.objectStore('history');
    const req = store.getAll();
    req.onsuccess = () => {
      const entries = req.result.sort((a, b) => b.timestamp - a.timestamp);
      resolve(entries);
    };
    req.onerror = () => reject(req.error);
  });
}

/**
 * Keep only the most recent 20 entries.
 */
async function purgeOldHistory() {
  const entries = await getHistory();
  if (entries.length > 20) {
    const toDelete = entries.slice(20);
    const db = await openDB();
    const tx = db.transaction('history', 'readwrite');
    const store = tx.objectStore('history');
    for (const entry of toDelete) {
      store.delete(entry.id);
    }
  }
}

/**
 * Clear all history.
 */
export async function clearHistory() {
  await dbOp('history', 'readwrite', (store) => store.clear());
}

// ═══ Presets ═══

/**
 * Save a custom preset.
 * @param {string} name
 * @param {Object} config
 */
export async function savePreset(name, config) {
  await dbOp('presets', 'readwrite', (store) => store.put({ name, config, timestamp: Date.now() }));
}

/**
 * Get all saved presets.
 * @returns {Promise<Array<{name: string, config: Object}>>}
 */
export async function getPresets() {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('presets', 'readonly');
    const req = tx.objectStore('presets').getAll();
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

/**
 * Delete a preset by name.
 * @param {string} name
 */
export async function deletePreset(name) {
  await dbOp('presets', 'readwrite', (store) => store.delete(name));
}

/**
 * Export all presets as a JSON-serializable array.
 * @returns {Promise<Array>}
 */
export async function exportPresets() {
  return await getPresets();
}

/**
 * Import presets from a JSON array.
 * @param {Array<{name: string, config: Object}>} presets
 */
export async function importPresets(presets) {
  const db = await openDB();
  const tx = db.transaction('presets', 'readwrite');
  const store = tx.objectStore('presets');
  for (const p of presets) {
    store.put({ name: p.name, config: p.config, timestamp: Date.now() });
  }
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}
