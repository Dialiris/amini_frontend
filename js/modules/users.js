// Список зарегистрированных пользователей
const users = [];

// Поиск пользователя по логину
function findUser(username) {
    return users.find(function(user) {
        return user.username === username;
    });
}

// Регистрация нового пользователя
function registerUser(displayName, username, password) {
    // Проверяем, существует ли такой логин
    if (findUser(username)) {
        return false;
    }

    const newUser = {
        id: Date.now(),
        displayName: displayName,
        username: username,
        password: password
    };

    users.push(newUser);

    return newUser;
}