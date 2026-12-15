# Кворика

Конструктор тестов и опросов. В комплекте исходники React, TypeScript, Vite и Tailwind CSS, готовая сборка интерфейса, сервер FastAPI и файл инициализации PostgreSQL с расширением pgvector.

## Запуск на компьютере

Распакуйте ZIP и откройте терминал в папке `Qvorika`. При запущенном Docker Desktop выполните:

```powershell
docker compose up --build
```

Сайт откроется по адресу [http://127.0.0.1:8000](http://127.0.0.1:8000/). При первом запуске Compose создаст локальную базу из файла `database/qvorika.sql`. Аккаунты, формы и результаты будут храниться в томе PostgreSQL между запусками. Для примера можно открыть [демонстрационный тест](http://127.0.0.1:8000/take/demo).

## Запуск с собственной PostgreSQL

Нужны Python 3.12 и PostgreSQL с pgvector. Создайте выделенную пустую базу. Подставьте свою строку подключения в `DATABASE_URL` и выполните команды в PowerShell:

```powershell
$env:DATABASE_URL = 'postgresql://USER:PASSWORD@127.0.0.1:5432/qvorika'
psql "$env:DATABASE_URL" -v ON_ERROR_STOP=1 -f database/qvorika.sql
python -m pip install -r requirements.txt
python -m uvicorn backend.main:app --host 127.0.0.1 --port 8000
```

В комплект входит `frontend/dist`, поэтому для этого запуска Node.js не нужен. Если меняете исходники интерфейса, пересоберите его:

```powershell
pnpm --dir frontend install --frozen-lockfile
pnpm --dir frontend build
```

## База и настройки

- `database/qvorika.sql` — чистая база для развёртывания со схемой, индексами и демонстрационным тестом.
- `backend/schema.sql` — схема, которую сервер использует при инициализации базы.
- `.env.example` — имена необязательных переменных для ИИ, почты и панели администратора. Для Docker Compose локальные значения можно сохранить в `.env`.

Для ручного создания и прохождения тестов и опросов ключи ИИ не нужны. Для размещения на Vercel настройте инициализированную PostgreSQL с pgvector и серверную переменную `DATABASE_URL`. Шаблон `vercel.json` входит в архив.
