import { DB_NAME, DB_VERSION } from './model.js';

const STORES = ['tasks', 'schedules', 'interests', 'growthRecords', 'tags'];

export function openDatabase() {
  return new Promise((resolve, reject) => {
    if (!('indexedDB' in globalThis)) return reject(new Error('此浏览器不支持 IndexedDB'));
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      for (const name of STORES) {
        if (!db.objectStoreNames.contains(name)) db.createObjectStore(name, { keyPath: 'id' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function getAll(storeName) {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const request = db.transaction(storeName, 'readonly').objectStore(storeName).getAll();
    request.onsuccess = () => { db.close(); resolve(request.result); };
    request.onerror = () => { db.close(); reject(request.error); };
  });
}

export async function putRecord(storeName, record) {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const request = db.transaction(storeName, 'readwrite').objectStore(storeName).put(record);
    request.onsuccess = () => { db.close(); resolve(record); };
    request.onerror = () => { db.close(); reject(request.error); };
  });
}

export async function putRecords(storeName, records) {
  if (!records.length) return;
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(storeName, 'readwrite');
    const store = transaction.objectStore(storeName);
    for (const record of records) store.put(record);
    transaction.oncomplete = () => { db.close(); resolve(records); };
    transaction.onabort = transaction.onerror = () => { db.close(); reject(transaction.error); };
  });
}

// Save the task and mark its source interest as converted in one transaction.
export async function convertInterestRecord(task, interest) {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(['tasks', 'interests'], 'readwrite');
    transaction.objectStore('tasks').put(task);
    transaction.objectStore('interests').put(interest);
    transaction.oncomplete = () => { db.close(); resolve({ task, interest }); };
    transaction.onabort = transaction.onerror = () => { db.close(); reject(transaction.error); };
  });
}

export async function deleteRecord(storeName, id) {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const request = db.transaction(storeName, 'readwrite').objectStore(storeName).delete(id);
    request.onsuccess = () => { db.close(); resolve(); };
    request.onerror = () => { db.close(); reject(request.error); };
  });
}

export async function replaceAll(data) {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(STORES, 'readwrite');
    for (const store of STORES) {
      const objectStore = transaction.objectStore(store);
      objectStore.clear();
      for (const record of data[store] ?? []) objectStore.put(record);
    }
    transaction.oncomplete = () => { db.close(); resolve(); };
    transaction.onabort = transaction.onerror = () => { db.close(); reject(transaction.error); };
  });
}

export async function mergeAll(data) {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(STORES, 'readwrite');
    for (const store of STORES) {
      const objectStore = transaction.objectStore(store);
      for (const record of data[store] ?? []) {
        const request = objectStore.get(record.id);
        request.onsuccess = () => { if (!request.result) objectStore.add(record); };
      }
    }
    transaction.oncomplete = () => { db.close(); resolve(); };
    transaction.onabort = transaction.onerror = () => { db.close(); reject(transaction.error); };
  });
}
