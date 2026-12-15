# База данных

Part of [Онбординг разработчика](onboarding.md).

## 5. База данных

Обычные базы не считаются одноразовыми. Сброс и пересоздание разрешены только
для точной loopback-базы, которую принимает destructive guard.

Штатная локальная разработка из `.env.example` намеренно использует
`weeklyreport_e2e`: это единственная seedable-база, которую guard считает
одноразовой. После запуска локальных Postgres и Redis выполни:

```bash
PRISMA_USER_CONSENT_FOR_DANGEROUS_AI_ACTION='e2e test database only' \
  pnpm db:bootstrap:local demo
```

Команда проверяет, что `DATABASE_URL` и `E2E_DATABASE_URL` указывают на одну
точную loopback-базу, затем последовательно создаёт её, применяет миграции и
заливает выбранный профиль. Каждый шаг повторно проверяет guard и согласие;
при первой ошибке следующие шаги не запускаются.

Повторный `pnpm db:seed:profile full` сохраняет существующее состояние
AI-провайдеров и промптов. Управляющая запись провайдера создаётся выключенной,
только если её ещё нет. `Wipe + reseed` сначала выполняет `prisma migrate reset`,
поэтому удаляет и это состояние перед заполнением выбранного профиля.

По умолчанию ассистент в dev/e2e выключен: seed не создаёт конфигурацию
провайдера. Включить её можно opt-in шагом `prisma/seed-ai-provider.ts`,
который `db:seed:profile` запускает после writers любого профиля: если в
незакоммиченном окружении задана `E2E_AI_PROVIDER_API_KEY`, шаг создаёт одну
активную ревизию провайдера с ключом, зашифрованным штатным
`AesGcmCredentialCodec` (`AI_PROVIDER_CONFIG_ENCRYPTION_KEY` /
`AI_PROVIDER_CONFIG_KEY_VERSION`), и включает `AiProviderControl`. Тогда же
обязательны `E2E_AI_PROVIDER_BASE_URL` (origin должен входить в
`AI_PROVIDER_ALLOWED_ORIGINS`), `E2E_AI_PROVIDER_MODEL`,
`E2E_AI_PROVIDER_EMBEDDING_MODEL` и `E2E_AI_PROVIDER_EMBEDDING_DIMENSIONS`.
Без ключа шаг завершается без записей, и ассистент остаётся выключенным.
Для реальных ответов дополнительно нужен
`REPORT_ASSISTANT_OUTBOUND_DATA_APPROVED=true` в окружении API. Значение ключа
никуда не коммитится; в лог выводится только masked-суффикс.

- Схема — `prisma/schema.prisma` и модели в `prisma/models/`. После init любые изменения оформляются
  отдельной forward-only additive Prisma migration и применяются через
  `prisma migrate deploy`; init и migration history должны оставаться
  синхронными. DB-native инварианты, которые Prisma не выражает, добавляются
  в соответствующую миграцию и закрепляются OpenSpec-контрактом.
- Профили bootstrap: `minimal`, `demo` (текущий продуктовый набор), `full` и
  `stress` (проверка объёма данных).
  Внутренние seed-слои остаются деталями реализации.
- Единая публичная точка входа — `prisma/seeds/profiles/seed-profile-validate/seed-profile.ts`; внутренние writers
  остаются раздельными.
- Защита операций с disposable-базой — `prisma/guards/destructive-guard.ts`:
  exact guard
  принимает только loopback и точные базы `weeklyreport_e2e` или
  `weeklyreport_e2e_lane_[a-o]_test`, без query/fragment, кодированных или
  лишних path-сегментов. Для каждой операции нужен отдельный
  `PRISMA_USER_CONSENT_FOR_DANGEROUS_AI_ACTION='e2e test database only'`; `ALLOW_PROD_DESTRUCTIVE`
  этот guard не обходит.
- Локальные операции с одноразовой тестовой БД также используют этот exact
  guard. Production restore остаётся отдельным entrypoint: он не использует это согласие и
  требует свой `RESTORE_CONSENT='restore the target database'` вдобавок к точному target и
  production-флагу.
- Redis требует явный `REDIS_DB`: обычная разработка использует логическую DB
  0, а одноразовые тестовые операции — DB, закреплённую за базой: 15 для
  `weeklyreport_e2e`, 1..12 для lane a..l (`weeklyreport_e2e_lane_a_test` → 1,
  `..._b_` → 2, …). Очистка сначала выполняет `SELECT <DB>` и только затем
  `FLUSHDB`; DB 0, 13, 14 и чужие DB не очищаются.

Подробные правила — в [`agent-rules.md`](agent-rules.md#database-safety),
раздел **Database safety**.
