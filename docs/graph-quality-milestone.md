# CCE Graph Quality & Semantic Coverage

Обновлено 29 ноября 2026. Принятое направление следующего исследовательского milestone в ветке `feat/evidence-graph-v1`. Общий статус: **PARTIAL**; dev/adversarial baseline, safety guards, inherited/super v3, новая first-observation серия, binding safety v4 и Scoped Semantic Facts v1 Gate B завершены. Исходные FAIL сохранены; текущий spent regression даёт 23/23 targets, 108/108 entities, 0 unsafe и 33/33 temporal. Gate C — новый unseen — ещё не подготовлен. Fallback не реализован. Исходный план и последующие обновления разделены ниже.

Основания: [rank regression завершена](evidence-rank-validation.md); Native и source-aware сравнялись на использованных случаях. Integrity, свежесть и доставка не устанавливают entity/relation recall или правильность разрешения целей. Глобальная цель CCE остаётся проверяемой непрерывностью работы локальных LLM через сменяемые агенты; порядок ниже относится к исследованию графа.

Обновление 28 ноября: [первый dev-аудит](graph-quality-dev-validation.md) завершён, corpus/schema/evaluator и 4 авторских проекта зафиксированы. Это частичное выполнение этапа 1: 26/26 entities, 5/5 known targets, 4/4 UNKNOWN; ошибка первого scoring сохранена отдельно. Full milestone остаётся PARTIAL, held-out NOT PREPARED/NOT RUN, resolver NOT IMPLEMENTED. Исходный план и его NOT RUN ниже описывают состояние до этого dev-аудита.

Следующий согласованный этап — [Graph Quality — Adversarial Held-out](graph-quality-adversarial-heldout.md): shadowing, imports/exports, methods, dynamic calls, identity, dependency freshness и coherent evidence errors. Сначала новый freeze с отдельной проверкой gold и заранее заданными критериями, затем audit неизменённых Native/Graph. **Реализация fallback отложена до этого audit и разбора реальных классов отказов.** Resolved-target precision, eligible-target recall, unsafe guess rate и claim support precision — основные метрики; safety gate требует нулевых unsafe guesses и authority/scope нарушений на проверенном корпусе.

Последующее обновление 28 ноября: [adversarial baseline завершён](graph-quality-adversarial-validation.md), **quality FAIL**: 3 shared Native/Graph unsafe guesses, 3 eligible misses, temporal 25/25 PASS. Корпус прошёл отдельный blind agent review, после первой выдачи стал spent. Следующий этап — regression tests и точечные resolver fixes; исходный baseline/gold/scorer сохранены. Реализация fallback по-прежнему отложена. Ниже сохранена последовательность первоначального плана; старые NOT PREPARED/NOT RUN относятся к прежнему состоянию этапов.

Safety follow-up: [исправлены shadowed recursion/reassigned receiver и cache identity](graph-resolver-safety-fix.md). На прежнем корпусе unsafe guesses 3→0, precision 24/27→24/24, eligible recall 24/27 и temporal 25/25 сохранены. Это corrected-on-spent regression, не новый held-out; baseline не заменён. Дальнейший bounded inherited/super lookup — отдельная работа до fallback.

V3 follow-up: [bounded conservative inherited/super resolution реализован](scoped-resolver-v3-validation.md). На неизменённом spent corpus eligible recall 27/27, precision 27/27, unsafe 0, expected UNKNOWN 16/16 и temporal 25/25. Versioned invalidation пересчитывает v2 cached UNKNOWN; interface/dynamic/multiple/cyclic/unsupported forms не получают новых concrete targets. Следующий этап — новый independently reviewed unseen corpus; fallback остаётся отложен.

Новая [v3 first-observation серия](graph-unseen-v3-validation.md) выполнена после отдельного gold review и freeze: 12 проектов / 17 состояний / 44 cases, **quality FAIL**. Найдены 7 shared Native/Graph unsafe guesses, 3 modifier-related eligible misses и 2 overload entity FN; temporal 33/33. Novel/control/temporal группы выделены до outputs; новые cases существенно хуже controls. Runtime оставлен неизменным, baseline сохранён, корпус теперь spent. Следующий шаг — regression/fixes binding facts и receiver/type-only semantics до fallback.

## Порядок работ

1. **Graph Quality Audit v1:** независимая от Native extractor разметка entities, relations и predicate support для Python/TypeScript. Первые измерения — без изменения parser/resolver.
   Dev и первый Adversarial Held-out с отдельным review завершены; исходные результаты сохранены, оба корпуса теперь spent. Последний quality FAIL требует этапа 2 до fallback.
