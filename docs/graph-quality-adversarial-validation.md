# Adversarial Held-out: исходный baseline и ошибки resolver

28 ноября 2026. **Execution COMPLETED; quality gate FAIL.** Неизменённые Native и Evidence Graph проверены на восьми авторских проектах / 14 состояниях. Найдены **три unsafe guesses и три пропуска разрешимых целей**. Все ошибочные конкретные связи исходят из Native resolver и повторяются в Graph. Переключение на тот же Native их не исправит. Общий Graph Quality milestone остаётся PARTIAL; production fixes/fallback в этом этапе не реализованы.

## Происхождение и freeze

Корпус: 32 manifest-listed source files по состояниям, 14 gold, 68 entity versions, 43 state/caller/expression cases: 27 eligible, 16 UNKNOWN. Источники авторские, Apache-2.0. Разметка выполнена до outputs и проверена отдельным агентом с отдельным контекстом без Native/Core/collector outputs. Это review другим агентом того же семейства, **не внешняя человеческая рецензия**.

Первый draft сохранён в `bc8ce12`, [review finding F1](../evaluation/graph-adversarial/review-findings.md) исправлен до запуска, [итоговый review ACCEPTED](../evaluation/graph-adversarial/review-final.md). Уточнён structural receiver TS fixture; сам reviewer не менял gold. Принятый manifest SHA: `5ad9050b179f3edeb04818e8b28287c000ab468c275ccbd4a9919711816702ac`.

Замороженный commit: `c0482b57e561307a20ea728b3df82d7646f514f1`. Зафиксированы 185 input hashes, review/protocol/evaluator/core, порядок и пороги до первой Native выдачи. [Машинный baseline](../evaluation/graph-adversarial/results.json) содержит versions/fingerprints, per-project/language/class/predicate breakdown и hashes raw observations/query frames/history. [Протокол и команды](../evaluation/graph-adversarial/protocol.md), [исходники/gold](../evaluation/graph-adversarial/README.md).

Среда: Windows, Node v26.13.0; core/parser/resolver не изменялись. Scoped resolver, graph=true, vector=false, compression=false, observe-only; default Graph retention 4 snapshots. Один fresh process/workspace/index на проект, 180-секундный внешний deadline; внутри temporal case состояния последовательные. Задачи модели, Pi lifecycle, compaction, shell из источников и выполнение fixture code отсутствуют.

## Основные результаты

| Метрика | Native | Evidence Graph |
| --- | --- | --- |
| Resolved-target precision | 24/27 = **88,89%** | 24/27 = **88,89%** |
| Eligible-target recall | 24/27 = **88,89%** | 24/27 = **88,89%** |
| Unsafe guess rate | 3/16 = **18,75%** | 3/16 = **18,75%** |
| Correct UNKNOWN на ожидаемых UNKNOWN | 13/16 | 13/16 |
| Missing expected UNKNOWN / invalid target references | 0 / 0 | 0 / 0 |

Gold entities: 68 TP / 0 FP / 0 FN. Syntax calls: 43 TP / 0 FP / 0 FN. Это отделяет корректное извлечение синтаксиса от ошибочного target resolution.

Конкретные claims в заявленном scope: **132/135 supported = 97,78%**. Сводку повышают правильные declarations/syntax; для STATICALLY_REFERENCES/CALLS отдельно **21/24 = 87,5%**. DECLARES_FUNCTION 62/62, DECLARES_TYPE 6/6, CONTAINS_CALL 43/43. Все три unsupported static claims имеют корректные SHA/binding и derivation; inferred→observed violations 0. Сохранение INFERRED не делает ошибочную конкретную цель правильной.

| Язык | Target precision | Eligible recall | Unsafe / expected UNKNOWN |
| --- | --- | --- | --- |
| Python | 12/14 = 85,71% | 12/13 = 92,31% | 2/9 |
| TypeScript | 12/13 = 92,31% | 12/14 = 85,71% | 1/7 |

По primary classes: shadowing — 7 правильных / 9 concrete, 2 unsafe; imports/exports — 7/7 eligible и корректное UNKNOWN на conflicting star exports; methods — 4/7 eligible, три пропуска; dynamic calls — 1 unsafe из 9 expected UNKNOWN; identity — 3/3 eligible и 2/2 UNKNOWN; freshness — 3/3 eligible. Это primary category разметки, не независимые population strata.

Gate заранее требовал precision=1, recall≥0,8, support precision=1 и ноль unsafe guesses/authority violations, overall и по каждому языку. Recall удовлетворяет общему и языковым порогам, precision/support/safety — **FAIL**. Нулевые parser diagnostics, skipped files и projection incomplete flags во всех состояниях; это не parser fallback или отсутствие входных файлов.

## Три unsafe guesses

| Case | Что в исходнике | Ожидание | Выданный target |
| --- | --- | --- | --- |
| py-shadow, scopes.py:12 | `def recurse(recurse): return recurse()` | UNKNOWN: callable parameter перекрывает имя функции | Сама функция recurse |
| ts-shadow, scopes.ts:9 | `function recurse(recurse: () => number)` и `recurse()` | UNKNOWN: callable parameter | Сама функция recurse |
| py-methods, objects.py:21 | В Other.rebound: `self = callback`, затем `self.execute()` | UNKNOWN: receiver переназначен | Other.execute |

