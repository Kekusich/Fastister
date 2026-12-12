const Autosave = {
  DB_NAME: "fastister-editor",
  STORE: "state",
  _key: "canvas:guest",
  DELAY: 700,

  _db: null,
  _ws: null,
  _toast: null,
  _timer: null,
  _seq: 0,
  _dirty: false,
  _restoring: false,
  _failed: false,

  setKey(key) {
    clearTimeout(this._timer);
    this._dirty = false;
    this._seq++;
    this._key = key || "canvas:guest";
  },

  async init(ws, toast, { restore = true } = {}) {
    this._ws = ws;
    this._toast = toast;
    window.addEventListener("pagehide", () => this.flush());
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) this.flush();
    });

    this._run("readwrite", (st) => st.delete("canvas")).catch(() => {});

    if (!restore) return false;
    this._restoring = true;
    try {
      const rec = await this._get();
      if (rec && rec.blob) {
        await ws.loadImage(await createImageBitmap(rec.blob));
        return true;
      }
    } catch {
      /* игнорируем повреждённые записи */
    } finally {
      this._restoring = false;
    }
    return false;
  },

  schedule() {
    if (!this._ws || !this._ws.ready || this._restoring) return;
    this._dirty = true;
    clearTimeout(this._timer);
    this._timer = setTimeout(() => this.flush(), this.DELAY);
  },

  flush() {
    clearTimeout(this._timer);
    if (!this._dirty || !this._ws || !this._ws.ready || this._restoring) return;
    this._dirty = false;
    const seq = ++this._seq;
    const targetKey = this._key;
    this._ws
      .exportBlob("png")
      .then((blob) => {
        if (seq !== this._seq) return;
        return this._put({ blob, at: Date.now() }, targetKey);
      })
      .catch(() => {
        if (this._failed) return;
        this._failed = true;
        if (this._toast) this._toast("Автосохранение не удалось - холст не влез в хранилище браузера");
      });
  },

  clear(key = this._key) {
    clearTimeout(this._timer);
    this._dirty = false;
    this._seq++;
    return this._run("readwrite", (st) => st.delete(key)).catch(() => {});
  },

  /* ---------- IndexedDB ---------- */

  _open() {
    if (this._db) return Promise.resolve(this._db);
    return new Promise((resolve, reject) => {
      const req = indexedDB.open(this.DB_NAME, 1);
      req.onupgradeneeded = () => req.result.createObjectStore(this.STORE);
      req.onsuccess = () => {
        this._db = req.result;
        resolve(this._db);
      };
      req.onerror = () => reject(req.error);
    });
  },

  _run(mode, fn) {
    return this._open().then(
      (db) =>
        new Promise((resolve, reject) => {
          const tx = db.transaction(this.STORE, mode);
          const req = fn(tx.objectStore(this.STORE));
          tx.oncomplete = () => resolve(req && req.result);
          tx.onerror = () => reject(tx.error);
          tx.onabort = () => reject(tx.error || new Error("IndexedDB: транзакция прервана"));
        })
    );
  },

  _get(key = this._key) {
    return this._run("readonly", (st) => st.get(key));
  },

  _put(rec, key = this._key) {
    return this._run("readwrite", (st) => st.put(rec, key));
  },
};