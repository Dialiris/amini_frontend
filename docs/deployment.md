# Amini Frontend — развертывание

## Архитектура

Frontend и backend запускаются в отдельных Docker-контейнерах.

- Frontend: React, TypeScript, Vite, Nginx.
- Backend: Go HTTP API и WebSocket.
- Database: PostgreSQL.

Frontend собирается на этапе Docker build, а Nginx раздаёт готовые статические файлы.

## Переменные окружения

| Переменная | Значение по умолчанию | Назначение |
|---|---|---|
| VITE_API_URL | http://localhost:8000 | Адрес backend API |
| FRONTEND_PORT | 3000 | Порт frontend на хосте |
| CSP_CONNECT_SRC | http://localhost:8000 ws://localhost:8000 | Разрешённые CSP-соединения |

`VITE_API_URL` — переменная времени сборки. После изменения необходимо пересобрать frontend.

`CSP_CONNECT_SRC` задаётся при запуске Nginx.

## Локальный запуск

1. Скопировать `.env.example` в `.env`.
2. Убедиться, что backend и frontend репозитории находятся рядом.
3. Из корня frontend выполнить:

```powershell
docker compose -f ..\amini_backend\docker-compose.yml -f docker-compose.yml config
```

Если конфигурация корректна, запустить оба сервиса:

```powershell
docker compose -f ..\amini_backend\docker-compose.yml -f docker-compose.yml up -d --build
```

Frontend будет доступен по адресу:

http://localhost:3000

Backend API:

http://localhost:8000

Проверка backend:

http://localhost:8000/healthz

Проверка frontend:

http://localhost:3000/healthz

## Управление контейнерами

Просмотр состояния:

```powershell
docker compose -f ..\amini_backend\docker-compose.yml -f docker-compose.yml ps
```

Просмотр логов:

```powershell
docker compose -f ..\amini_backend\docker-compose.yml -f docker-compose.yml logs -f
```

Остановка:

```powershell
docker compose -f ..\amini_backend\docker-compose.yml -f docker-compose.yml down
```

## Безопасность

Frontend использует:

- Multi-stage Docker build.
- Nginx для раздачи production-сборки.
- Content Security Policy.
- X-Content-Type-Options.
- X-Frame-Options.
- Referrer-Policy.
- Permissions-Policy.
- Read-only filesystem.
- Ограничение Linux capabilities.
- no-new-privileges.

Backend продолжает использовать собственные настройки безопасности, healthcheck и Docker network.

## Production

Для production необходимо:

1. Настроить HTTPS на внешнем reverse proxy или балансировщике.
2. Указать публичный HTTPS URL backend в `VITE_API_URL`.
3. Указать соответствующие HTTPS и WSS адреса в `CSP_CONNECT_SRC`.
4. Добавить frontend HTTPS-origin в `ALLOWED_ORIGINS` backend.
5. Установить `COOKIE_SECURE=true`.
6. Использовать `APP_ENV=production` и уникальный `JWT_SECRET`.
7. Не использовать development-секреты и пароли.

При изменении `VITE_API_URL` frontend необходимо пересобрать.