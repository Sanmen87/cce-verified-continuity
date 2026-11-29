# Scoped Resolver v3 — Conservative Inheritance Resolution

28 ноября 2026. **IMPLEMENTED; corrected-on-spent regression PASS.** Три известных inherited/super пропуска закрыты: eligible recall 24/27→27/27, unsafe guesses остались 0. Это результат на прежнем авторском корпусе, **не новый held-out и не quality promotion**. Общий Graph Quality milestone остаётся PARTIAL. Fallback не реализован.

## Реализация и ограничения

Из production files изменён только [scoped-resolver.ts](../packages/core/src/native/scoped-resolver.ts). Внутренняя версия — `scoped-resolver-v3`; существующая Native/Evidence fingerprint plumbing автоматически инвалидирует v2 derived relations и старые projections при неизменных source SHA. Package version и default observe-only не менялись.

Новый lookup поддерживает прямой self.member в обычном Python instance method и this.member в обычном JS/TS/TSX method. Сначала проверяются собственные члены класса; собственное неподдерживаемое/non-callable свойство блокирует fallback к одноимённому base method. Если своего члена нет, проверяется вся цепочка source classes с одной однозначной статически разрешённой базой на каждом шаге. Base expression разрешается в scope, окружающем объявление класса, через существующий lexical/import/export lookup. То же правило применяется к INHERITS, чтобы nested class-body declaration не подменяла базу.

Для новых inherited targets требуется реальный method body по AST bounds. Interface/type/stub declarations не считаются конкретной реализацией. Source-level выбор declaration не является проверкой runtime dispatch, выполнения или правильности программы. Native edges остаются inferred; Evidence сохраняет STATIC_INFERENCE/INFERRED и UNVERIFIED, без нового approved receipt.

JS/TS/TSX `super.member()` — отдельное правило: поиск начинается с базы и не выбирает override дочернего класса. Поддержаны explicit member calls из поддерживаемого method body; `super()` constructors и nested-function lexical super в этот срез не входят. Python `super().member()` не добавлялся.

Ограничения намеренные:

- Максимум **8 base edges** (owner + не более восьми ancestors), с Set cycle detection и кешем цепочки внутри одного graph build. Вся требуемая цепочка валидируется до выдачи ближайшего совпадения; метод в первом base не скрывает дальнейший цикл/неизвестную базу.
- Multiple inheritance/MRO, dynamic/unknown base, interface/type/pyi base, decorated classes и Python keyword/metaclass/default class header forms дают UNKNOWN для нового inherited lookup. Внешний/builtin base без доступной однозначной source declaration также не разрешается.
- Не добавляются новые inherited targets для staticmethod/classmethod, decorated methods, неизвестного receiver, JS `self`, nested functions, нестандартного Python receiver name, computed/accessor/generic/modifier-rich TS method headers. Требуются обычный Python self первым параметром либо простой AST-backed TS/JS signature; broader support требует явных parser facts и отдельных controls.
- Старые receiver reassignment/parameter shadow guards сохранены. Нет исполнения base expressions, data-flow engine, C3/MRO implementation или нового retrieval API. Прежний direct-member/legacy lookup не объявляется этим этапом полностью проверенным для всех перечисленных форм.

## Regression tests до повторного измерения

[scoped-inheritance.test.ts](../tests/scoped-inheritance.test.ts), включённый в public suite, содержит **13 tests**:

- Python inherited lookup через простую цепочку и приоритет current override.
- TypeScript this.helper / this.execute / super.execute с разными правильными targets и inferred confidence.
- Межфайловый imported base alias и namespace base.
- Missing method, unknown/dynamic base, multiple inheritance, cycles (включая ранний совпавший метод), depth 8/9.
- Own property shadow, abstract/interface declarations, unknown/reassigned receiver и shadowed base parameter.
- Static contexts/JS self, decorated/metaclass class forms и base-name shadowing внутри class body с проверкой INHERITS.
- Restart на persisted v2 UNKNOWN: без source edits старый Evidence становится STALE, Native refresh invalidated=true пересчитывает target, новый rebuild выдаёт CURRENT/UNVERIFIED.

На v2 первые десять tests дали 5 FAIL / 5 PASS, воспроизведя отсутствие inherited targets и version migration. Три дополнительных отрицательных controls выявили unsafe риски промежуточного implementation; исправлены до freeze. Итог — **13/13 PASS**; совместно с прежними scoped/safety tests — **25/25 PASS**. Тесты используют реальные AST/graph/storage, но не исполняют fixture code и не вызывают LLM.

## Замороженный spent replay

