
# Amini Frontend

Клиентская часть Amini — защищённого корпоративного мессенджера.

## Технологический стек

- React 19
- TypeScript
- Vite
- CSS
- Fetch API
- WebSocket
- Web Crypto API
- IndexedDB

## Требования

- Node.js
- npm

## Установка

```bash
git clone https://github.com/Dialiris/amini_frontend.git
cd amini_frontend
npm install
```

## Настройка окружения

Создайте файл `.env` на основе `.env.example`:

```env
VITE_API_URL=http://localhost:8000
```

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

## Структура проекта

```text
src/
├── app/          # Инициализация приложения и провайдеры
├── pages/        # Страницы приложения
├── features/     # Функциональные модули
├── entities/     # Сущности предметной области
├── services/     # API, WebSocket, storage, crypto
├── shared/       # Общие компоненты, типы и утилиты
├── styles/       # Глобальные стили и CSS-переменные
└── main.tsx      # Точка входа
```

## Backend

Backend-репозиторий:

https://github.com/aleksejeei/amini_backend

Локальный адрес API по умолчанию:

`http://localhost:8000`

API-контракты и WebSocket-протокол должны соответствовать документации backend.

## Разработка

Работа над frontend разделена на этапы:

1. Архитектурный фундамент.
2. Регистрация и авторизация.
3. Основной интерфейс мессенджера.
4. WebSocket и соединение.
5. Криптография и локальное хранилище.
6. Личные сообщения.
7. Групповые чаты и вложения.
8. Настройки и дополнительные возможности.
9. Завершение и интеграция.
