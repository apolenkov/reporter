# Окружение и переменные

Part of [Онбординг разработчика](onboarding.md).

## 4. Окружение и переменные

Файлы окружения:

- **Корневой `.env`** — единый native-контракт. Его явно загружают package
  scripts API и Web. Образец — `.env.example`, скопируй его в `.env`.
- **`apps/web/.env*` не требуется** для штатного запуска. Не создавай второй
  источник значений без отдельной причины: уже экспортированная shell-переменная
  имеет приоритет над корневым файлом.

Важная тонкость: переменные `NEXT_PUBLIC_*` должны быть доступны процессу web,
иначе браузер их не увидит. Например, `NEXT_PUBLIC_SENTRY_DSN` нужен в окружении
web, чтобы заработала корреляция ошибок с трейсами (см. раздел 6). В production
он компилируется в Web-образ, поэтому изменение требует новой сборки.

Локальные зависимости (Postgres с pgvector, Redis, Mailpit, Gotenberg) работают в
Kubernetes OrbStack, namespace `wr-dev`. `pnpm deps:up` применяет
`deploy/local-dev/deps.yaml`, `pnpm deps:down` останавливает поды, но не трогает
тома с данными; полный сброс — `kubectl delete namespace wr-dev`. OrbStack
публикует сервисы на localhost: Postgres `5432`, Redis `6379`, Mailpit SMTP
`1025` и UI `8025`, Gotenberg `3010`. Рендерер открывает печатную страницу
через алиас `host.internal`, поэтому в `.env` стоит
`PDF_BASE_URL=http://host.internal:3000`, а `GOTENBERG_URL=http://localhost:3010`.

Переход со старого Docker Compose: порты выше должны быть свободны. Останови
старые контейнеры `weeklyreport-postgres-1`, `-redis-1`, `-mailpit-1`,
`-gotenberg-1` (`docker stop`, без `down -v`), затем `pnpm deps:up` и заново
`pnpm db:bootstrap:local demo`: данные старого тома не переносятся, это
синтетическая база. Образец `.env` обновлён (`PDF_BASE_URL`, `GOTENBERG_URL`,
`OTEL_SDK_DISABLED=true`); перенеси эти строки в свой `.env`.

Аутентификация локально:

- `AUTH_DEV_MODE=true` включает dev-вход через `/auth/dev-login`.
- `NEXT_PUBLIC_DEV_ROLE_SWITCHER=true` показывает переключатель ролей в UI.
- В продакшене dev-флаги запрещены — api не стартует с ними при
  `NODE_ENV=production` (защита в `apps/api/src/lib/dev-auth-fence/dev-auth-fence.ts`). Там
  работает только Keycloak SAML.

Для [показа панели замечаний на этом Mac](feedback-demo.md) есть команда
`pnpm demo:feedback`. Она запускает локальный адаптер на порту 4747.

Для проверки обратной связи с переключением ролей запусти отдельный локальный
контур:

```bash
pnpm dev:feedback
```

Команда включает dev-only панель Agentation и переключатель в верхнем меню. Через него
можно войти под любым сидированным Lead, Head, Admin или Viewer и выбрать
`Wipe + reseed` для профилей minimal, demo, full или stress. Сброс остаётся
доступен только для точной одноразовой базы, принятой destructive guard;
первичную базу подготовь штатной командой из следующего раздела.

Agentation отправляет sessions, annotations, статусы и threads в
same-origin backend WeeklyReport; источником истины остаётся PostgreSQL.
Штатный `agentation-mcp` `1.3.2` запускается только как MCP-клиент к этому
adapter API, без собственного HTTP-сервера и без локальной SQLite:

```bash
pnpm agentation:mcp
```

Команда эквивалентна
`agentation-mcp server --mcp-only --http-url http://127.0.0.1:3002/api/v1/agentation`.
Браузерная UI-аутентификация идёт через текущую WeeklyReport session-cookie;
MCP не получает эту cookie автоматически. Для агентского доступа adapter
должен принимать отдельный agent credential из переменной
`AGENTATION_API_KEY`, переданной через локальное окружение.
Adapter принимает этот ключ только от loopback-соединения; совпадающий ключ с
удалённого адреса получает отказ.
Само значение ключа не записывай в репозиторий, shell history,
конфигурацию агента или документацию. Пока ключ не настроен, MCP-команду можно
использовать только для локального контурного теста, не для production.
