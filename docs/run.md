# Локальный запуск

## Требования

Для запуска frontend в режиме разработки необходимы:

- Node.js;
- npm.

Для совместного запуска frontend и backend через Docker:

- Docker;
- Docker Compose.

## Получение проекта

Клонируйте репозиторий:

```bash
git clone https://github.com/Dialiris/amini_frontend.git
cd amini_frontend
```

Установите зависимости:

```bash
npm install
```

## Настройка окружения

Создайте `.env` на основе `.env.example`.

```env
VITE_API_URL=http://localhost:8000
FRONTEND_PORT=3000
CSP_CONNECT_SRC=http://localhost:8000 ws://localhost:8000
```

Переменная `VITE_API_URL` определяет адрес backend API.

## Запуск frontend

Выполните:

```bash
npm run dev
```

Vite запустит сервер разработки. Адрес будет указан в терминале.

Для полноценной работы приложения должен быть доступен backend.

## Проверка сборки

```bash
npm run build
```

Команда выполняет проверку TypeScript и собирает production-версию приложения.

## Проверка кода

```bash
npm run lint
```

Команда запускает ESLint для проверки исходного кода.

## Запуск frontend и backend через Docker

Если репозитории находятся в соседних каталогах, из корня frontend можно выполнить:

```powershell
docker compose -f ..\amini_backend\docker-compose.yml -f docker-compose.yml up -d --build
```

Проверить состояние контейнеров:

```powershell
docker compose -f ..\amini_backend\docker-compose.yml -f docker-compose.yml ps
```

Посмотреть логи:

```powershell
docker compose -f ..\amini_backend\docker-compose.yml -f docker-compose.yml logs -f
```

Остановить контейнеры:

```powershell
docker compose -f ..\amini_backend\docker-compose.yml -f docker-compose.yml down
```