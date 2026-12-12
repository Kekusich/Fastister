const Palette = {
  color: "#000000",
  thickness: 6,
  opacity: 1.0,

  _max: 10,
  _recent: [],
  _recentKey: "fastister:recent-colors",
  _recentEl: null,

  init(recentEl) {
    this._recentEl = recentEl;
    try {
      this._recent = JSON.parse(localStorage.getItem(this._recentKey)) || [];
    } catch {
      this._recent = [];
    }
    if (!Array.isArray(this._recent)) this._recent = [];
    this._recent = this._recent
      .filter((c) => typeof c === "string" && /^#[0-9a-f]{6}$/i.test(c))
      .slice(0, this._max);
    this._render();
  },

  setColor(color) {
    this.color = color;
    document.dispatchEvent(new CustomEvent("palette:color", { detail: color }));
  },

  addRecent(color) {
    if (!/^#[0-9a-f]{6}$/i.test(color)) return;
    const c = color.toLowerCase();
    this._recent = [c, ...this._recent.filter((x) => x !== c)].slice(0, this._max);
    try {
      localStorage.setItem(this._recentKey, JSON.stringify(this._recent));
    } catch { /* приватный режим — просто не сохраняем */ }
    this._render();
  },

  get recent() {
    return this._recent.slice();
  },

  _render() {
    if (!this._recentEl) return;
    this._recentEl.innerHTML = "";
    for (const c of this._recent) {
      const sw = document.createElement("div");
      sw.className = "swatch";
      sw.style.background = c;
      sw.title = c;
      sw.addEventListener("click", () => this.setColor(c));
      this._recentEl.append(sw);
    }
  },
};
