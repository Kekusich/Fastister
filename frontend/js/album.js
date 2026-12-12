document.addEventListener("DOMContentLoaded", async () => {
  window.addEventListener("pageshow", (e) => { if (e.persisted) location.reload(); });

  const state = document.getElementById("album-state");
  const grid = document.getElementById("album-grid");
  const quotaText = document.getElementById("quota-text");
  const quotaBar = document.getElementById("quota-bar");
  const quotaPct = document.getElementById("quota-pct");
  const countLabel = document.getElementById("count-label");
  const sortSelect = document.getElementById("sort-select");
  const banner = document.getElementById("share-banner");
  const bannerUrl = document.getElementById("share-url");

  let me;
  try {
    me = await API.me();
  } catch {
    location.replace("login.html");
    return;
  }

  document.documentElement.classList.remove("auth-wait");

  const logout = document.getElementById("logout-link");
  if (logout) {
    logout.addEventListener("click", async (e) => {
      e.preventDefault();
      try { await API.logout(); } catch {}
      location.href = "index.html";
    });
  }

  const fmtDate = (iso) =>
    new Date(iso).toLocaleDateString("ru-RU", { day: "2-digit", month: "2-digit", year: "numeric" });

  const fmtDateTime = (iso) =>
    new Date(iso).toLocaleString("ru-RU", { dateStyle: "short", timeStyle: "short" });

  let images = [];
  let ALBUM_LIMIT = 100;

  function updateQuota() {
    quotaText.textContent = `${images.length} из ${ALBUM_LIMIT} работ`;
    const pct = Math.round((images.length / ALBUM_LIMIT) * 100);
    quotaPct.textContent = `${pct}%`;
    quotaBar.style.width = `${pct}%`;
    countLabel.textContent = `Все работы · ${images.length}`;
  }

  function showBanner(url) {
    bannerUrl.value = location.origin + url;
    banner.hidden = false;
  }

  async function copyShare(img) {
    const { url } = await API.createShare(img.id);
    img.share_url = url;
    const full = location.origin + url;
    if (navigator.clipboard) await navigator.clipboard.writeText(full);
    showBanner(url);
    return full;
  }

  function closeMenus() {
    grid.querySelectorAll(".card-menu").forEach((m) => m.remove());
  }

  document.addEventListener("click", (e) => {
    if (!e.target.closest(".card-menu") && !e.target.closest(".dots-btn")) closeMenus();
  });

  function render() {
    grid.innerHTML = "";
    updateQuota();

    if (!images.length) {
      state.hidden = false;
      state.textContent = "Альбом пуст. Нарисуйте что-нибудь и нажмите «Сохранить в альбом»";
      return;
    }
    state.hidden = true;

    const sorted = images.slice().sort((a, b) => {
      const da = new Date(a.created_at).getTime();
      const db = new Date(b.created_at).getTime();
      return sortSelect.value === "old" ? da - db : db - da;
    });

    for (const img of sorted) {
      const card = document.createElement("div");
      card.className = "album-card" + (img.share_url ? " published" : "");

      const thumb = document.createElement("img");
      thumb.className = "album-thumb";
      thumb.alt = `Работа #${img.id}`;
      thumb.loading = "lazy";
      thumb.src = API.imageFileUrl(img.id);

      const body = document.createElement("div");
      body.className = "album-body";

      const nameRow = document.createElement("div");
      nameRow.className = "album-name-row";
      const name = document.createElement("span");
      name.className = "album-name";
      name.textContent = `Работа #${img.id}`;
      const dots = document.createElement("button");
      dots.className = "dots-btn";
      dots.type = "button";
      dots.title = "Действия";
      dots.textContent = "···";
      nameRow.append(name, dots);

      const meta = document.createElement("div");
      meta.className = "album-meta";
      const left = document.createElement("span");
      left.textContent =
        `${img.width} × ${img.height} · ${img.format.toUpperCase()}` +
        (img.share_url ? " · публичная ссылка" : "");
      const right = document.createElement("span");
      right.textContent = fmtDate(img.created_at);
      right.title = fmtDateTime(img.created_at);
      meta.append(left, right);

      body.append(nameRow, meta);
      card.append(thumb, body);
      grid.append(card);

      dots.addEventListener("click", (e) => {
        e.stopPropagation();
        closeMenus();
        const menu = document.createElement("div");
        menu.className = "menu card-menu";

        const mkItem = (label, fn, danger = false) => {
          const b = document.createElement("button");
          b.className = "menu-item";
          b.style.color = danger ? "var(--danger)" : "";
          b.textContent = label;
          b.addEventListener("click", (ev) => { ev.stopPropagation(); closeMenus(); fn(); });
          return b;
        };

        menu.append(
          mkItem("Открыть в редакторе", () => (location.href = `editor.html?image=${img.id}`)),
          mkItem("Скачать файл", () => {
            const a = document.createElement("a");
            a.href = API.imageFileUrl(img.id);
            a.download = `fastister-${img.id}.${img.format}`;
            a.click();
          }),
          mkItem("Опубликовать / копировать ссылку", async () => {
            try {
              await copyShare(img);
              render();
            } catch (err) {
              alert(err.message);
            }
          })
        );

        if (img.share_url) {
          menu.append(
            mkItem("Отозвать публичную ссылку", async () => {
              try {
                await API.revokeShare(img.id);
                if (bannerUrl.value === location.origin + img.share_url) {
                  banner.hidden = true;
                }
                img.share_url = null;
                render();
              } catch (err) {
                alert(err.message);
              }
            })
          );
        }

        menu.append(
          mkItem("Удалить", async () => {
            if (!confirm("Удалить эту работу? Ссылка на нее перестанет действовать")) return;
            try {
              await API.deleteImage(img.id);
              if (img.share_url && bannerUrl.value === location.origin + img.share_url) {
                banner.hidden = true;
              }
              images = images.filter((x) => x.id !== img.id);
              render();
            } catch (err) {
              alert(err.message);
            }
          }, true)
        );
        card.append(menu);
      });
    }
  }

  async function load() {
    state.hidden = false;
    state.textContent = "Загрузка…";
    try {
      const data = await API.listImages();
      images = Array.isArray(data) ? data : (data.items || []);
      ALBUM_LIMIT = data.limit || 100;
    } catch (err) {
      state.textContent = `Не удалось загрузить альбом: ${err.message}`;
      return;
    }

    const shared = images.filter((i) => i.share_url);
    if (shared.length) showBanner(shared[0].share_url);
    render();
  }

  sortSelect.addEventListener("change", render);

  document.getElementById("share-copy").addEventListener("click", async () => {
    if (navigator.clipboard) await navigator.clipboard.writeText(bannerUrl.value);
  });

  document.getElementById("share-open").addEventListener("click", async () => {
    const url = bannerUrl.value;
    if (navigator.share) {
      try { await navigator.share({ url, title: "Работа в Fastister" }); return; } catch { /* отмена */ }
    }
    window.open(url, "_blank");
  });

  await load();
});
