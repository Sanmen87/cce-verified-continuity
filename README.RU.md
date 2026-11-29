# Code Context Engine — 0.1.0-alpha.4

**Русский** · [English](README.md)

CCE помогает локальным LLM продолжать разработку после compaction и возобновления сессии: сохраняет требования пользователя, историю действий и проверяемое состояние задачи, находит актуальный код и передаёт ограниченный recovery с происхождением сведений.

В alpha.4 включён opt-in [Evidence Graph v1](docs/evidence-graph-v1.md). [Offline-проверка](docs/evidence-graph-benchmark.md): current и combined — 48/48, projection-only — 32/48 по четырём повторениям двенадцати авторских случаев. Добавленная проекция увеличила задержку клиента; преимущество retrieval или экономия токенов не подтверждены. Автоматический recovery и инструменты адаптеров не менялись.

[Доработка v1.1](docs/evidence-graph-v11-validation.md): bounded metadata, общая выдача source и исправление MISSING. Combined сохранил 48/48 при меньших задержке и чтениях. Проверка тесного бюджета выявила остающуюся потерю приоритета seeds в source-aware упаковке; этот путь экспериментальный.

[Исправление Native rank](docs/evidence-rank-validation.md) устраняет эту потерю в экспериментальном клиенте: N02 доставлен 4/4, source-aware сравнялся с current — 28/32 pressure cases. Core-пагинация и verification не менялись; преимущество coding или экономия токенов не заявляются.

Следующий исследовательский milestone — [Graph Quality & Semantic Coverage](docs/graph-quality-milestone.md), до дальнейшего расширения upstream API. В него включён проект [Evidence Resolution & Native Fallback](docs/evidence-resolution-native-fallback.md): общая lineage Native/Graph не является независимым подтверждением. Этот план не реализует и не включает resolver.

[Первый dev-аудит Graph Quality](docs/graph-quality-dev-validation.md): 26/26 сущностей, 5/5 статических целей и 4/4 ожидаемых UNKNOWN на четырёх авторских Python/TypeScript проектах. Отрицательные controls и первоначальная ошибка оценщика сохранены. Это частичная dev-калибровка; held-out и runtime correctness не проверены. [Корпус и воспроизведение](evaluation/graph-quality/README.md).

[Adversarial held-out baseline](docs/graph-quality-adversarial-validation.md): 8 авторских проектов / 14 состояний с отдельным review, **quality FAIL**. У Native и Graph по 3 unsafe guesses и 3 пропуска; target precision/recall 24/27, temporal checks 25/25. Дальше — точечные regression tests и fixes resolver до fallback. Этот корпус уже spent; общего преимущества графа или coding не установлено.

[Safety fix scoped resolver](docs/graph-resolver-safety-fix.md): повтор на том же корпусе убрал все 3 unsafe guesses, сохранил 24/27 eligible targets и 25/25 temporal checks; старые resolver caches/projections инвалидируются. Исходный FAIL сохранён. Это corrected-on-spent regression, не новый held-out; три inherited/super пропуска остаются. Изменения в экспериментальной ветке, новый пакет не опубликован.

[Scoped Resolver v3](docs/scoped-resolver-v3-validation.md) закрыл эти три пропуска через ограниченный single-base lookup и отдельный super: **27/27 eligible targets, 0 unsafe guesses, 16/16 корректных UNKNOWN, 25/25 temporal checks** на том же spent corpus. Неоднозначное/неподдерживаемое наследование остаётся UNKNOWN. Дальше — новый unseen corpus с review; fallback отложен, нового релиза и общего quality claim нет.

[Новый adversarial audit v3](docs/graph-unseen-v3-validation.md): **quality FAIL**, 7 unsafe guesses и 3 eligible misses на 44 cases. В novel subset precision 30% / recall 50%; controls и temporal compositions прошли, freshness 33/33. Нужны дополнительные binding/receiver/type-only facts; runtime и старые результаты сохранены. Автор знает реализацию, gold проверен отдельным blind агентом; это не случайная выборка и не coding benchmark.

[Binding safety v4](docs/scoped-binding-v4-validation.md): повтор использованного корпуса устранил все 7 unsafe guesses, сохранив 20/23 eligible targets и 33/33 temporal checks. Первый spent corpus сохранил 27/27 targets и 0 unsafe. Общий quality gate сложного корпуса остаётся **FAIL**: TS recall 9/12; modifiers и overload extraction ещё открыты. Инвалидация старых AST/derived caches проверена. Только experimental branch, без релиза и новой unseen validation.