2. **Graph Quality Improvements:** небольшие исправления конкретных воспроизведённых дефектов, с regression tests и отдельными последующими результатами.
3. **Evidence Resolution & Native Fallback:** детерминированный resolver на границе retrieval, [контракт и тестовая матрица](evidence-resolution-native-fallback.md). Сначала faults/семантика результата, затем model-free абляция.
4. **Upstream Candidate Recall & Bounded Retrieval:** новый корпус и измерение потерь до client packing. Seed-aware изменение Core допустимо после подтверждённого upstream-loss и проверки графа.

Upstream-направление из предыдущего предложения сохраняется, но перестаёт быть ближайшим gate. Graph Quality Audit предшествует очередному расширению retrieval API. Векторы, entity linker, mini-LLM, Joern/Graphiti и новый Policy Engine не входят в этот milestone. Default observe-only, lifecycle/CWS, Task Contract, Ledger и verifier capabilities не меняются.

## Что есть в коде сейчас

| Слой | Текущая форма | Что нужно оценить |
| --- | --- | --- |
| Native entities | `CodeChunk`, language/qualifiedName/ranges/parent | Точность и полнота определений и идентичности |
| Native relations | `CALLS`, `IMPORTS`, `INHERITS`, `REFERENCES` и framework relations | Синтаксическое основание, корректность target, неизвестные/внешние targets |
| Native calls | callee expression/arguments в syntax facts; `CALLS` edges inferred | Различие наличия вызова и правильности callee resolution |
| Evidence predicates | `DECLARES_FUNCTION`, `DECLARES_TYPE`, `CONTAINS_CALL`, `STATICALLY_REFERENCES`, `REQUIREMENT_TARGETS`, `CHECK_EXECUTION_RECORDED` | Поддержка каждого реально существующего predicate |
| Static projection | `STATIC_INFERENCE` / `INFERRED`, source snapshot и source span | Сохранение исходного уровня предположения и lineage |

Источники: [Native graph](../packages/core/src/native/graph.ts), [relations](../packages/core/src/native/graph-contracts.ts), [claim builder](../packages/core/src/evidence/builder.ts), [claim contracts](../packages/core/src/evidence/contracts.ts). В Native graph `invocationConfirmed` у CALLS нельзя интерпретировать как подтверждение runtime target: audit должен проверить смысл этой metadata вместе с callee expression/resolution/confidence. Поле не переименовывается этим документом.

`IMPORTS` сейчас является Native relation; отдельный Evidence predicate `IMPORTS` не добавлен. Ни `VALIDATES_INPUT`, ни `SATISFIES_REQUIREMENT`, ни `CODE_IS_CORRECT` не являются разрешёнными predicates. Их schema rejection оценивается отдельно от семантических ошибок допустимых claims.

## Corpus и независимость gold

Первый корпус: несколько небольших Python/TypeScript проектов, с dev и новым held-out split. В coverage matrix включить nested functions, методы/одноимённые методы, decorators, aliases, imports/re-exports, наследование, lexical shadowing, overloads и dynamic dispatch. Смешивать синтаксическое наличие вызова и runtime target в одну метрику запрещено.

До оценки зафиксировать corpus manifest: происхождение, лицензия, upstream commit при наличии, SHA каждого файла, применимость языка/framework и причины исключений. Начать можно с авторских fixtures, но тогда результат относится именно к ним. Для внешних проектов выбрать совместимые лицензии и immutable commits до копирования/индексирования; этот план не устанавливает сторонние компоненты.

Gold строится из источника/семантики языка, **не из Native chunks/edges или Evidence snapshot**. Для каждой метки сохранить происхождение, основание и сведения о review. Один автор кода/меток/оценки не объявляется независимым слепым рецензентом. Отдельный analyzer может быть cross-check, но совпадение его результата с Native не становится автоматическим ground truth.

Gold entities идентифицируются через path/qualifiedName/kind и обоснованные definition ranges, не через scope-dependent opaque IDs. Relations включают caller, callee expression, ожидаемый semantic level, target или допустимый набор targets/UNKNOWN и исходное основание. Динамически неразрешимый target размечается как UNKNOWN/ambiguous, а не как произвольно выбранная функция с подходящим именем.

