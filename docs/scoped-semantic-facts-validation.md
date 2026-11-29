# Scoped Semantic Facts v1 — Gate B validation

29 ноября 2026. Ветка `feat/evidence-graph-v1`, implementation/freeze commit `08c70fe`. **Gate B regression PASS на обоих spent corpus.** Общий Graph Quality milestone остаётся **PARTIAL** до нового unseen audit.

[Направление и границы](scoped-semantic-facts.md), [предварительный протокол](../evaluation/graph-semantic-facts/protocol.md). Gate A ранее устранил 7 unsafe guesses; Gate B добавляет явные callable facts и исправляет оставшиеся modifier/overload gaps без переписывания графа.

## Результаты

Native и Evidence Graph дали одинаковые target predictions:

| Метрика, 44 cases / 17 states | Safety v4 | Semantic facts v1 / resolver v5 |
| --- | --- | --- |
| Concrete target precision | 20/20 | **23/23** |
| Eligible-target recall | 20/23 | **23/23** |
| Unsafe guesses | 0/21 | **0/21** |
| Корректный UNKNOWN | 21/21 | **21/21** |
| Entities | 106/108 | **108/108** |
| Concrete claim support | 170/170 | **175/175** |
| Temporal/freshness checks | 33/33 | **33/33** |
| Исходный quality gate | FAIL | **PASS** |

Ровно три target predictions изменились с UNKNOWN на правильный concrete target:

- `Child.run → this.baseOnly` → `Channel.baseOnly` (protected).
- `Child.run → super.known` → `Channel.known` (public).
- `Child.relay → this.baseOnly` → `Channel.baseOnly` (public caller).

Прочие predictions сохранились. Две source entities `adapt@1/adapt@2` теперь присутствуют как declaration-only signatures; вызов `run → adapt` по-прежнему указывает на единственное тело `adapt@3`.

По языкам: Python 11/11 eligible и 13/13 UNKNOWN; TypeScript 12/12 и 8/8. Исходное разбиение сохранено: novel — 6/6 eligible и 8/8 UNKNOWN, controls — 12/12 и 11/11, temporal compositions — 5/5 и 2/2. Авторский adversarial subset мал и коррелирован; эти показатели не являются оценкой частоты ошибок на реальных проектах.

Entities 108/108, syntax calls 44/44; by-predicate concrete support: DECLARES_FUNCTION 73/73, DECLARES_TYPE 35/35, CONTAINS_CALL 44/44, STATICALLY_REFERENCES 23/23. 451 других claims out of scope, их правильность не установлена. Authority violations, invalid/extra/duplicate predictions, duplicate semantic claims и потеря истории — 0. Completeness остаётся UNVERIFIED; inference не получает статус runtime observation.

Первый spent corpus отдельно сохранил **27/27 targets, 16/16 UNKNOWN, 68/68 entities, 135/135 supported claims, 25/25 temporal checks**. Target predictions совпали с сохранённым v4 regression. Gate B и прежний quality gate прошли.

Всего повторно выполнены 20 project processes / 31 states в чистых рабочих папках, последовательно по corpus. Producer/harness errors, таймаутов, parser diagnostics, skipped files и incomplete projection flags нет. Файлы fixtures парсятся, их код не исполняется.

## Изменение

