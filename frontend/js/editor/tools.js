class Tool {
  constructor(ws, palette, history) {
    this.ws = ws;
    this.palette = palette;
    this.history = history;
  }

  onDown(p, e) {}
  onMove(p, e) {}
  onUp(p, e) {}
  onLeave() {}

  _applyStyle(ctx, { opaque = false } = {}) {
    ctx.save();
    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = opaque ? 1 : this.palette.opacity;
    ctx.strokeStyle = this.palette.color;
    ctx.fillStyle = this.palette.color;
    ctx.lineWidth = this.palette.thickness;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
  }

  _clearPreview() {
    this.ws.previewCtx.clearRect(0, 0, this.ws.width, this.ws.height);
  }
}

class BrushTool extends Tool {
  constructor(ws, palette, history, eraser = false) {
    super(ws, palette, history);
    this.eraser = eraser;
    this.drawing = false;
    this.last = null;
    this.bbox = null;
  }

  onDown(p) {
    this.drawing = true;
    this.last = p;
    this.bbox = null;
    this.ws.showBrushCursor(p, this.palette.thickness);
    this.ws.clearScratch();
    const ctx = this.ws.scratchCtx;
    this._applyStyle(ctx, { opaque: true });
    this._dot(p);
    this._extend(p);
    this._showStroke();
  }

  onMove(p) {
    this.ws.showBrushCursor(p, this.palette.thickness);
    if (!this.drawing) return;
    const ctx = this.ws.scratchCtx;
    this._applyStyle(ctx, { opaque: true });
    ctx.beginPath();
    ctx.moveTo(this.last.x, this.last.y);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
    ctx.restore();
    this._extend(p);
    this.last = p;
    this._showStroke();
  }

  onUp() {
    if (!this.drawing) return;
    this.drawing = false;
    if (this.bbox) {
      this._commit();
      if (!this.eraser) this.palette.addRecent(this.palette.color);
    }
    this._clearPreview();
    this.bbox = null;
  }

  onLeave() {
    this.ws.hideBrushCursor();
  }

