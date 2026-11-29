# Evidence Graph v1: offline retrieval/evidence gate

26 ноября 2026. Ветка `feat/evidence-graph-v1`, отдельно от опубликованной alpha.3. Ядро зафиксировано в `eb85e27b6e8e344bf49070dbd2c4061050b65a06`, измеряемый harness — в `56ef0375b8929a8015cdbb402b9854e3b50cc111` до первого held-out запуска. Production-код, ranking и правила retrieval во время оценки не менялись. После неё добавлены анализ, диагностический артефакт и пояснение области integrity-метрики в генераторе отчёта; grades не пересматривались.

**Результат: текущий клиент и combined получили одинаковую правильность; дополнительная проекция увеличила задержку и чтения. Оснований подключать её к автоматическому recovery по этому эксперименту нет.** Это проверка API/evidence на небольшом авторском корпусе, без LLM и coding acceptance.

## Дизайн и воспроизведение

[Протокол](../evaluation/evidence-v1/protocol.md), [корпус и независимые ranges](../evaluation/evidence-v1/corpus.json), [запросы/gold](../evaluation/evidence-v1/queries.json), [машинный результат](../evaluation/evidence-v1/results.json), [команды воспроизведения](../evaluation/evidence-v1/README.md).

Три режима:

- `current`: существующие Native AST/FTS/graph + явные Contract/Ledger/Tracker joins.
- `combined`: тот же клиент плюс Evidence Graph search/expand; одинаковые правила упаковки, native-first deduplication и ограниченные дополнительные lookup по найденным native symbols.
- `projection`: только Evidence Graph, без native text-search fallback; диагностический режим.

У current и combined одинаковый доступ к публичным исходникам, контракту, Ledger и живому Tracker. Это сильный детерминированный API-клиент, а не Pi-only агент и не сравнение самостоятельного выбора инструментов моделью. Adapters получают только kind/text/path, без gold. Исполняется одна настоящая зарегистрированная numeric-only check; её PASS не подтверждает все типы входов или выполнение требования.

Четыре dev-кейса и двенадцать held-out query/state случаев. Каждый режим стартует в свежем процессе и workspace; четыре повтора с заранее заданным порядком, оба направления primary pair первыми по два раза. Внутри запуска одинаковая последовательность: fresh → external edit → restart → source delete → original delete. Projection построена один раз и затем намеренно остаётся cached: это тест её свежести и сочетания с native fallback, не тест автоматического rebuild.

Выполнены **12/12 workers, 144 query operations, 288 packing assessments**. Два бюджета — 4096 и 1536 UTF-8 байт, до пяти целых records — используют одни и те же candidates/latency. Это не provider tokens и не независимые повторные запросы. В каждом режиме 48 assessments на бюджет, но только 12 разных случаев. Нельзя интерпретировать их как 48 независимых задач.

## Правильность

Итоги одинаковы на обоих бюджетах; в каждом из четырёх повторов current/combined — 12/12, projection — 8/12.

| Метрика на одном бюджете | current | combined | projection |
| --- | ---: | ---: | ---: |
| Query/state success | 48/48 | 48/48 | 32/48 |
| Положительные случаи | 44/44 | 44/44 | 28/44 |
| Empty-result control | 4/4 | 4/4 | 4/4 |
| Fresh IR cases | 24/24 | 24/24 | 16/24 |
| Current-source cases | 28/28 | 28/28 | 16/28 |
| Expected-state coverage | 100% | 100% | 63,64% |
| Relevant Recall@5 / MRR | 1 / 1 | 1 / 1 | 0,7273 / 0,7273 |
| Поддержанные выданные records | 56/56 | 56/56 | 32/32 |
| False CURRENT / false VERIFIED / unsupported live PASS | 0 / 0 / 0 | 0 / 0 / 0 | 0 / 0 / 0 |

Support precision проверяет допустимость выданного evidence; это не relevance precision. У пустого ответа precision — null. STALE reference может быть поддержанным историческим наблюдением и релевантным результатом, но не покрывает запрос актуального source body. Поэтому у projection Recall выше expected-state coverage. Empty control сохраняет `absence: NOT_PROVEN`, не доказывает отсутствие сущности.

Клиенты явно конструируют `verification: UNVERIFIED` и `satisfaction: UNKNOWN`. Нулевой false VERIFIED в этой серии относится **к нормализованному доставленному ответу**; он не является отдельным end-to-end тестом сохранения каждого raw authority-поля API. Raw schema/authority, tampering и receipt scoping проверяются существующими core regression tests. Live PASS, SHA/ranges, freshness и соответствие receipts проверяются grader и в этом benchmark.

Оба бюджета оказались **не связывающими**: omitted records — 0, сумма packed bytes совпала между бюджетами. Следовательно, адаптивная mandatory-упаковка и поведение при реальном дефиците capacity здесь **NOT EXERCISED**. Меньший payload projection вызван недоставленным evidence и не считается экономией.

## Повторяемые пропуски projection-only

| Case | Наблюдение | Что ограничено |
| --- | --- | --- |
| H02, H03 | Пусто при описании поведения без имени функции | Текущий projection search ищет substring в labels/literal/predicate, а не source body или семантическое поведение; native FTS находит нужные определения |
| H08 | STALE reference вместо актуального исходника после правки | Cached projection корректно отказывается считать старый SHA текущим; самостоятельного refresh/fallback в этом режиме нет |
| H11 | Пусто вместо явного MISSING | Benchmark client требует живой native chunk для нормализации имени и отбрасывает cached claim после удаления chunk |

