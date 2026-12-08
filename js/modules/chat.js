
let currentUser = "Alice";
let activeContact = "";

// Элементы интерфейса
const currentUserElement = document.getElementById("current-user");
const chatNameElement = document.getElementById("chat-name");
const usersList = document.getElementById("users-list");

const chatWindow = document.getElementById("chat-window");

const messagesContainer = document.getElementById("messages");
const messageForm = document.getElementById("message-form");
const messageInput = document.getElementById("message-input");

// Общая история переписки
const messages = [];

// Переключение текущего пользователя после входа
function switchUser(username) {
    currentUser = username;

    const currentUserData = findUser(username);

    currentUserElement.textContent = currentUserData.displayName;

    activeContact = "";

    chatWindow.classList.add("hidden");

    renderUsers();
    renderMessages();
}

// Формирование списка пользователей

function renderUsers() {
    usersList.innerHTML = "";

    const currentUserData = findUser(currentUser);

    users.forEach(function(user) {
        // Не показываем самого себя
        if (user.username === currentUser) {
            return;
        }

        const contact = document.createElement("div");
        contact.classList.add("contact");

        if (user.displayName === activeContact) {
            contact.classList.add("active");
        }

        // Аватар
        const avatar = document.createElement("div");
        avatar.classList.add("avatar");
        avatar.textContent = user.displayName[0].toUpperCase();

        // Информация о пользователе
        const contactInfo = document.createElement("div");
        contactInfo.classList.add("contact-info");

        // Имя и статус
        const contactTop = document.createElement("div");
        contactTop.classList.add("contact-top");

        const name = document.createElement("strong");
        name.textContent = user.displayName;

        const status = document.createElement("span");
        status.classList.add("online-indicator");
        status.textContent = "В сети";

        contactTop.appendChild(name);
        contactTop.appendChild(status);

        // Последнее сообщение
        const lastMessageElement = document.createElement("span");
        lastMessageElement.classList.add("last-message");

        const lastMessage = currentUserData
            ? messages.filter(function(message) {
                return (
                    (message.sender === currentUser &&
                     message.recipient === user.displayName) ||
                    (message.sender === user.username &&
                     message.recipient === currentUserData.displayName)
                );
            }).at(-1)
            : null;

        lastMessageElement.textContent = lastMessage
            ? lastMessage.text
            : "Нет сообщений";

        contactInfo.appendChild(contactTop);
        contactInfo.appendChild(lastMessageElement);

        contact.appendChild(avatar);
        contact.appendChild(contactInfo);

        // Выбор собеседника
        contact.addEventListener("click", function() {
            activeContact = user.displayName;

            chatNameElement.textContent = user.displayName;

            chatWindow.classList.remove("hidden");

            const currentUserData = findUser(currentUser);

            // Отмечаем входящие сообщения как прочитанные
            messages.forEach(function(message) {
                if (
                    message.sender === user.username &&
                    message.recipient === currentUserData.displayName
                ) {
                    message.isRead = true;
                }
            });

            renderUsers();
            renderMessages();
        });

        usersList.appendChild(contact);
    });
}

// Отображение сообщений

function renderMessages() {
    messagesContainer.innerHTML = "";

    const currentUserData = findUser(currentUser);
    const contactUser = users.find(function(user) {
        return user.displayName === activeContact;
    });

    if (!currentUserData || !contactUser) {
        return;
    }

    // Показываем сообщения только выбранного диалога
    const conversationMessages = messages.filter(function(message) {
        return (
            (message.sender === currentUser &&
             message.recipient === activeContact) ||
            (message.sender === contactUser.username &&
             message.recipient === currentUserData.displayName)
        );
    });

    conversationMessages.forEach(function(message) {
        const messageElement = document.createElement("div");

        messageElement.classList.add("message");

        const isMyMessage = message.sender === currentUser;

        if (isMyMessage) {
            messageElement.classList.add("my-message");
        } else {
            messageElement.classList.add("other-message");
        }

        messageElement.innerHTML = `
            <div class="message-sender">${escapeHTML(message.sender)}</div>
            <div>${escapeHTML(message.text)}</div>
            <div class="message-time">
                ${escapeHTML(message.time)}
                ${isMyMessage
                    ? `<span class="message-status ${message.isRead ? "read" : ""}">
                        ${message.isRead ? "✓✓" : "✓"}
                       </span>`
                    : ""}
            </div>
        `;

        messagesContainer.appendChild(messageElement);
    });

    messagesContainer.scrollTop = messagesContainer.scrollHeight;
}

// Защита текста от HTML-вставок
function escapeHTML(text) {
    return text.replace(/[&<>"']/g, function(character) {
        const entities = {
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#039;"
        };

        return entities[character];
    });
}

// Отправка сообщения
messageForm.addEventListener("submit", function(event) {
    event.preventDefault();

    const text = messageInput.value.trim();

    if (text === "") {
        return;
    }

    if (!activeContact) {
        alert("Сначала выберите собеседника");
        return;
    }

    const now = new Date();

    const time = now.toLocaleTimeString("ru-RU", {
        hour: "2-digit",
        minute: "2-digit"
    });

    messages.push({
        sender: currentUser,
        recipient: activeContact,
        text: text,
        time: time,
        isRead: false
    });

    messageInput.value = "";

    renderMessages();
});