Candidate commit: `350ee5f`. [Протокол](../evaluation/graph-inheritance-v3/protocol.md), [машинный результат](../evaluation/graph-inheritance-v3/results.json), [driver и verifier](../scripts/graph-inheritance-v3/run.mjs).

Без изменения source/gold/review/producer/scorer повторены прежние 8 проектов / 14 состояний / 43 cases на свежих процессах/workspaces/indexes. Порядок, настройки, retention и 180-second/project watchdog прежние. В temporal case состояния последовательны; после каждого изменения сохранены query frames до refresh, после rebuild и historical timeline. Gold не передаётся producer worker.

| Метрика, Native и Evidence Graph | v2 safety fix | v3 |
| --- | --- | --- |
| Concrete target precision | 24/24 = 100% | **27/27 = 100%** |
| Eligible-target recall | 24/27 = 88,89% | **27/27 = 100%** |
| False positives / false negatives | 0 / 3 | **0 / 0** |
| Unsafe guesses / expected UNKNOWN | 0/16 | **0/16** |
| Correct UNKNOWN | 16/16 | **16/16** |
| Concrete claim support | 132/132 | **135/135** |
| STATICALLY_REFERENCES/CALLS support | 21/21 | **24/24** |
| Entities / syntax calls | 68/68 / 43/43 | **68/68 / 43/43** |
| Temporal / history missing | 25/25 / 0 | **25/25 / 0** |

Правильно разрешены ровно три прежних пропуска:

| Язык | Caller / expression | Source-level target |
| --- | --- | --- |
| Python | Child.run / self.helper | Base.helper |
| TypeScript | Child.run / this.helper | Base.helper |
| TypeScript | Child.run / super.execute | Base.execute |

Новых unsafe guesses, missing UNKNOWN, invalid target refs, authority promotions, parser diagnostics, skipped files и projection incomplete flags нет. Original UNKNOWN-only coalescence scorer не исправлялся; теперь его case не активен, duplicateSemanticClaims=0 и explicit UNKNOWN records/units=16. Это изменение входной выдачи, а не новая точность того диагностического алгоритма. 301 out-of-scope claims не получили новой независимой оценки.

## Provenance и сохранённые результаты

Первый adversarial baseline FAIL и v2 safety regression сохранены без изменения:

- Baseline SHA-256: `cdddef1e7982e29d3954ce89e1092e6f4c6bf2ffdc726a1600f460511516bf02`.
- v2 SHA-256: `ad7d2ba42c75b4325299894bace4204b505c24fad73a6ddf3cba5a10e8b78b73`.
- v3 SHA-256: `726fef374590d14b98a9cc6d8b5531eaad644514b4dd3b77b06d2482e6494c42`.

Wrapper сверяет оба historical result JSON и их input hashes с текущими bytes либо оригинальными Git blobs для явно разрешённых изменений. От v2 отличаются только resolver и public-test manifest. V3 tests/protocol/wrapper/manifest имеют собственные pre-run SHA. Неожиданный drift gold/scorer/protocol прерывает запуск. Raw results локального template scorer сохраняются intermediate; публичный derivative явно содержит `corrected-on-spent-regression`, `newHeldout=false`, `promotion=false` и v2/v3 comparison.

Исторические verifiers сравнивают runtime со своим commit; для исправленного дерева используется `node scripts/graph-inheritance-v3/run.mjs --verify`, который проверяет оба прежних состояния по их provenance. Старая оценка не пересчитывается текущим resolver.

## Проверки и следующий этап

- `npm run typecheck` — PASS.
- Targeted scoped/inheritance/safety tests — **25/25 PASS**.
- `npm run test:public` — **213/213 PASS**; вложенная symlink assertion **NOT RUN: Windows EPERM**.
- Старые dev/adversarial evaluator и temporal controls — **26/26 PASS**.
- `npm run build`, `npm run smoke:pi` (установленный Pi 1.5.0 без LLM), `npm run test:evaluation` — PASS.
- Replay: 8/8 processes, 14/14 states COMPLETED; v3 regression gate и read-only `--verify` — PASS.

Границы вывода: авторский spent corpus; исходный gold имел отдельный blind agent review того же семейства, нового независимого review реализации не было. Linux, runtime dispatch, coding acceptance, LLM/provider requests, fallback ablation и публикация — NOT RUN / NOT IMPLEMENTED. Generalization claim из этих 27/27 не следует.

Следующий milestone — новый unseen corpus с более сложными Python/TS связями, независимым source/gold review и зафиксированными semantic level/matching/thresholds до первого producer output. Расширение parser facts/data-flow/специализированной модели решается по его конкретным ошибкам. Отдельный fallback остаётся отложен; он не заменяет корректность Native resolver.