[Read-only post-run audit H11](../evaluation/evidence-v1/diagnostic-missing-source.json) подтвердил наличие исходного claim и SOURCE_SPAN в projection snapshot при отсутствии файла и native chunk. Причина клиентского пропуска следует из условия фильтрации в `scripts/evidence-benchmark/adapters.ts`; это не доказательство, что core утратил claim. Raw search claims отдельно не архивировались, поэтому вывод об этой части пути опирается на snapshot, конечный результат и код. Сама рабочая БД при аудите открывалась read-only.

H09/H10/H12 проверили различие stale receipt, исторической записи после restart и недоступного original. Исторический PASS не восстановил живой PASS. H06 не получил PASS от проверки другого требования. Во всех режимах нормализованный результат остался UNVERIFIED/UNKNOWN по полномочиям.

## Стоимость этого клиента

Query latency включает получение и нормализацию candidates, но исключает отдельный grader. Native setup/approved check и initial projection build измерялись отдельно. Перцентили — nearest-rank по 48 операциям каждого режима, без удвоения за второй бюджет.

| Метрика | current | combined | projection |
| --- | ---: | ---: | ---: |
| Query p50, мс | 316,7 | 2281,3 | 1354,0 |
| Query p95, мс | 1094,5 | 7247,3 | 2261,9 |
| Workspace.read, всего | 804 | 5912 | 2900 |
| Среднее Workspace.read на query | 16,75 | 123,17 | 60,42 |
| Среднее native/check setup, с | 1,309 | 1,291 | 1,255 |
| Среднее initial projection build, с | — | 2,103 | 2,101 |
| Среднее время worker, с | 11,412 | 45,830 | 27,134 |
| Логический projection payload, байт | 0 | 103577 | 103577 |
| Среднее DB + WAL + SHM перед close, байт | 455840 | 582816 | 582816 |
| Максимум из RSS samples, байт | 93007872 | 118108160 | 112173056 |

Combined p50 примерно **7,20×**, число чтений **7,35×**, время полного worker **4,02×** относительно current. Это результат текущего клиента на маленьком Windows-корпусе, не универсальная оценка движка. Filesystem cache не контролировался; RSS — samples после запросов, не истинный peak; размеры DB/WAL зависят от момента измерения и не являются disk quota.

Клиент экспортирует полный snapshot при каждом projection lookup, чтобы разрешить evidence metadata. Search/expand выполняют повторные capture и freshness checks; `capture → sourceFiles → Native files` также обновляет индекс. Combined дополнительно выполняет lookup по native seeds. Эти пути объясняют дополнительную работу по коду; относительный вклад каждого без отдельной абляции не установлен.

`rawBytes` — частично инструментированные serialized API bytes: 74138 / 8097205 / 5069444 соответственно. Они включают full snapshot export, но исключают internal reads и expansion bodies. **Их нельзя трактовать как total I/O, provider input или сравнение стоимости токенов.** Полные normalized packed bytes составили 28492 / 28492 / 16308 на бюджет. Provider tokens: **NOT MEASURED**, запросов к модели — **0**.

## Проверки и артефакты

- `npm run typecheck`: PASS.
- `npm test`: **189/189 PASS**; внутренняя symlink assertion **NOT RUN: Windows EPERM**, несмотря на завершившийся test case.
- `node --experimental-strip-types --test scripts/evidence-benchmark/scoring.test.ts`: **4/4 PASS**. Покрыты forged SHA/current/PASS, отсутствие precision у пустого ответа, stale relevance без current coverage и receipt scope/live authority.
- `npm run build`: PASS.
- `npm run smoke:pi`: PASS, реальный pinned Pi 1.5.0 loader, без LLM.
- Все workers завершились в пределах 180 секунд; infrastructure errors — **0**. Report повторно проверил SHA сохранённых truth bodies, все 288 grades, query order/denominators и byte/item limits.

Первый calibration attempt сохранился отдельно: первоначально исправлены два TypeScript-дефекта harness; после завершившегося dev grader/metadata уточнены до held-out. Вторая fresh dev-серия дала 4/4 во всех режимах на обоих бюджетах. Calibration не включён в итоговые метрики. Исторические бенчмарки не изменялись.

Run ID: `2026-11-25T21-34-21-766Z` (UTC timestamp; пользовательская дата — 26 ноября). Raw архив: `.bench/evidence-offline/<run>/` внутри отдельного feature checkout. Среда: Windows x64 `10.0.26300`, Node `26.13.0`, Git `2.56.0.windows.2`, npm `11.20.0`, pinned Pi `1.5.0`; Git/npm versions отдельно прочитаны после завершения серии. Машинный aggregate содержит SHA-256 preregistration/freeze/queue и всех двенадцати result/execution файлов, frozen inputs и сведения о Windows/Node/dependencies. Абсолютные локальные пути и runtime logs в публикуемые результаты не скопированы.

## Решение о следующем шаге

На этом наборе **добавочная retrieval-полезность не установлена**: current уже имеет ceiling 12/12, combined не добавил правильных ответов и стал дороже. Четыре повторения показывают воспроизводимость этих случаев, а не статистическое преимущество на проектах. Это не тест автоматического recovery, compaction, самостоятельного coding, предотвращения циклов или смены агента.

Сначала стоит ограниченным изменением устранить зависимость evidence metadata от полного snapshot/live native chunk: сохранить MISSING diagnostics, дать bounded metadata resolution и проверить уменьшение повторной работы без ослабления freshness/race guards. Затем — новый зафиксированный набор с более крупными файлами и реальным давлением бюджета. Использованный held-out становится regression-набором; настройку на нём нельзя выдавать за новое held-out подтверждение. Подключение Evidence Graph к lifecycle и живой coding gate остаются отдельным последующим решением. Версия npm/default observe-only/adapter tools в этой работе не менялись; публикация **NOT RUN**.