[Scoped Semantic Facts v1, Gate B](docs/scoped-semantic-facts-validation.md): явные callable/member facts восстановили оставшиеся modifier targets и overload declarations. На сложном spent corpus теперь **23/23 targets, 108/108 entities, 0 unsafe, 33/33 temporal checks**; quality gate проходит. Первый spent corpus сохранил 27/27 targets. Это regression, не новое unseen подтверждение; [Gate C и полный Binding Model](docs/scoped-semantic-facts.md) остаются отдельными этапами. Релиз и lifecycle не менялись.

## Короткая демонстрация

1. **Задача:** добавить архивирование контактов CRM, сохранив tenant isolation, исходные записи и правила активного списка.
2. **Compaction:** CCE сохраняет четыре исходных требования и Task State; прежний PASS помечается STALE после изменения кода.
3. **Продолжение:** без повторного ввода контракта скрипт применяет завершённую реализацию; отдельный публичный тест проходит **6/6**.

```sh
npm ci --ignore-scripts --no-audit --no-fund
npm run demo:continuity
```

[Воспроизводимый короткий пример](examples/continuity/README.md): настоящие ручная compaction Pi SDK и production CCE-hook, без модели и GPU. Реплики и правки заданы скриптом: проверяются механизм восстановления и отдельные тесты миниатюры, **а не самостоятельное написание кода LLM**. Исходная история сохраняется; до/после можно посмотреть в созданных артефактах.

Ядро написано на TypeScript и не зависит от Pi, Codex или сервера модели. Pi — первый адаптер lifecycle; coding-агенты могут меняться. MCP предоставляет retrieval и журнал вызовов, но сам по себе не реализует перенос lifecycle между агентами.

**Экспериментальная alpha.** Общее преимущество в разработке, экономия токенов и автоматическое предотвращение циклов модели не доказаны. SHA подтверждает тождество содержимого, но не правильность кода. Слова модели не заменяют независимые тесты.

## Что нового в alpha.4

Evidence Graph, Scoped Resolver v5 и Semantic Provider API v0 включены в экспериментальную alpha. Наблюдения выключены по умолчанию и не меняют граф или recovery. [Описание выпуска](docs/alpha4-release.md), [включение и свой коннектор](docs/semantic-providers.ru.md), [публичные проверки графа и ограничения](docs/graph-public-reproduction.md).

## Ранее в alpha.3

Независимые режимы рекомендаций CWS `off / observe / assist`; состояние задачи сохраняется при `off`. Адаптивный recovery сначала размещает обязательные требования и Task State. [Настройка](docs/cws-policy.md), [изменения](CHANGELOG.md), [две реальные пары AB/BA](evaluation/reports/cws-recommendation-execution.md): по 1/2 полного acceptance в обеих группах, меньшие наблюдаемые расходы без текущей рекомендации. Это диагностика на одной модели, не доказательство общей экономии или предотвращения циклов.

## Установка и запуск

Нужны Node.js **>=22.19.0**, npm, Git и ripgrep. Pi adapter проверен с **Pi 1.5.0**. Python 3 нужен для некоторых development tests и опциональной проверки схем. Для установки, индексации и smoke не нужны LM Studio или загруженная модель.

```sh
npm ci --ignore-scripts --no-audit --no-fund
npm run typecheck
npm run test:public
npm run build
npm run smoke:pi
node dist/packages/core/src/cli.js status .
pi -e ./packages/pi-extension
```

В PowerShell используйте `npm.cmd` и `pi.cmd`, если execution policy блокирует `.ps1` shims. Инструкция установки архивов и настройки: [QUICKSTART](QUICKSTART.md).

По умолчанию включён **observe-only**, lifecycle выключен. Для assist/recovery нужно явно выбрать доверенный `CCE_CONFIG`. [Пошаговый гайд по включению lifecycle](docs/lifecycle-setup.ru.md): готовый конфиг, запуск на Windows/Linux, проверка подключения, compaction и отключение. История и пары tool-call/tool-result сохраняются. CWS включён внутри включённого lifecycle; `lifecycle.currentWorkPolicy.actionRecommendation: "off"` убирает только текущий `next_action`, сохраняя CWS. `observe` вычисляет предложение только для диагностического callback; `assist` остаётся default рекомендаций. `currentWorkEnabled: false` отключает весь CWS. Подробнее: [режимы CWS](docs/cws-policy.md).

