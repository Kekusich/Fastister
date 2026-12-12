const API = (() => {
  async function request(path, { method = "GET", json, form } = {}) {
    const opts = { method, credentials: "same-origin", headers: {} };
    if (json !== undefined) {
      opts.headers["Content-Type"] = "application/json";
      opts.body = JSON.stringify(json);
    } else if (form) {
      opts.body = form;
    }
    let res;
    try {
      res = await fetch(path, opts);
    } catch {
      throw new Error(
        "Нет связи с сервером."
      );
    }
    if (res.status === 204) return null;

    let data = null;
    try { data = await res.json(); } catch { /* ответ не JSON (например, файл) */ }

    if (!res.ok) {
      let detail = `Ошибка ${res.status}`;
      if (data && data.detail) {
        detail = typeof data.detail === "string" ? data.detail : "Проверьте правильность заполнения полей";
      }
      const err = new Error(detail);
      err.status = res.status;
      throw err;
    }
    return data;
  }

  return {
    register: (d) => request("/api/auth/register", { method: "POST", json: d }),
    login: (d) => request("/api/auth/login", { method: "POST", json: d }),
    logout: () => request("/api/auth/logout", { method: "POST" }),
    me: () => request("/api/auth/me"),

    listImages: () => request("/api/images"),
    uploadImage: (blob, format = "png") => {
      const f = new FormData();
      f.append("file", blob, `canvas.${format}`);
      f.append("format", format);
      return request("/api/images", { method: "POST", form: f });
    },
    imageFileUrl: (id) => `/api/images/${id}/file`,
    deleteImage: (id) => request(`/api/images/${id}`, { method: "DELETE" }),
    createShare: (id) => request(`/api/images/${id}/share`, { method: "POST" }),
    revokeShare: (id) => request(`/api/images/${id}/share`, { method: "DELETE" }),
    shareMeta: (token) => request(`/api/share/${token}`),
    sendTicket: (formData) => request("/api/support/tickets", { method: "POST", form: formData }),
  };
})();
