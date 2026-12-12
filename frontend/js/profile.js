const GENDER_LABELS = { male: "Мужской", female: "Женский" };

document.addEventListener("DOMContentLoaded", async () => {
  window.addEventListener("pageshow", (e) => { if (e.persisted) location.reload(); });

  let me;
  try {
    me = await API.me();
  } catch {
    location.replace("login.html");
    return;
  }
  document.documentElement.classList.remove("auth-wait");

  const initials = me.nickname
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w.charAt(0).toUpperCase())
    .join("") || "F";
  document.getElementById("p-avatar").textContent = initials;
  document.getElementById("p-name").textContent = me.nickname;
  document.getElementById("p-since").textContent =
    "В Fastister с " + new Date(me.created_at).toLocaleDateString("ru-RU", {
      day: "numeric",
      month: "long",
      year: "numeric",
    });
  document.getElementById("p-nickname").value = me.nickname;
  document.getElementById("p-email").value = me.email;
  document.getElementById("p-birth").value = new Date(me.birth_date + "T00:00:00Z")
    .toLocaleDateString("ru-RU", { day: "2-digit", month: "2-digit", year: "numeric" });
  document.getElementById("p-gender").value = GENDER_LABELS[me.gender] || me.gender;

  try {
    const data = await API.listImages();
    const items = Array.isArray(data) ? data : (data.items || []);
    const limit = data.limit ?? 100;
    document.getElementById("p-album-count").textContent = `${items.length} из ${limit} работ`;
  } catch { /* счётчик останется нулевым */ }

  const logout = document.getElementById("logout-link");
  if (logout) {
    logout.addEventListener("click", async (e) => {
      e.preventDefault();
      try { await API.logout(); } catch {}
      if (typeof Autosave !== "undefined") {
        await Autosave.clear("guest:canvas");
      }
      location.href = "index.html";
    });
  }
});