  _dot(p) {
    const ctx = this.ws.scratchCtx;
    ctx.beginPath();
    ctx.arc(p.x, p.y, Math.max(this.palette.thickness / 2, 0.5), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  _extend(p) {
    const r = this.palette.thickness / 2 + 1;
    const x0 = Math.floor(p.x - r);
    const y0 = Math.floor(p.y - r);
    const x1 = Math.ceil(p.x + r);
    const y1 = Math.ceil(p.y + r);
    if (!this.bbox) this.bbox = { x0, y0, x1, y1 };
    else {
      this.bbox.x0 = Math.min(this.bbox.x0, x0);
      this.bbox.y0 = Math.min(this.bbox.y0, y0);
      this.bbox.x1 = Math.max(this.bbox.x1, x1);
      this.bbox.y1 = Math.max(this.bbox.y1, y1);
    }
  }

  _showStroke() {
    if (!this.bbox) return;
    const b = this.bbox;
    const x0 = Math.max(0, b.x0);
    const y0 = Math.max(0, b.y0);
    const x1 = Math.min(this.ws.width, b.x1);
    const y1 = Math.min(this.ws.height, b.y1);
    const w = x1 - x0;
    const h = y1 - y0;
    if (w <= 0 || h <= 0) return;
    const ctx = this.ws.previewCtx;
    ctx.save();
    ctx.clearRect(x0, y0, w, h);
    if (this.eraser) {
      ctx.globalCompositeOperation = "source-over";
      ctx.globalAlpha = 1;
      ctx.drawImage(this.ws.base, x0, y0, w, h, x0, y0, w, h);
      ctx.globalCompositeOperation = "destination-out";
      ctx.drawImage(this.ws.scratch, x0, y0, w, h, x0, y0, w, h);
      ctx.globalCompositeOperation = "destination-over";
      this.ws.fillChecker(ctx, x0, y0, w, h);
    } else {
      ctx.globalCompositeOperation = "source-over";
      ctx.globalAlpha = this.palette.opacity;
      ctx.drawImage(this.ws.scratch, x0, y0, w, h, x0, y0, w, h);
    }
    ctx.restore();
  }

  _commit() {
    const b = this.bbox;
    const x0 = Math.max(0, b.x0);
    const y0 = Math.max(0, b.y0);
    const x1 = Math.min(this.ws.width, b.x1);
    const y1 = Math.min(this.ws.height, b.y1);
    const w = x1 - x0;
    const h = y1 - y0;
    if (w <= 0 || h <= 0) {
      this.ws.clearScratch();
      return;
    }
    this.history.push(x0, y0, w, h);
    const ctx = this.ws.baseCtx;
    ctx.save();
    ctx.globalCompositeOperation = this.eraser ? "destination-out" : "source-over";
    ctx.globalAlpha = this.eraser ? 1 : this.palette.opacity;
    ctx.drawImage(this.ws.scratch, x0, y0, w, h, x0, y0, w, h);
    ctx.restore();
    this.ws.clearScratch();
  }
}

class RectTool extends Tool {
  constructor(ws, palette, history) {
    super(ws, palette, history);
    this.start = null;
  }

  onDown(p) {
    this.start = p;
  }

  onMove(p) {
    if (!this.start) return;
    const ctx = this.ws.previewCtx;
    this._clearPreview();
    this._applyStyle(ctx);
    ctx.strokeRect(...this._normalized(p));
    ctx.restore();
  }

  onUp(p) {
    if (!this.start) return;
    const [x, y, w, h] = this._normalized(p);
    if (w > 0 && h > 0) {
      const r = this.palette.thickness / 2 + 1;
      this.history.push(x - r, y - r, w + 2 * r, h + 2 * r);
      const ctx = this.ws.baseCtx;
      this._applyStyle(ctx);
      ctx.strokeRect(x, y, w, h);
      ctx.restore();
      this.palette.addRecent(this.palette.color);
    }
    this.start = null;
    this._clearPreview();
  }

  onLeave() {

  }

  _normalized(p) {
    const x = Math.min(this.start.x, p.x);
    const y = Math.min(this.start.y, p.y);
    return [x, y, Math.abs(p.x - this.start.x), Math.abs(p.y - this.start.y)];
  }
}

class FillTool extends Tool {
  onDown(p) {
    const x = Math.floor(p.x);
    const y = Math.floor(p.y);
    if (x < 0 || y < 0 || x >= this.ws.width || y >= this.ws.height) return;
    const hex = this.palette.color;
    const res = floodFill(
      this.ws.baseCtx,
      this.ws.width,
      this.ws.height,
      x,
      y,
      {
        r: parseInt(hex.slice(1, 3), 16),
        g: parseInt(hex.slice(3, 5), 16),
        b: parseInt(hex.slice(5, 7), 16),
        a: Math.round(this.palette.opacity * 255),
      }
    );
    if (!res) return;
    this.history.push(res.x, res.y, res.w, res.h);
    this.ws.baseCtx.putImageData(res.img, 0, 0, res.x, res.y, res.w, res.h);
    this.palette.addRecent(hex);
  }
}

function floodFill(ctx, w, h, x, y, { r, g, b, a }) {
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  const start = (y * w + x) * 4;
  const tr = d[start], tg = d[start + 1], tb = d[start + 2], ta = d[start + 3];
  if (tr === r && tg === g && tb === b && ta === a) return null;

  const seen = new Uint8Array(w * h);
  const stack = [x, y];
  let x0 = x, y0 = y, x1 = x + 1, y1 = y + 1;
  while (stack.length) {
    const yy = stack.pop();
    const xx = stack.pop();
    if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
    const k = yy * w + xx;
    if (seen[k]) continue;
    seen[k] = 1;
    const i = k * 4;
    if (d[i] !== tr || d[i + 1] !== tg || d[i + 2] !== tb || d[i + 3] !== ta) continue;
    d[i] = r; d[i + 1] = g; d[i + 2] = b; d[i + 3] = a;
    if (xx < x0) x0 = xx;
    if (xx + 1 > x1) x1 = xx + 1;
    if (yy < y0) y0 = yy;
    if (yy + 1 > y1) y1 = yy + 1;
    stack.push(xx + 1, yy, xx - 1, yy, xx, yy + 1, xx, yy - 1);
  }
  return { img, x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

class PickerTool extends Tool {
  constructor(ws, palette, history) {
    super(ws, palette, history);
    this._down = false;
  }

  onDown(p) {
    this._down = true;
    this._pick(p);
  }

  onMove(p) {
    if (this._down) this._pick(p);
  }

  onUp() {
    this._down = false;
  }

  _pick(p) {
    const x = Math.floor(p.x);
    const y = Math.floor(p.y);
    if (x < 0 || y < 0 || x >= this.ws.width || y >= this.ws.height) return;
    const d = this.ws.baseCtx.getImageData(x, y, 1, 1).data;
    if (d[3] === 0) return;
    const hex =
      "#" + [d[0], d[1], d[2]].map((v) => v.toString(16).padStart(2, "0")).join("");
    this.palette.setColor(hex);
  }
}

class MoveTool extends Tool {
  constructor(ws, palette, history, areaEl) {
    super(ws, palette, history);
    this.area = areaEl;
    this.start = null;
  }

  onDown(p, e) {
    this.start = { x: e.clientX, y: e.clientY, left: this.area.scrollLeft, top: this.area.scrollTop };
    this.area.style.cursor = "grabbing";
  }

  onMove(p, e) {
    if (!this.start) return;
    this.area.scrollLeft = this.start.left - (e.clientX - this.start.x);
    this.area.scrollTop = this.start.top - (e.clientY - this.start.y);
  }

  onUp() {
    this.start = null;
    this.area.style.cursor = "grab";
  }

  onLeave() {
    this.start = null;
    this.area.style.cursor = "";
  }
}

class ZoomTool extends Tool {
  constructor(ws, palette, history, areaEl) {
    super(ws, palette, history);
    this.area = areaEl;
  }

  onDown(p, e) {
    const z = (e.altKey || e.button === 2) ? this.ws.zoom / 1.25 : this.ws.zoom * 1.25;
    this.ws.zoomAt(z, e.clientX, e.clientY, this.area);
  }
}