До freeze определить единицу подсчёта. Текущий `CONTAINS_CALL` агрегирует уникальные callee expressions внутри chunk, а syntax facts не гарантируют callsite ranges. Поэтому unique caller→callee и occurrence/callsite metrics не подменяют друг друга. Неподдерживаемый callsite уровень отдельно отмечается UNSUPPORTED; нельзя заявлять его recall по агрегированным edges. Политика aliases/overloads/dedup и eligible denominators фиксируется заранее.

## Метрики

| Измерение | Обязательный отчёт |
| --- | --- |
| Entities | TP/FP/FN, precision/recall отдельно по language/kind; source/range mismatches |
| Syntax relations | Precision/recall на объявленной гранулярности, без заявлений о runtime |
| Target resolution | Accuracy среди attempted resolutions **и** coverage/recall по eligible targets; ambiguous/external/UNKNOWN отдельно |
| Inferred edges | Correct/incorrect/undecidable на заданном semantic level; inferred не получает статус observed |
| Claim support | По predicate: подтверждённая derivation/синтаксическое основание, unsupported/coherent-wrong/unknown; ошибочное повышение уровня утверждения |
| Temporal | Изменение/rename/delete/import-target change, свежесть, история и недоступные originals |
| Delivery | Candidate recall и packed evidence recall отдельно от graph correctness |

Пустая выборка/abstention даёт N/A precision, не 100%. Постоянный UNKNOWN не должен выигрывать за счёт нулевых ошибок: рядом обязательно публикуется полезное покрытие. Совпадение имени не засчитывается как правильный target. Сохранённый SHA устанавливает привязку к содержимому, а не истинность семантического вывода.

Структурная поддержка существующим Native edge и независимая истинность этого edge — разные поля оценки. Неверный runtime target может иметь корректную shared derivation и source SHA; это не разрешает выдать его как подтверждённый runtime факт. Generic approved PASS относится только к своей проверке/версии, не ко всем relations проекта.

## Заморозка и этапы

До первого held-out запуска записать manifest/gold/protocol/evaluator hashes, commit, parser/resolver versions, semantic levels, бюджет и политику matching. Проверить schema/gold consistency до запуска; корпус не подгоняется под outputs Native. Сначала dev и evaluator regression, затем freeze и audit неизменённого baseline. Все invalid attempts и quality FAIL сохраняются.

После просмотра held-out он становится spent regression. Исправления parser/resolver оцениваются отдельно; новое held-out подтверждение требует нового набора. Прежние 12/8 cases и 48/48 либо 28/32 не выдаются за Graph Quality validation.

Сначала измерить Native entities/relations и их проекцию **без fallback**, чтобы fallback не скрыл дефект extraction. Затем фиксировать найденные ошибки и добавлять resolver по отдельному контракту. Его абляция: Native-only / Evidence-only / Evidence+fallback, с одинаковыми разрешёнными источниками, query needs и итоговым context budget. Дополнительная работа fallback входит в latency/reads/attempts/bytes.

## Критерии gate

- Отчёт содержит все eligible случаи, неопределённости, ограничения, независимость gold и denominators; summary не смешивает syntax, inference и runtime truth.
- Нет повышения inferred/UNVERIFIED до observed/verified только из-за проекции, повторного backend или совпадения SHA.
- Исторические claims не стираются и не становятся FALSE после отказа в текущем ответе. Scope/path/secret/receipt ограничения сохраняются.
- Качественные пороги precision/recall устанавливаются до held-out по объявленным классам. Они не выдумываются после получения результатов; до подготовки corpus numeric thresholds — NOT SET.
- Fallback не продвигается при ложной поддержке claims или нарушении изоляции; UNKNOWN/ошибки/неполнота видимы. Все расходы учитываются при сопоставимом полном успехе.

Corpus/schema/dev, adversarial first-observation серии, safety/inherited fixes и [Scoped Semantic Facts Gate B](scoped-semantic-facts-validation.md) выполнены. Известные 7 unsafe, 3 modifier misses и 2 overload declaration misses исправлены; оба spent replay и cache migration проходят. Следующий артефакт — Gate C, новый independently reviewed/frozen unseen на текущем producer. Полный point-aware [Binding Model v2](scoped-semantic-facts.md) остаётся отдельной незавершённой работой. Исходные baseline/gold/scorer не переписываются. Fallback implementation/ablation, LLM/provider tokens и coding acceptance: **NOT RUN / NOT IMPLEMENTED**. Новые package versions и публикация не выполняются этим решением.
