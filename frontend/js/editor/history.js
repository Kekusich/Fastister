class History {
  constructor(baseCtx) {
    this.ctx = baseCtx;
    this.undoStack = [];
    this.redoStack = [];
    this.onChange = null;
    this.maxSteps = 50;
    this.maxBytes = 256 << 20;
  }

  push(x, y, w, h) {
    const { width, height } = this.ctx.canvas;
    const x0 = Math.max(0, Math.floor(x));
    const y0 = Math.max(0, Math.floor(y));
    const x1 = Math.min(width, Math.ceil(x + w));
    const y1 = Math.min(height, Math.ceil(y + h));
    const rw = x1 - x0;
    const rh = y1 - y0;
    if (rw <= 0 || rh <= 0) return false;

    this.undoStack.push({
      x: x0, y: y0, w: rw, h: rh,
      before: this.ctx.getImageData(x0, y0, rw, rh),
    });
    if (this.undoStack.length > this.maxSteps) this.undoStack.shift();
    this._evict();
    this.redoStack.length = 0; // новая ветка истории
    this._notify();
    return true;
  }

  undo() {
    const e = this.undoStack.pop();
    if (!e) return false;
    this.redoStack.push({
      x: e.x, y: e.y, w: e.w, h: e.h,
      before: this.ctx.getImageData(e.x, e.y, e.w, e.h),
    });
    this.ctx.putImageData(e.before, e.x, e.y);
    this._evict();
    this._notify();
    return true;
  }

  redo() {
    const e = this.redoStack.pop();
    if (!e) return false;
    this.undoStack.push({
      x: e.x, y: e.y, w: e.w, h: e.h,
      before: this.ctx.getImageData(e.x, e.y, e.w, e.h),
    });
    this.ctx.putImageData(e.before, e.x, e.y);
    this._evict();
    this._notify();
    return true;
  }

  clear() {
    this.undoStack.length = 0;
    this.redoStack.length = 0;
    this._notify();
  }

  get canUndo() { return this.undoStack.length > 0; }
  get canRedo() { return this.redoStack.length > 0; }

  _evict() {
    let total = this._bytes(this.undoStack) + this._bytes(this.redoStack);
    while (total > this.maxBytes && this.undoStack.length > 0) {
      total -= this._entryBytes(this.undoStack.shift());
    }
    while (total > this.maxBytes && this.redoStack.length > 0) {
      total -= this._entryBytes(this.redoStack.shift());
    }
  }

  _bytes(stack) {
    let n = 0;
    for (const e of stack) n += this._entryBytes(e);
    return n;
  }

  _entryBytes(e) {
    return e.w * e.h * 4;
  }

  _notify() {
    if (this.onChange) this.onChange(this.canUndo, this.canRedo);
  }
}
