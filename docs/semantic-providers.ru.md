# Semantic Provider API v0: включение и свой коннектор

Экспериментальный API включён в **0.1.0-alpha.4**, 29 ноября 2026. По умолчанию выключен. Используйте npm SDK или source checkout.

```sh
npm install --ignore-scripts @sanmen87/core@0.1.0-alpha.4
```

В приложении импортируйте SDK из `@sanmen87/core`. Пример runner/нормализатор находится в публичном checkout; отдельная CLI-команда через npm не устанавливается.

## Что работает

- Typed contract, capability flags, registry и явный SDK-вызов `ContextEngine.observeSemantics()`.
- Встроенный `native`: диагностическая проекция существующего Tree-sitter + Scoped Resolver v5.
- Регистрация своего provider через доверенный код host.
- Только режим `observe`: результаты возвращаются отдельно, не записываются в Native/Evidence Graph, Ledger, Verified Task State или recovery.
- Ошибки/timeout/неполнота имеют явные статусы; результаты не становятся approved checks.

SCIP importer, LSP, Compiler API, Pyright, Go и Rust connectors **ещё не реализованы**. ID в JSON не устанавливает пакет, не загружает JavaScript и не запускает indexer. Полноценной plugin system нет.

```mermaid
flowchart LR
  Host[Trusted SDK host] --> Registry[Provider Registry]
  Registry --> Native[Native observer]
  Registry --> Custom[Registered custom provider]
  Native --> Normalize[Source and schema validation]
  Custom --> Normalize
  Normalize --> Report[Separate observe report]
  Pipeline[Existing Native indexing] --> Graph[Native / Evidence Graph]
  Graph -. read existing snapshot .-> Native
```

Главный indexing pipeline продолжает работать прежним способом. В v0 нет переключения основного retrieval backend на внешний semantic provider и нет автоматического объединения связей разных анализаторов.

## 1. Запустить встроенное наблюдение

Нужны Node.js >=22.19, Git, ripgrep и установленные зависимости checkout. Модель/LM Studio не требуются.

```sh
npm ci --ignore-scripts --no-audit --no-fund
npm run typecheck
npm run build
node --experimental-strip-types examples/semantic/observe.ts "/path/to/project" examples/semantic/native-observe.json
```

В PowerShell путь проекта можно указать как `"D:\work\my-project"`. При блокировке npm.ps1 используйте `npm.cmd`. Остальные аргументы и JSON одинаковы на Windows/Linux.

[Готовый конфиг](../examples/semantic/native-observe.json):

```json
{
  "mode": "observe-only",
  "retrieval": {"backend": "hybrid-native"},
  "hybrid": {"symbolResolution": "scoped", "enableVector": false},
  "semantic": {
    "enabled": true,
    "mode": "observe",
    "providers": ["native"],
    "timeoutMs": 5000,
    "maxFiles": 256,
    "maxSourceBytes": 8388608,
    "maxFacts": 10000,
    "maxResultBytes": 4194304
  }
}
```

[Скрипт](../examples/semantic/observe.ts) явно выполняет обычную индексацию в `.context-engine`, затем вызывает наблюдение и выводит JSON. Сам Native observer индекс не обновляет. Для сохранения отчёта можно перенаправить stdout в файл **за пределами индексируемой папки проекта**; иначе новый report-файл сам изменит inventory.

В SDK:

```typescript
import { ContextEngine } from "@sanmen87/core";

const engine = await ContextEngine.open(projectRoot, { config });
try {
  await engine.reindex(); // явная подготовка Native snapshot
  const report = await engine.observeSemantics();
  console.log(JSON.stringify(report, null, 2));
} finally {
  engine.close();
}
```

При `semantic.enabled: false` вызов возвращает `DISABLED`, не читает исходники и не вызывает providers. Это default. Обычный `ContextEngine.open` сохраняет свои прежние действия по открытию хранилища.

**В Pi/MCP одного конфига недостаточно:** автоматический hook/tool для этого API не добавлен. Установка extension и `CCE_CONFIG` не запускают semantic observers. Для своего host вызывайте SDK явно.

## 2. Как читать результат

Верхний статус — `DISABLED` или `OBSERVED`; `OBSERVED` означает выполнение диагностического запроса, а не успех всех анализаторов. Для каждого configured ID возвращаются providerId/version, status, identity, facts и diagnostics.

| Статус provider | Значение |
| --- | --- |
| COMPLETE | Provider закончил ответ по переданным входам; не доказательство полного runtime graph |
| PARTIAL | Сохранена видимая неполнота/омиссии/лимит; проверяйте diagnostic codes |
| UNAVAILABLE | ID не зарегистрирован, Native не подготовлен или source closure/identity не совпадает |
| TIMEOUT / ERROR | Асинхронный deadline / исключение; facts пусты, ошибка не маскируется UNKNOWN |
| INVALID | Schema, capability, SHA/range или result quota нарушены; весь результат отклонён |
| STALE | Файлы изменились во время анализа; успешные facts удалены из текущего ответа |

У всех observations: `mode: observe`, `observation: INFERRED`, `verification: UNVERIFIED`, `trusted: false`. Даже `STATIC_RESOLVED` не доказывает выполнение/правильность кода.

