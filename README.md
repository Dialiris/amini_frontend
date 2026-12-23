# Amini Frontend

Frontend защищённого корпоративного мессенджера Amini.

Приложение предоставляет интерфейс для регистрации и авторизации пользователей, обмена личными и групповыми сообщениями, управления устройствами, настройки уведомлений и работы с локальными криптографическими ключами.

## Технологический стек

- React 19
- TypeScript
- Vite
- React Router
- CSS
- Fetch API
- WebSocket
- Web Crypto API
- IndexedDB
- Docker
- Nginx

## Возможности

- Регистрация и авторизация пользователей.
- Личные и групповые чаты.
- Отправка и получение сообщений в реальном времени.
- Сквозное шифрование сообщений.
- Управление участниками и ролями групп.
- Упоминания пользователей.
- Отправка и получение файлов.
- Статусы сообщений.
- Синхронизация истории сообщений.
- Локальное хранение данных и криптографических ключей.
- Резервное копирование и восстановление ключей.
- Управление подключёнными устройствами.
- Поиск по локально сохранённым сообщениям.
- Push-уведомления.
- Экспорт и удаление пользовательских данных.

## Требования

Для локальной разработки:

- Node.js
- npm

Для запуска через Docker:

- Docker
- Docker Compose

## Установка

```bash
git clone https://github.com/Dialiris/amini_frontend.git
cd amini_frontend
npm install
```

## Настройка окружения

Создайте файл `.env` на основе `.env.example`.

```env
VITE_API_URL=http://localhost:8000
FRONTEND_PORT=3000
CSP_CONNECT_SRC=http://localhost:8000 ws://localhost:8000
```

`VITE_API_URL` — адрес backend API.

`FRONTEND_PORT` — порт frontend на компьютере.

`CSP_CONNECT_SRC` — разрешённые адреса для сетевых соединений согласно Content Security Policy.

## Запуск в режиме разработки

```bash
npm run dev
```

## Проверка проекта

Сборка:

```bash
npm run build
```

Проверка ESLint:

```bash
npm run lint
```

## Запуск через Docker

Frontend можно запустить совместно с backend с помощью Docker Compose.

Из корня frontend:

```powershell
docker compose -f ..\amini_backend\docker-compose.yml -f docker-compose.yml up -d --build
```

После запуска frontend будет доступен по адресу:

`http://localhost:3000`

Подробнее процесс запуска описан в [документации по развертыванию](docs/deployment.md).

## Структура проекта

```text
src/
├── app/          # Инициализация приложения, провайдеры и маршрутизация
├── features/     # Функциональные модули
├── pages/        # Страницы приложения
├── services/     # API, WebSocket, криптография и хранилище
├── shared/       # Общие типы и компоненты
├── styles/       # Глобальные стили
├── App.tsx
└── main.tsx      # Точка входа
```

## Маршруты приложения

| Маршрут | Назначение |
|---|---|
| `/login` | Авторизация |
| `/register` | Регистрация |
| `/messenger` | Мессенджер |
| `/settings` | Настройки |
| `/devices` | Управление устройствами |

Страницы мессенджера, настроек и устройств доступны после авторизации.

## Backend

Backend-репозиторий:

https://github.com/aleksejeei/amini_backend

Frontend взаимодействует с backend через HTTP API и WebSocket.

Адрес backend задаётся переменной `VITE_API_URL`.

## Документация

- [Архитектура приложения](docs/architecture.md)
- [Локальный запуск](docs/run.md)
- [API](docs/api.md)
- [WebSocket](docs/websocket.md)
- [Криптография](docs/encryption.md)
- [Развертывание](docs/deployment.md)