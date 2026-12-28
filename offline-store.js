const DB_NAME = "davatnameh-offline";
const DB_VERSION = 1;

let databasePromise;

function openDatabase() {
  if (databasePromise) return databasePromise;
  databasePromise = new Promise((resolve, reject) => {
    if (!("indexedDB" in globalThis)) {
      reject(new Error("ذخیره‌سازی محلی این مرورگر پشتیبانی نمی‌شود."));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains("snapshots")) {
        db.createObjectStore("snapshots", { keyPath: "key" });
      }
      if (!db.objectStoreNames.contains("operations")) {
        const store = db.createObjectStore("operations", { keyPath: "id" });
        store.createIndex("user_id", "user_id", { unique: false });
        store.createIndex("created_at", "created_at", { unique: false });
      }
      if (!db.objectStoreNames.contains("blobs")) {
        db.createObjectStore("blobs", { keyPath: "key" });
      }
    };
    request.onsuccess = () => {
      request.result.onversionchange = () => request.result.close();
      resolve(request.result);
    };
    request.onerror = () => reject(request.error || new Error("بازکردن حافظه آفلاین ناموفق بود."));
    request.onblocked = () => reject(new Error("به‌روزرسانی حافظه آفلاین مسدود شده است؛ برگه‌های قدیمی برنامه را ببندید."));
  });
  return databasePromise;
}

function requestResult(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error("عملیات حافظه آفلاین ناموفق بود."));
  });
}

async function withStore(name, mode, action) {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(name, mode);
    const store = tx.objectStore(name);
    let result;
    try {
      result = action(store);
    } catch (error) {
      reject(error);
      return;
    }
    tx.oncomplete = () => resolve(result);
    tx.onerror = () => reject(tx.error || new Error("تراکنش حافظه آفلاین ناموفق بود."));
    tx.onabort = () => reject(tx.error || new Error("تراکنش حافظه آفلاین لغو شد."));
  });
}

export async function getSnapshot(userId, name) {
  if (!userId || !name) return null;
  const row = await requestResult((await openDatabase()).transaction("snapshots").objectStore("snapshots").get(userId + ":" + name));
  return row?.value ?? null;
}

export async function putSnapshot(userId, name, value) {
  if (!userId || !name) throw new Error("شناسه حساب یا نام داده محلی معتبر نیست.");
  const key = userId + ":" + name;
  return withStore("snapshots", "readwrite", store => store.put({ key, user_id: userId, name, value, updated_at: new Date().toISOString() }));
}

export async function enqueueOperation(userId, type, payload, idempotencyKey) {
  if (!userId || !type || !idempotencyKey) throw new Error("اطلاعات عملیات آفلاین کامل نیست.");
  const id = userId + ":" + idempotencyKey;
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("operations", "readwrite");
    const store = tx.objectStore("operations");
    const get = store.get(id);
    let saved;
    get.onsuccess = () => {
      if (get.result) {
        saved = get.result;
        return;
      }
      saved = {
        id, user_id: userId, type, payload,
        idempotency_key: idempotencyKey,
        status: "pending",
        attempts: 0,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      };
      store.add(saved);
    };
    tx.oncomplete = () => resolve(saved);
    tx.onerror = () => reject(tx.error || new Error("ثبت عملیات در صف آفلاین ناموفق بود."));
    tx.onabort = () => reject(tx.error || new Error("ثبت عملیات آفلاین لغو شد."));
  });
}

export async function listOperations(userId) {
  if (!userId) return [];
  const db = await openDatabase();
  const rows = await requestResult(db.transaction("operations").objectStore("operations").index("user_id").getAll(userId));
  return rows.sort((a, b) => a.created_at.localeCompare(b.created_at));
}

export async function updateOperation(id, patch) {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("operations", "readwrite");
    const store = tx.objectStore("operations");
    const get = store.get(id);
    get.onsuccess = () => {
      if (!get.result) return;
      store.put({ ...get.result, ...patch, updated_at: new Date().toISOString() });
    };
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error("به‌روزرسانی صف همگام‌سازی ناموفق بود."));
  });
}

export async function removeOperation(id) {
  return withStore("operations", "readwrite", store => store.delete(id));
}

export async function putBlob(userId, key, blob) {
  if (!userId || !key || !(blob instanceof Blob)) throw new Error("فایل محلی معتبر نیست.");
  const fullKey = userId + ":" + key;
  return withStore("blobs", "readwrite", store => store.put({ key: fullKey, user_id: userId, blob, type: blob.type, updated_at: new Date().toISOString() }));
}

export async function getBlob(userId, key) {
  if (!userId || !key) return null;
  const db = await openDatabase();
  const row = await requestResult(db.transaction("blobs").objectStore("blobs").get(userId + ":" + key));
  return row?.blob ?? null;
}

export async function clearUserData(userId) {
  if (!userId) return;
  const db = await openDatabase();
  await new Promise((resolve, reject) => {
    const tx = db.transaction(["snapshots", "operations", "blobs"], "readwrite");
    for (const name of ["snapshots", "operations", "blobs"]) {
      const store = tx.objectStore(name);
      const request = store.openCursor();
      request.onsuccess = () => {
        const cursor = request.result;
        if (!cursor) return;
        if (cursor.value.user_id === userId || cursor.value.key?.startsWith(userId + ":")) cursor.delete();
        cursor.continue();
      };
    }
    tx.oncomplete = resolve;
    tx.onerror = () => reject(tx.error || new Error("پاک‌سازی داده‌های محلی حساب ناموفق بود."));
  });
}
