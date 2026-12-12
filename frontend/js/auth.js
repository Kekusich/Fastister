/* Логика страниц login.html и register.html.
 * Дата рождения вводится как дд.мм.гггг (по макету) и уходит в API как ISO-дата.
 */
document.addEventListener("DOMContentLoaded", () => {
  const errBox = document.getElementById("form-error");
  const showError = (msg) => { if (errBox) errBox.textContent = msg; };

  /* Глаз — показать/скрыть пароль */
  for (const btn of document.querySelectorAll(".eye-btn")) {
    btn.addEventListener("click", () => {
      const input = document.getElementById(btn.dataset.target);
      if (!input) return;
      input.type = input.type === "password" ? "text" : "password";
    });
  }

  /* «Забыли пароль?» — заглушка до подключения почтового сервиса */
  const forgot = document.getElementById("forgot-link");
  if (forgot) {
    forgot.addEventListener("click", (e) => {
      e.preventDefault();
      showError("Восстановление пароля появится позже. Напишите нам через форму поддержки.");
    });
  }

  const loginForm = document.getElementById("login-form");
  if (loginForm) {
    loginForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      showError("");

      /* Сам факт заполнения — до любых запросов */
      const email = document.getElementById("email").value.trim();
      if (!email) {
        showError("Введите адрес электронной почты");
        return;
      }
      const password = document.getElementById("password").value;
      if (!password) {
        showError("Введите пароль");
        return;
      }

      try {
        await API.login({ email, password });
        location.href = "editor.html";
      } catch (err) {
        showError(err.message);
      }
    });
  }

  const regForm = document.getElementById("register-form");
  if (!regForm) return;

  /* Пол - два переключателя по макету */
  let gender = "";
  const toggles = document.querySelectorAll("#gender-toggles .toggle-btn");
  for (const btn of toggles) {
    btn.addEventListener("click", () => {
      gender = btn.dataset.gender;
      toggles.forEach((b) => b.classList.toggle("active", b === btn));
    });
  }

  /* дд.мм.гггг → YYYY-MM-DD.
   * Дата парсится строго в UTC (суффикс Z): иначе локальная полночь
   * при toISOString() уезжает на предыдущий день и в таймзонах UTC+N
   * (в т.ч. Москве) валидация проваливалась всегда — «кнопка молчит». */
  const parseBirthDate = (raw) => {
    const m = raw.trim().match(/^(\d{2})\.(\d{2})\.(\d{4})$/);
    if (!m) return null;
    const [, d, mo, y] = m;
    const iso = `${y}-${mo}-${d}`;
    const date = new Date(iso + "T00:00:00Z");
    if (Number.isNaN(date.getTime()) || iso !== date.toISOString().slice(0, 10)) return null;
    return iso;
  };

  regForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    showError("");

    /* Форма novalidate — все проверки делаем сами, в порядке полей формы */
    const nickname = document.getElementById("nickname").value.trim();
    if (nickname.length < 2 || nickname.length > 64) {
      showError("Введите имя пользователя: от 2 до 64 символов");
      return;
    }

    const birthISO = parseBirthDate(document.getElementById("birth_date").value);
    if (!birthISO) {
      showError("Дата рождения: введите в формате дд.мм.гггг, например 15.04.2001");
      return;
    }
    if (!gender) {
      showError("Выберите пол");
      return;
    }

    const email = document.getElementById("email").value.trim();
    if (!email) {
      showError("Введите адрес электронной почты");
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
      showError("Адрес почты выглядит неправильным, например example@mail.ru");
      return;
    }

    const password = document.getElementById("password").value;
    if (!password) {
      showError("Введите пароль");
      return;
    }
    if (password.length < 8 || password.length > 64) {
      showError("Пароль: от 8 до 64 символов");
      return;
    }
    if (password !== document.getElementById("password2").value) {
      showError("Пароли не совпадают");
      return;
    }

    try {
      await API.register({ email, password, nickname, birth_date: birthISO, gender });
      location.href = "editor.html"; // после регистрации сразу авторизованы
    } catch (err) {
      showError(err.message);
    }
  });
});
