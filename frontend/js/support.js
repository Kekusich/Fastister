document.addEventListener("DOMContentLoaded", () => {
  const form = document.getElementById("ticket-form");
  const errBox = document.getElementById("form-error");
  const okBox = document.getElementById("form-ok");
  const dropzone = document.getElementById("dropzone");
  const fileInput = document.getElementById("attachment");
  const dzNote = document.getElementById("dz-note");

  const MAX_MB = 10;
  let file = null;

  let prefillEmail = "";
  API.me()
    .then((me) => {
      prefillEmail = me.email;
      const email = document.getElementById("email");
      if (!email.value) email.value = me.email;
    })
    .catch(() => { /* гость — оставляем поле пустым */ });

  dropzone.addEventListener("click", () => fileInput.click());
  dropzone.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); fileInput.click(); }
  });

  fileInput.addEventListener("change", () => {
    file = fileInput.files[0] || null;
    dropzone.classList.toggle("has-file", !!file);
    if (!file) {
      dzNote.textContent = "PNG, JPG · до 10 МБ";
      return;
    }
    if (file.size > MAX_MB * 1024 * 1024) {
      errBox.textContent = `Файл больше ${MAX_MB} МБ - выберите поменьше`;
      file = null;
      fileInput.value = "";
      dropzone.classList.remove("has-file");
      dzNote.textContent = "PNG, JPG · до 10 МБ";
      return;
    }
    errBox.textContent = "";
    dzNote.textContent = file.name;
  });

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    errBox.textContent = "";
    okBox.hidden = true;

    const fd = new FormData();
    fd.append("email", document.getElementById("email").value.trim());
    fd.append("subject", document.getElementById("subject").value.trim());
    fd.append("body", document.getElementById("body").value.trim());
    fd.append("type", document.getElementById("type").value);
    if (file) fd.append("file", file);

    try {
      const res = await API.sendTicket(fd);
      okBox.textContent = res.message || "Обращение отправлено";
      okBox.hidden = false;
      form.reset();
      if (prefillEmail) document.getElementById("email").value = prefillEmail;
      file = null;
      fileInput.value = "";
      dropzone.classList.remove("has-file");
      dzNote.textContent = "PNG, JPG · до 10 МБ";
    } catch (err) {
      errBox.textContent = err.message;
    }
  });
});
