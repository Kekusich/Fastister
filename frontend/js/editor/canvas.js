class Workspace {
  constructor(baseCanvas, previewCanvas, stackEl) {
    this.base = baseCanvas;
    this.baseCtx = baseCanvas.getContext("2d", { willReadFrequently: true });
    this.preview = previewCanvas;
    this.previewCtx = previewCanvas.getContext("2d");
    this.scratch = document.createElement("canvas");
    this.scratchCtx = this.scratch.getContext("2d");
    this.stack = stackEl;
    this.width = baseCanvas.width;
    this.height = baseCanvas.height;
    this.zoom = 1;
    this.ready = false;   // холст создан (есть что рисовать/сохранять)
    this.locked = false;  // слой заблокирован (замок в панели «Слои»)
    this._checker = null; // кэш паттерна шахматки { zoom, pattern } (см. fillChecker)

    for (const c of [this.base, this.preview]) c.style.touchAction = "none"; // рисование пальцем/стилусом

    this.cursorEl = document.createElement("div");
    this.cursorEl.className = "brush-cursor";
    this.cursorEl.hidden = true;
    this.stack.append(this.cursorEl);
  }

  _clampSize(v) { return Math.max(1, Math.min(10000, Math.round(v))); }

  createCanvas(w, h, { fillWhite = true } = {}) {
    this.width = this._clampSize(w);
    this.height = this._clampSize(h);
    for (const c of [this.base, this.preview, this.scratch]) {
      c.width = this.width;
      c.height = this.height;
    }
    if (fillWhite) {
      this.baseCtx.fillStyle = "#ffffff";
      this.baseCtx.fillRect(0, 0, this.width, this.height);
    } else {
      this.baseCtx.clearRect(0, 0, this.width, this.height);
    }
    this.previewCtx.clearRect(0, 0, this.width, this.height);
    this.ready = true;
    this.setZoom(1);
    if (this.onSizeChange) this.onSizeChange(this.width, this.height);
  }

  async loadImage(bitmap) {
    this.createCanvas(bitmap.width, bitmap.height, { fillWhite: false });
    this.baseCtx.drawImage(bitmap, 0, 0);
  }

  clearScratch() {
    this.scratchCtx.clearRect(0, 0, this.width, this.height);
  }

  fillChecker(ctx, x, y, w, h) {
    const LIGHT = "#3a3f4b", DARK = "#31353f";
    if (!this._checker || this._checker.zoom !== this.zoom) {
      const k = Math.max(1, Math.round(8 / this.zoom));
      const tile = document.createElement("canvas");
      tile.width = 2 * k;
      tile.height = 2 * k;
      const t = tile.getContext("2d");
      t.fillStyle = DARK;
      t.fillRect(0, 0, 2 * k, 2 * k);
      t.fillStyle = LIGHT;
      t.fillRect(k, 0, k, k);
      t.fillRect(0, k, k, k);
      this._checker = { zoom: this.zoom, pattern: ctx.createPattern(tile, "repeat") };
    }
    ctx.fillStyle = this._checker.pattern;
    ctx.fillRect(x, y, w, h);
  }

  setZoom(z) {
    this.zoom = Math.max(0.1, Math.min(8, z));
    const w = this.width * this.zoom + "px";
    const h = this.height * this.zoom + "px";
    for (const c of [this.base, this.preview]) {
      c.style.width = w;
      c.style.height = h;
    }
    if (this.onZoomChange) this.onZoomChange(this.zoom);
  }

  zoomIn() { this.setZoom(this.zoom * 1.25); }
  zoomOut() { this.setZoom(this.zoom / 1.25); }
  zoomReset() { this.setZoom(1); }

  zoomAt(z, clientX, clientY, areaEl) {
    const before = this.stack.getBoundingClientRect();
    const px = (clientX - before.left) / this.zoom;
    const py = (clientY - before.top) / this.zoom;
    this.setZoom(z);
    if (!areaEl) return;
    const after = this.stack.getBoundingClientRect();
    const sx = after.left + px * this.zoom;
    const sy = after.top + py * this.zoom;
    areaEl.scrollLeft += sx - clientX;
    areaEl.scrollTop += sy - clientY;
  }

  toCanvasPoint(e) {
    const rect = this.preview.getBoundingClientRect();
    return {
      x: (e.clientX - rect.left) / this.zoom,
      y: (e.clientY - rect.top) / this.zoom,
    };
  }

  showBrushCursor(p, size) {
    const el = this.cursorEl;
    el.hidden = false;
    const d = Math.max(size * this.zoom, 2);
    el.style.width = d + "px";
    el.style.height = d + "px";
    el.style.left = p.x * this.zoom + "px";
    el.style.top = p.y * this.zoom + "px";
  }

  hideBrushCursor() {
    this.cursorEl.hidden = true;
  }

  setVisible(visible) {
    this.base.style.visibility = visible ? "visible" : "hidden";
  }

  exportBlob(format = "png") {
    const mime = format === "webp" ? "image/webp" : "image/png";
    return new Promise((resolve) => {
      this.base.toBlob((blob) => {
        if (blob) return resolve(blob);
        this.base.toBlob((fallback) => resolve(fallback), "image/png");
      }, mime, 0.95);
    });
  }
}