Native adapter требует hybrid-native/scoped, явный refresh в текущем процессе, совпадение индексного fingerprint и полной source closure. При выборе только части indexed файлов он возвращает UNAVAILABLE. Он выдаёт definitions и агрегированные CALLS/REFERENCES/INHERITS relations; **bindings capability=false**, полного Binding Model v2 нет.

По умолчанию SDK берёт разрешённый inventory. Binary/unreadable/redacted inputs пропускаются с PARTIAL и `SOURCE_INPUT_OMITTED`; явно запрошенный недоступный файл вызывает ошибку до provider call. Source/file quotas также прерывают запрос явно. `maxFacts/maxResultBytes` действуют на каждый provider result, `maxSourceBytes` — на принятые входы. Верхний отчёт имеет дополнительный metadata overhead.

## 3. Подключить свой provider

Реальные публичные типы: [contracts.ts](../packages/core/src/semantic/contracts.ts), [registry.ts](../packages/core/src/semantic/registry.ts). Поддерживаются DEFINITION / REFERENCE / BINDING / RELATION facts; source spans — относительный путь, SHA-256 и inclusive 1-based line range. Это не точные callsite columns.

Provider реализует `id`, `version`, `analysisFingerprint`, capabilities и `analyze(request, signal)`. Fingerprint должен включать **версию реального анализатора и его настройки**, а не только версию wrapper.

[Рабочий пример нормализатора](../examples/semantic/definition-connector.ts) реализует definitions-only provider поверх вашего `DefinitionClient`. Пример не содержит готового SCIP/LSP транспорта. Типизированный тест проверяет этот же файл, а не копию документационного кода.

В своём host:

```typescript
import { ContextEngine } from "@sanmen87/core";
// createDefinitionConnector — пример из examples/semantic/definition-connector.ts.
// client — ваша реализация DefinitionClient с явно выбранным локальным анализатором.
const connector = createDefinitionConnector(client);
const engine = await ContextEngine.open(projectRoot, {
  config: {
    retrieval: { backend: "hybrid-native" },
    hybrid: { symbolResolution: "scoped", enableVector: false },
    semantic: { enabled: true, providers: ["native", client.id] }
  },
  semanticProviders: [connector]
});
try {
  await engine.reindex();
  const report = await engine.observeSemantics({
    analysisConfig: { target: "your-target", features: ["your-feature"] }
  });
} finally {
  engine.close();
}
```

`semanticProviders` регистрирует доверенный код, `semantic.providers` выбирает вызываемые ID. Незарегистрированный ID даёт UNAVAILABLE; native indexing при этом не переключается. Зарегистрированные, но не выбранные providers не вызываются. ID native зарезервирован встроенным адаптером.

Для отдельного SDK runner можно напрямую использовать `SemanticProviderRegistry.register/list/observe`; там caller сам готовит и проверяет разрешённый snapshot. Registry не получает workspace root и не является заменой файловым guards сервиса ContextEngine.

## 4. Требования к автору коннектора

1. **Capabilities — только фактически поддерживаемые.** Definitions/references не равны call resolution. Target declaration/signature не обязательно implementation. Неизвестный target — null с resolution UNKNOWN, operational failure — отдельный status.
2. **Нормализация source.** Переведите URI/offset/encoding в разрешённые относительные paths и line ranges, сопоставьте SHA. Target вне переданного snapshot отклоняется; внешний индекс не открывает доступ к чужим файлам/checkpoints.
3. **Analysis identity.** Request содержит projectId, sourceSnapshot и hash переданного analysisConfig. Adapter fingerprint учитывает analyzer/config versions. Все влияющие зависимости и конфигурации нужно включать в snapshot либо их pinned identities в analysisConfig/fingerprint; скрытые входы CCE проверить не может. Для Go важны build tags/GOOS/GOARCH, для Rust — cfg/features/target. Штатного dependency discovery у v0 нет.
4. **Изоляция исполнения.** Нельзя исполнять команды из source/checkpoint/config. Registry не является OS sandbox: доверенный JS provider работает в том же процессе. Deadline защищает от cooperative async зависания, но не прерывает бесконечный синхронный цикл. Внешний анализатор запускайте отдельным управляемым процессом; cancellation/kill, OS isolation, лимиты памяти/сети/диска обеспечиваются его host. Build scripts/proc macros/generators не включаются автоматически.
5. **Без конкурирующей authority.** Не добавляйте VERIFIED_PASS/trusted=true в facts. Diagnostics — bounded codes/severity, без raw stack/source/secrets. Provider agreement и source SHA не являются независимым acceptance.
6. **Протестируйте отказ.** Duplicate ID, missing tool, crash/timeout, unsupported capabilities, wrong SHA/span/path, изменение dependency/config, source race, quotas и отсутствие изменения Native/Evidence/Task State. Запускайте `npm run typecheck`, `npm run test:public`, `npm run build`.

## Что дальше

Первый внешний коннектор запланирован как **SCIP read-only importer готового файла**, без автоматического запуска indexer/compiler. Затем возможны LSP/Compiler API/Pyright/Go/Rust при отдельной фиксации условий и качестве. Этот API не подтверждает их готовность. Resolver v5 Gate C, semantic quality benchmark и сравнение coding acceptance остаются отдельными задачами.
