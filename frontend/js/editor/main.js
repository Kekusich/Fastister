(async () => {
  const $ = (id) => document.getElementById(id);

  const ws = new Workspace($("canvas-base"), $("canvas-preview"), $("canvas-stack"));
  const history = new History(ws.baseCtx);
  const palette = Palette;
  const canvasArea = $("canvas-area");
  const emptyState = $("empty-state");

  /* ---------- Утилиты цвета ---------- */

  const clamp255 = (v) => Math.max(0, Math.min(255, Math.round(Number(v) || 0)));

  const rgbToHex = (r, g, b) =>
    "#" + [r, g, b].map((v) => clamp255(v).toString(16).padStart(2, "0")).join("");

  const hexToRgb = (hex) => ({
    r: parseInt(hex.slice(1, 3), 16),
    g: parseInt(hex.slice(3, 5), 16),
    b: parseInt(hex.slice(5, 7), 16),
  });

  function hsvToRgb(h, s, v) {
    const i = Math.floor(h / 60) % 6;
    const f = h / 60 - Math.floor(h / 60);
    const p = v * (1 - s);
    const q = v * (1 - f * s);
    const t = v * (1 - (1 - f) * s);
    const map = [
      [v, t, p], [q, v, p], [p, v, t], [p, q, v], [t, p, v], [v, p, q],
    ][i];
    return { r: Math.round(map[0] * 255), g: Math.round(map[1] * 255), b: Math.round(map[2] * 255) };
  }

  function rgbToHsv(r, g, b) {
    r /= 255; g /= 255; b /= 255;
    const max = Math.max(r, g, b), min = Math.min(r, g, b);
    const d = max - min;
    let h = 0;
    if (d) {
      if (max === r) h = ((g - b) / d) % 6;
      else if (max === g) h = (b - r) / d + 2;
      else h = (r - g) / d + 4;
      h *= 60;
      if (h < 0) h += 360;
    }
    return { h, s: max ? d / max : 0, v: max };
  }

  /* ---------- Колесо палитры ---------- */

  const wheel = $("wheel");
  const WHEEL = 118;
  const wheelCtx = wheel.getContext("2d");
  let wheelBase = null;

  function drawWheel() {
    wheel.width = WHEEL;
    wheel.height = WHEEL;
    const img = wheelCtx.createImageData(WHEEL, WHEEL);
    const r = WHEEL / 2;
    for (let y = 0; y < WHEEL; y++) {
      for (let x = 0; x < WHEEL; x++) {
        const dx = x - r + 0.5;
        const dy = y - r + 0.5;
        const dist = Math.hypot(dx, dy);
        const i = (y * WHEEL + x) * 4;
        if (dist > r) { img.data[i + 3] = 0; continue; }
        const hue = (Math.atan2(dy, dx) * 180 / Math.PI + 360) % 360;
        const sat = Math.min(dist / (r - 1), 1);
        const { r: rr, g: gg, b: bb } = hsvToRgb(hue, sat, 1);
        img.data[i] = rr; img.data[i + 1] = gg; img.data[i + 2] = bb; img.data[i + 3] = 255;
      }
    }
    wheelCtx.putImageData(img, 0, 0);
    wheelBase = wheelCtx.getImageData(0, 0, WHEEL, WHEEL);
  }

  function drawMarker(hex) {
    if (!wheelBase) return;
    wheelCtx.putImageData(wheelBase, 0, 0);
    const { r, g, b } = hexToRgb(hex);
    const { h, s, v } = rgbToHsv(r, g, b);
    if (v === 0 && s === 0) return;
    const rad = (h * Math.PI) / 180;
    const dist = s * (WHEEL / 2 - 1);
    const x = WHEEL / 2 + Math.cos(rad) * dist;
    const y = WHEEL / 2 + Math.sin(rad) * dist;
    wheelCtx.beginPath();
    wheelCtx.arc(x, y, 4.5, 0, Math.PI * 2);
    wheelCtx.strokeStyle = "#fff";
    wheelCtx.lineWidth = 2;
    wheelCtx.stroke();
    wheelCtx.beginPath();
    wheelCtx.arc(x, y, 6, 0, Math.PI * 2);
    wheelCtx.strokeStyle = "rgba(0,0,0,.55)";
    wheelCtx.lineWidth = 1;
    wheelCtx.stroke();
  }

  const rgbInputs = {
    r: $("rgb-r"), g: $("rgb-g"), b: $("rgb-b"),
  };

  function syncRgbInputs(hex) {
    const { r, g, b } = hexToRgb(hex);
    rgbInputs.r.value = r;
    rgbInputs.g.value = g;
    rgbInputs.b.value = b;
  }

  function colorFromInputs() {
    return rgbToHex(rgbInputs.r.value, rgbInputs.g.value, rgbInputs.b.value);
  }

  for (const input of Object.values(rgbInputs)) {
    input.addEventListener("input", () => palette.setColor(colorFromInputs()));
  }

  document.addEventListener("palette:color", (e) => {
    syncRgbInputs(e.detail);
    drawMarker(e.detail);
  });

  function pickFromWheel(e) {
    const rect = wheel.getBoundingClientRect();
    const dx = e.clientX - rect.left - rect.width / 2;
    const dy = e.clientY - rect.top - rect.height / 2;
    const dist = Math.min(Math.hypot(dx, dy), WHEEL / 2 - 1);
    const hue = (Math.atan2(dy, dx) * 180 / Math.PI + 360) % 360;
    const { r, g, b } = hsvToRgb(hue, dist / (WHEEL / 2 - 1), 1);
    palette.setColor(rgbToHex(r, g, b));
  }

  let wheelPicking = false;
  wheel.addEventListener("pointerdown", (e) => {
    wheelPicking = true;
    wheel.setPointerCapture(e.pointerId);
    pickFromWheel(e);
  });
  wheel.addEventListener("pointermove", (e) => { if (wheelPicking) pickFromWheel(e); });
  wheel.addEventListener("pointerup", () => { wheelPicking = false; });

  drawWheel();
  palette.setColor("#ff0000");
  palette.init($("recent-colors"));

  /* ---------- Свойства инструмента ---------- */

  const thickness = $("thickness");
  thickness.addEventListener("input", () => {
    palette.thickness = Number(thickness.value);
    $("thickness-value").textContent = `${thickness.value} px`;
  });

  const opacity = $("opacity");
  opacity.addEventListener("input", () => {
    palette.opacity = Number(opacity.value) / 100;
    $("opacity-value").textContent = `${opacity.value}%`;
  });

  /* ---------- Масштаб ---------- */

  ws.onZoomChange = (z) => { $("zoom-value").textContent = `${Math.round(z * 100)}%`; };
  $("zoom-value").addEventListener("click", () => ws.zoomReset());
  canvasArea.addEventListener(
    "wheel",
    (e) => {
      if (!e.ctrlKey) return;
      e.preventDefault();

      ws.zoomAt(e.deltaY < 0 ? ws.zoom * 1.25 : ws.zoom / 1.25, e.clientX, e.clientY, canvasArea);

      if (activeTool instanceof BrushTool) {
        ws.showBrushCursor(ws.toCanvasPoint(e), palette.thickness);
      }
    },
    { passive: false }
  );

  /* ---------- Предпросмотр ---------- */

  const thumb = $("preview-thumb");
  const thumbPh = $("preview-ph");

  function updateThumb() {
    if (!ws.ready) return;
    const ctx = thumb.getContext("2d");
    ctx.clearRect(0, 0, thumb.width, thumb.height);
    const scale = Math.min(thumb.width / ws.width, thumb.height / ws.height);
    const dw = ws.width * scale;
    const dh = ws.height * scale;
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(ws.base, (thumb.width - dw) / 2, (thumb.height - dh) / 2, dw, dh);
    thumb.hidden = false;
    thumbPh.toggleAttribute("hidden", true);
  }

  /* ---------- Слои ---------- */

  const layerEye = $("layer-eye");
  const layerLock = $("layer-lock");
  const EYE_ON =
    '<path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/>';
  const EYE_OFF =
    '<path d="M9.88 9.88a3 3 0 1 0 4.24 4.24"/><path d="M10.73 5.08A10.43 10.43 0 0 1 12 5c7 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68"/><path d="M6.61 6.61A13.526 13.526 0 0 0 2 12s3 7 10 7a9.74 9.74 0 0 0 5.39-1.61"/><line x1="2" x2="22" y1="2" y2="22"/>';
  const LOCK_ON =
    '<rect width="18" height="11" x="3" y="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>';
  const LOCK_OFF =
    '<rect width="18" height="11" x="3" y="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 9.9-1"/>';

  const setSvg = (btn, paths) => { btn.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${paths}</svg>`; };
  setSvg(layerEye, EYE_ON);
  setSvg(layerLock, LOCK_OFF);

  let layerVisible = true;
  layerEye.addEventListener("click", () => {
    layerVisible = !layerVisible;
    ws.setVisible(layerVisible);
    layerEye.classList.toggle("off", !layerVisible);
    setSvg(layerEye, layerVisible ? EYE_ON : EYE_OFF);
    layerEye.title = layerVisible ? "Скрыть слой" : "Показать слой";
  });

  layerLock.addEventListener("click", () => {
    ws.locked = !ws.locked;
    layerLock.classList.toggle("off", ws.locked);
    setSvg(layerLock, ws.locked ? LOCK_ON : LOCK_OFF);
    layerLock.title = ws.locked ? "Разблокировать слой" : "Заблокировать слой";
  });

  /* ---------- Инструменты и события указателя ---------- */

  const tools = {
    brush: new BrushTool(ws, palette, history, false),
    eraser: new BrushTool(ws, palette, history, true),
    rect: new RectTool(ws, palette, history),
    fill: new FillTool(ws, palette, history),
    picker: new PickerTool(ws, palette, history),
    move: new MoveTool(ws, palette, history, canvasArea),
    zoom: new ZoomTool(ws, palette, history, canvasArea),
  };
  let activeTool = tools.brush;
  const CURSORS = { move: "grab", zoom: "zoom-in" };

  for (const btn of document.querySelectorAll("#toolbar .tool-btn")) {
    btn.addEventListener("click", () => {
      document.querySelector("#toolbar .active")?.classList.remove("active");
      btn.classList.add("active");
      activeTool = tools[btn.dataset.tool];
      canvasArea.style.cursor = CURSORS[btn.dataset.tool] || "";
      ws.hideBrushCursor();
    });
  }

  const previewCanvas = ws.preview;
  previewCanvas.addEventListener("pointerdown", (e) => {
    if (!ws.ready) return;
    if (ws.locked && activeTool !== tools.move && activeTool !== tools.zoom) {
      showToast("Слой заблокирован — отпустите замок в панели «Слои»");
      return;
    }
    previewCanvas.setPointerCapture(e.pointerId);
    activeTool.onDown(ws.toCanvasPoint(e), e);
  });
  previewCanvas.addEventListener("pointermove", (e) => activeTool.onMove(ws.toCanvasPoint(e), e));
  previewCanvas.addEventListener("pointerup", (e) => {
    activeTool.onUp(ws.toCanvasPoint(e), e);
    updateThumb();
    if (
      activeTool instanceof BrushTool ||
      activeTool instanceof RectTool ||
      activeTool instanceof FillTool
    ) {
      Autosave.schedule();
    }
  });
  previewCanvas.addEventListener("pointerleave", () => activeTool.onLeave());
  previewCanvas.addEventListener("contextmenu", (e) => {
    if (activeTool === tools.zoom) e.preventDefault();
  });

  /* ---------- Undo / Redo ---------- */

  const btnUndo = $("btn-undo");
  const btnRedo = $("btn-redo");

  function syncHistoryButtons(canUndo, canRedo) {
    btnUndo.disabled = !canUndo;
    btnRedo.disabled = !canRedo;
    updateThumb();
  }
  history.onChange = syncHistoryButtons;

  function doUndo() {
    if (!history.undo()) { showToast("Отменять нечего"); return; }
    Autosave.schedule();
  }
  function doRedo() {
    if (!history.redo()) { showToast("Возвращать нечего"); return; }
    Autosave.schedule();
  }

  btnUndo.addEventListener("click", doUndo);
  btnRedo.addEventListener("click", doRedo);

  document.addEventListener("keydown", (e) => {
    if (!(e.ctrlKey || e.metaKey)) return;
    if (e.target.closest("input, textarea, select, [contenteditable]")) return;
    const k = e.key.toLowerCase();
    if (k === "z") {
      e.preventDefault();
      if (e.shiftKey) doRedo();
      else doUndo();
    } else if (k === "y") {
      e.preventDefault();
      doRedo();
    }
  });

  /* ---------- Меню «Файл» ---------- */

  const fileMenu = $("file-menu");
  const btnFile = $("btn-file");

  function closeFileMenu() { fileMenu.hidden = true; }

  btnFile.addEventListener("click", (e) => {
    e.stopPropagation();
    fileMenu.hidden = !fileMenu.hidden;
  });
  document.addEventListener("click", (e) => {
    if (!e.target.closest(".menu-wrap")) closeFileMenu();
  });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeFileMenu(); });

  /* ---------- Изоляция автосохранения по пользователю ---------- */

  let currentUserId = null;
  try {
    const me = await API.me();
    currentUserId = me.id;
  } catch {
    /* гость */
  }

  const userScope = currentUserId ? `u:${currentUserId}` : "guest";
  const imageId = new URLSearchParams(location.search).get("image");
  Autosave.setKey(imageId ? `${userScope}:album:${imageId}` : `${userScope}:canvas`);

  /* ---------- Новый холст (px / см / мм) ---------- */

  const dialog = $("new-canvas-dialog");

  function openCanvasDialog() {
    $("nc-width").value = ws.ready ? ws.width : 800;
    $("nc-height").value = ws.ready ? ws.height : 600;
    closeFileMenu();
    dialog.showModal();
  }

  $("mi-new").addEventListener("click", openCanvasDialog);
  $("btn-settings").addEventListener("click", openCanvasDialog);
  $("nc-cancel").addEventListener("click", () => dialog.close());

  $("new-canvas-form").addEventListener("submit", (e) => {
    e.preventDefault();
    if (location.search) window.history.replaceState(null, "", "editor.html");
    Autosave.setKey(`${userScope}:canvas`);
    const unit = $("nc-unit").value;
    const dpi = Math.max(10, Math.min(1200, Number($("nc-dpi").value) || 96));
    let w = Number($("nc-width").value);
    let h = Number($("nc-height").value);
    if (unit === "cm") { w = (w / 2.54) * dpi; h = (h / 2.54) * dpi; }
    else if (unit === "mm") { w = (w / 25.4) * dpi; h = (h / 25.4) * dpi; }
    w = Math.max(1, Math.min(10000, Math.round(w)));
    h = Math.max(1, Math.min(10000, Math.round(h)));
    ws.createCanvas(w, h);
    history.clear();
    dialog.close();
    showToast(`Холст ${w} × ${h} px создан`);
  });

  /* ---------- Смена размера → показать холст, спрятать пустое состояние ---------- */

  let suppressAutosave = false;

  ws.onSizeChange = (w, h) => {
    emptyState.hidden = true;
    ws.stack.hidden = false;
    $("info-size").textContent = `${w} × ${h}`;
    updateThumb();
    if (!suppressAutosave) Autosave.schedule();
  };

  /* ---------- Скачать на устройство ---------- */

  async function download(format) {
    if (!ws.ready) { showToast("Сначала создайте холст"); return; }
    closeFileMenu();
    const blob = await ws.exportBlob(format);
    const ext = blob.type === "image/webp" ? "webp" : "png";
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `fastister-${new Date().toISOString().slice(0, 19).replaceAll(":", "-")}.${ext}`;
    a.click();
    URL.revokeObjectURL(url);
  }

  $("mi-png").addEventListener("click", () => download("png"));
  $("mi-webp").addEventListener("click", () => download("webp"));

  /* ---------- Открыть файл с локальной машины ---------- */

  const fileInput = $("file-input");
  $("mi-open").addEventListener("click", () => { closeFileMenu(); fileInput.click(); });
  fileInput.addEventListener("change", async () => {
    const file = fileInput.files[0];
    fileInput.value = "";

    if (!file) return;
    if (location.search) window.history.replaceState(null, "", "editor.html");
    Autosave.setKey(`${userScope}:canvas`);

    try {
      const bitmap = await createImageBitmap(file);
      await ws.loadImage(bitmap);
      history.clear();
      showToast(`Загружено: ${bitmap.width} × ${bitmap.height} px`);
    } catch {
      alert("Не удалось прочитать изображение");
    }
  });

  /* ---------- Сохранить в личный альбом ---------- */

  $("mi-save").addEventListener("click", async () => {
    closeFileMenu();
    if (!ws.ready) { showToast("Сначала создайте холст"); return; }
    try {
      await API.me();
    } catch {
      if (confirm("Сохранение в альбом доступно после входа. Перейти к авторизации?")) {
        location.href = "login.html";
      }
      return;
    }
    const blob = await ws.exportBlob("png");
    const actualFmt = blob.type === "image/webp" ? "webp" : "png";
    try {
      const created = await API.uploadImage(blob, actualFmt);
      history.clear();
      showToast(`Сохранено в альбом: ${created.width} × ${created.height} px (${actualFmt.toUpperCase()})`);
    } catch (err) {
      alert(err.message);
    }
  });

  /* ---------- Загрузка работы из альбома или автосохранения ---------- */

  if (imageId) {
    if (!currentUserId) {
      location.replace("login.html");
      return;
    }
    Autosave.init(ws, showToast).then(async (restored) => {
      if (restored) {
        history.clear();
        return;
      }
      try {
        const res = await fetch(API.imageFileUrl(imageId), { credentials: "same-origin" });
        if (!res.ok) throw new Error();
        const blob = await res.blob();
        suppressAutosave = true;
        await ws.loadImage(await createImageBitmap(blob));
        suppressAutosave = false;
        history.clear();
      } catch {
        suppressAutosave = false;
        alert("Не удалось открыть работу из альбома");
      }
    });
  } else {
    Autosave.init(ws, showToast).then((restored) => {
      if (!restored) return;
      history.clear();
      showToast(`Восстановлен последний холст ${ws.width} × ${ws.height} px`);
    });
  }

  /* ---------- Уведомления ---------- */

  let toastTimer = null;
  function showToast(text) {
    let el = document.getElementById("fastister-toast");
    if (!el) {
      el = document.createElement("div");
      el.id = "fastister-toast";
      el.hidden = true;
      document.body.append(el);
    }
    el.textContent = text;
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => (el.hidden = true), 3000);
  }
})();
