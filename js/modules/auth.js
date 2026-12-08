const authContainer = document.getElementById("auth-container");

// Поля регистрации
const registerDisplayName = document.getElementById("register-display-name");
const registerUsername = document.getElementById("register-username");
const registerPassword = document.getElementById("register-password");

// Кнопка регистрации
const registerButton = document.getElementById("register-button");

// Получаем элементы форм
const registerForm = document.getElementById("register-form");
const loginForm = document.getElementById("login-form");
const messenger = document.getElementById("messenger");

// Получаем ссылки для переключения форм
const showLoginButton = document.getElementById("show-login");
const showRegisterButton = document.getElementById("show-register");

// Переключение на форму входа
showLoginButton.addEventListener("click", function(event) {
    event.preventDefault();

    registerForm.classList.add("hidden");
    loginForm.classList.remove("hidden");
});

// Переключение на форму регистрации
showRegisterButton.addEventListener("click", function(event) {
    event.preventDefault();

    loginForm.classList.add("hidden");
    registerForm.classList.remove("hidden");
});

// Вход в аккаунт
document.getElementById("login-button").addEventListener("click", function() {
    const username = document.getElementById("login-username").value.trim();
    const password = document.getElementById("login-password").value;

    // Ищем пользователя
    const user = findUser(username);

    // Проверяем логин и пароль
    if (!user || user.password !== password) {
        alert("Неверный логин или пароль");
        return;
    }

    // Скрываем окно авторизации
    authContainer.classList.add("hidden");

    // Открываем мессенджер
    messenger.classList.remove("hidden");

    // Устанавливаем текущего пользователя
    switchUser(user.username);

    // Очищаем поле пароля
    document.getElementById("login-password").value = "";
});

// Регистрация пользователя
registerButton.addEventListener("click", function() {
    const displayName = registerDisplayName.value.trim();
    const username = registerUsername.value.trim();
    const password = registerPassword.value;

    // Создаём пользователя
    const newUser = registerUser(displayName, username, password);

    if (!newUser) {
        alert("Пользователь с таким логином уже существует");
        return;
    }

    alert("Регистрация прошла успешно!");

    // Очищаем поля
    registerDisplayName.value = "";
    registerUsername.value = "";
    registerPassword.value = "";

    // Переключаемся на форму входа
    registerForm.classList.add("hidden");
    loginForm.classList.remove("hidden");

    // Подставляем логин зарегистрированного пользователя
    document.getElementById("login-username").value = newUser.username;
});

// Выход из аккаунта
document.getElementById("logout-button").addEventListener("click", function() {
    // Скрываем мессенджер
    messenger.classList.add("hidden");

    // Показываем форму авторизации
    authContainer.classList.remove("hidden");

    // Возвращаем форму регистрации
    loginForm.classList.add("hidden");
    registerForm.classList.remove("hidden");
});