- В [контракт парсера](../packages/core/src/native/contracts.ts) добавлен необязательный `CodeChunk.callable: CallableDeclarationFact`: kind, implementation/declaration-only, visibility и overload-signature flag. Fact наследует source SHA/parent/bounds/parserVersion от chunk.
- [TypeScript adapter](../packages/core/src/native/languages/typescript.ts) извлекает facts из AST node kinds, modifiers и body field. Поддерживает function signatures и abstract method declarations в scoped extraction. Public/protected больше не блокируются regex заголовка; static/accessor/computed/generator/constructor формы не становятся обычными instance methods.
- [Python adapter](../packages/core/src/native/languages/python.ts) явно классифицирует instance/static/class/getter/setter/unknown. Arbitrary decorators не анализируются как исполняемый код. Метод с произвольным self в static context не получает instance identity.
- [Scoped resolver](../packages/core/src/native/scoped-resolver.ts) использует facts, выбирает единственное тело совместимой overload-группы и отвергает declaration-only target при CALLS. Несколько тел или несовместимые kind/visibility/scope остаются UNKNOWN. Private base method не становится inherited target; type-only imports/re-exports сохраняют value guard.
- Компонент `callable-facts-v1` меняет scoped parser fingerprint; resolver identity — `scoped-resolver-v5`. Binding component v2 сохраняется: его правила в этом slice не заменены новым Binding Model.

Legacy extraction/parser identity не изменились; новые facts и signatures появляются только при scoped extraction. Package version остаётся alpha.3. Pi lifecycle, observe-only, CWS, Task Contract, Ledger, receipts и graph storage schema не менялись.

## Проверки

[13 новых тестов](../tests/scoped-semantic-facts.test.ts), до fix: **9 RED / 4 PASS** на v4. После fix:

- Targeted semantic/binding/inheritance/safety suite — **50/50 PASS**.
- `npm run test:public` — **244/244 PASS**; symlink assertion **NOT RUN: Windows EPERM**.
- `npm run typecheck`, `npm run build` — PASS.
- Frozen evaluator/temporal controls — **26/26 PASS**; diagnostic-v2 pure controls — **3/3 PASS**.
- `npm run test:evaluation` — PASS; прежний public inventory 33 файлов сохранён.
- `npm run smoke:pi` — PASS, установленный официальный SDK Pi **1.5.0**, model requests 0.
- Оба `run.ts --verify` — PASS: повторное вычисление из сохранённых observations, freeze hashes и Git input blobs. Это saved-artifact/provenance audit, не новый semantic oracle.

Тест без изменения source SHA: persisted v4 index с UNKNOWN и без callable facts → старая Evidence projection STALE/EXTRACTOR_CHANGED_REVALIDATE → refresh/reparse → public/protected target восстанавливается, новые claims CURRENT и UNVERIFIED. Тест с изменённым header text показывает, что resolver использует parser facts; отсутствие fact приводит к отказу, а не догадке по signature.

Старые pinned preflights требуют именно свой runtime и не запускались на v5; их guards не ослаблялись. Новый wrapper проверяет все **6 исторических JSON** с исходными SHA, immutable corpus/gold/review/scorer и разрешённые runtime differences через Git blobs. Отчёты:

| Новый артефакт | SHA-256 |
| --- | --- |
| [44 cases](../evaluation/graph-semantic-facts/results.json) | `8a735e57ac96b4605301cd616a7c942372ab3f14ec16a28f9791683472906487` |
| [43 cases первого корпуса](../evaluation/graph-semantic-facts/previous-corpus-results.json) | `34245edb8b59aff5fd857a85e0489717d63a6bffdc316637b6640fd2c2ee4e11` |

Исходный v3 FAIL и v4 safety-only result сохранены. Классификация новых результатов — **corrected-on-spent-regression**, не новая held-out validation. Freeze commit/Node/OS/tool versions и input hashes находятся в JSON; raw paths/transcripts не включены.

## Ограничения и следующий шаг

Gate C — **NOT PREPARED / NOT RUN**: нужен новый source/gold corpus и отдельный blind review перед outputs на зафиксированном producer. Полный span/scope/point-aware Binding Model v2 — **NOT IMPLEMENTED**; его требования и риски function/block scope, hoisting/TDZ и reassignment сохранены в [плане](scoped-semantic-facts.md).

Не проверялись Linux execution, runtime dispatch, качество retrieval packing новых signatures, coding acceptance, provider tokens или преимущество CCE над baseline. Fallback/mini-LLM/embeddings/новые языки/recovery integration не добавлялись; модель не вызывалась, публикации не было.
