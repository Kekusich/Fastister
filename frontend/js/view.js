document.addEventListener("DOMContentLoaded", async () => {
  const token = new URLSearchParams(location.search).get("t");
  const img = document.getElementById("view-image");
  const meta = document.getElementById("view-meta");
  const err = document.getElementById("view-error");

  if (!token) { err.hidden = false; return; }
  try {
    const data = await API.shareMeta(token);
    img.src = data.file_url;
    img.hidden = false;
    meta.textContent = `${data.width} × ${data.height} px · ${data.format.toUpperCase()}`;
  } catch {
    err.hidden = false;
  }
});