| Модуль | Назначение и границы |
|---|---|
| Project Memory / AST / FTS / graph | Поиск актуальных сущностей и статических связей; hybrid backend включается явно |
| Task Contract / Ledger / Task State | Версионированные требования, события, происхождение и свежесть подтверждений |
| Pi compaction / recovery | Автоматическая доставка обязательного состояния при явно включённом lifecycle; native fallback учитывается отдельно |
| Durable continuation | Явный checkpoint/handle, проверка workspace и возможностей адаптера; ограничения документированы |
| CWS / Action Continuity | Детерминированная рекомендация следующего действия; не даёт разрешения на исполнение и не гарантирует отсутствие цикла |
| Vector retrieval | Experimental, выключен по умолчанию; нужен явно настроенный локальный endpoint/model, улучшение русского поиска не заявлено |

В alpha.2 разделены [наблюдения процесса/вывода и trusted verification](docs/shell-evidence-validation.md), добавлен аудит каждого наблюдаемого recovery packet и сохранены UNKNOWN/STALE. [Диагностика A→B на Pi 1.5](docs/pi15-candidate-smoke-results.md) дала независимо принятый код, но завершилась по watchdog. [Compaction и завершение работы агентом](docs/pi15-resume-smokes-results.md) проверяются отдельно; этот результат не означает полного workflow PASS или доказанной экономии токенов.

## Семантические провайдеры — экспериментальный opt-in

В этой ветке реализован **Semantic Provider API v0**: типизированный контракт, registry с явной регистрацией доверенного кода и Native observer над Tree-sitter/scoped resolver v5. **Доступно в alpha.4; по умолчанию выключено.** Наблюдения внешних анализаторов возвращаются отдельно и не меняют Native/Evidence Graph, Task State или recovery.

По умолчанию выключено. Готовый SDK host явно индексирует проект, затем выполняет наблюдение:

```sh
node --experimental-strip-types examples/semantic/observe.ts "/path/to/project" examples/semantic/native-observe.json
```

[Как включить и написать свой коннектор](docs/semantic-providers.ru.md) · [English guide](docs/semantic-providers.md) · [Готовый конфиг](examples/semantic/native-observe.json) · [Проверенный пример нормализатора](examples/semantic/definition-connector.ts).

Доверенные реализации передаются через `semanticProviders` в ContextEngine.open, вызываемые ID выбираются в `semantic.providers`. Незарегистрированный ID даёт UNAVAILABLE; JSON не загружает модули и не запускает команды. Автоматических Pi/MCP tools/hooks нет. SCIP/LSP/Compiler API/Pyright/Go/Rust пока запланированы; первый внешний этап — read-only importer готового SCIP-файла. Совпадение провайдеров и source SHA не доказывают runtime correctness.

## Эксперименты и результаты

[Публичный набор исследований](evaluation/README.md) включает методологию, успешные и неудачные результаты, машинные сводки, 64 извлечённых usage receipts и evidence 12 MCP trials на авторской синтетической fixture. Исходные оценки не пересмотрены; post-hoc повторы отделены от primary schedule.

```sh
npm run test:evaluation
```

Эта команда **не обращается к модели**: перепроверяет опубликованные hashes, арифметику, исходный MCP scoring и доставленные source ranges. Она не воспроизводит независимое CRM grading: hidden acceptance tests, сырые prompts/reasoning/SSE и приватные архивы не публикуются. Unit/integration tests CCE доступны через `npm run test:public`. Границы воспроизводимости указаны в каждом отчёте.

Рабочие workspace-пакеты private. `npm run release:pack` создаёт три npm-архива с compiled ESM, типами, exports и лицензиями; `npm run release:clean-install` проверяет их вне checkout. Владелец подтвердил npm scope `@sanmen87`: пакеты называются `@sanmen87/core`, `@sanmen87/pi-extension`, `@sanmen87/mcp`. Версия alpha — `0.1.0-alpha.4`, npm-тег распространения — `latest` (это по-прежнему экспериментальная alpha). [Установка из npm](QUICKSTART.md#install-the-alpha-from-npm); также доступен публичный [GitHub repository](https://github.com/Sanmen87/cce-verified-continuity), исходники и собранные архивы.

[Архитектура](release/docs/architecture.md) · [Ограничения](release/docs/limitations.md) · [Публикация](release/docs/publishing.md) · [Changelog](CHANGELOG.md) · [Apache-2.0](LICENSE) · [Сторонние лицензии](THIRD_PARTY_NOTICES.md)