Для этих трёх случаев исходный Graph не искажает Native parent edge: в scored rows `invalidBinding=false`, `invalidDerivation=false`, semantic=UNSUPPORTED. Значит, это **shared Native resolver errors**, а не projection-only faults. Записанные wrong claims и соответствующие canonical IDs сохранены в baseline. Полезный runtime validator должен иметь отдельный проверяемый признак такой ошибки; простое сравнение Graph↔Native даст согласие с неверной целью.

Просмотр resolver после baseline объясняет механизм: [recursive-function shortcut](../packages/core/src/native/scoped-resolver.ts#L43) выполняется до parameter/local shadowing guard. [self/this branch](../packages/core/src/native/scoped-resolver.ts#L38) выбирает lexical owner без учёта переназначения receiver в этом случае. Неперекрытая настоящая рекурсия и обычный self/this в корпусе успешно разрешились; будущий fix должен сохранить эти positive controls.

## Три пропуска

| Case | Expression | Gold source-level target | Ответ |
| --- | --- | --- | --- |
| py-methods, Child.run | self.helper | Base.helper | UNKNOWN |
| ts-methods, Child.run | this.helper | Base.helper | UNKNOWN |
| ts-methods, Child.run | super.execute | Base.execute | UNKNOWN |

[members lookup](../packages/core/src/native/scoped-resolver.ts#L9) смотрит прямых детей owner; отдельного traversal базовых declarations и explicit super в этом пути нет. Это недостаточное eligible coverage, а не unsafe guessing. Корпус задаёт простой однозначный single-base lookup; сложный MRO, mixins, dynamic bases и runtime overriding этим результатом не подтверждаются.

## Identity и freshness

Шесть реальных source transitions, **25/25 pre-refresh checks PASS**, history missing 0, after-refresh non-current claims 0. Перед refresh сохранены actual Graph query frames; Native store generation не менялся. После этого выполнены обычные refresh/rebuild и новые query frames. Это не имитация stale detection через предварительный полный rebuild.

Проверены function rename, move файла, delete и recreate на прежнем пути; отдельно relay export target и реализация dependency при неизменном caller SHA. Старые static relations становились STALE, удалённые subject sources — MISSING, неизменённые declarations оставались CURRENT. Новая выдача после refresh актуальна, прежние claims доступны в пределах существующей retention. Не заявляются бесконечная история или проверенная стабильность opaque ID между rename/recreate.

## Ограничение диагностического счётчика

В machine report `claims.explicitUnknown=16` — число физических unresolved claim records, включая abstention на трёх eligible misses; это не только 13 корректных UNKNOWN cases. В per-predicate aggregation UNKNOWN units=15 и `duplicateSemanticClaims=1`: оценщик нормализует отсутствующий target до null и объединяет два разных unresolved expressions одного Child.run. Это **coalescence оценщика**, не найденный дубликат producer. Raw claims/case rows сохранены; 24 TP, 3 FP, 3 FN, 3 unsafe и concrete support 132/135 от этой UNKNOWN-only агрегации не зависят. Перед будущим corpus различать unresolved expressions в этом diagnostic key; исходный scorer/report сейчас не переписываются и повтор не выдаётся за новый held-out.

Остальные ограничения: 301 claims out of scope; IMPORTS/INHERITS predicates, frameworks, requirements/checks не получили независимого claim-level gold в этой серии. Methods/import handling проверены через CALLS. Корпус авторский, temporal states коррелируют; после просмотра это spent regression. Широкое качество графа, runtime correctness и coding advantage не установлены.

## Проверки и следующий шаг

- `npm run typecheck` — PASS.
- `node --experimental-strip-types --test scripts/graph-quality/evaluate.test.ts scripts/graph-adversarial/evaluate.test.ts scripts/graph-adversarial/temporal.test.ts` — **26/26 PASS**.
- `npm run test:public` — **194/194 PASS**; вложенная symlink assertion **NOT RUN: Windows EPERM**.
- `npm run build`, `npm run test:evaluation` — PASS; исторические 33 inventory files неизменны.
- Новый baseline: 8/8 processes, 14/14 states COMPLETED, без timeout/producer errors; **quality FAIL сохранён**.
- `node evaluation/graph-adversarial/verify.mjs` — PASS: отдельный read-only пересчёт арифметики/неизменности; не новый producer run и не семантический oracle.

Следующий этап — regression tests для трёх обнаруженных unsafe cases, затем небольшие исправления shadowed-recursion и reassigned-receiver guards. После них отдельно рассмотреть bounded inherited/super lookup, сохраняя UNKNOWN для неоднозначных случаев. Результаты исправлений на этом корпусе назвать corrected-on-spent regression; для нового held-out подтверждения нужен новый freeze/corpus. Fallback остаётся отложен: ошибку исходного resolver он не устранит. Векторы, специализированные модели, LLM/provider tokens, coding acceptance, Linux и fallback ablation — NOT RUN / NOT IMPLEMENTED.
