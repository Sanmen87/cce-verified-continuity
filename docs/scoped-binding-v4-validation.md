# Scoped Resolver v4 — complex binding safety

29 ноября 2026. Experimental branch `feat/evidence-graph-v1`, implementation/freeze commit `f29154d`. **Safety regression PASS; Graph Quality milestone PARTIAL.** Новая версия npm не выпускается.

## Результат

Устранены семь unsafe guesses из [первого наблюдения v3](graph-unseen-v3-validation.md). Повтор на тех же 44 случаях дал одинаковые результаты Native и Evidence Graph:

| Метрика | Исходный v3 | Исправленный v4 |
| --- | --- | --- |
| Concrete target precision | 20/27 = 74,07% | **20/20 = 100%** |
| Eligible-target recall | 20/23 = 86,96% | **20/23 = 86,96%** |
| Unsafe guesses | 7/21 | **0/21** |
| Корректный UNKNOWN | 14/21 | **21/21** |
| Concrete claim support | 170/177 | **170/170** |
| Freshness / history checks | 33/33 | **33/33** |

Per-case comparison: изменились ровно семь ранее неверных конкретных targets — теперь explicit UNKNOWN. Все прочие target predictions совпали; новые правильные связи в этом slice не добавлялись. Исторические claims не переписываются как FALSE.

Исходный quality gate остаётся **FAIL**: TS recall **9/12=75%**, ниже заранее установленного per-language порога 80%. Python — 11/11. Novel subset: precision 3/3, recall **3/6=50%**, correct UNKNOWN 8/8. Controls: 12/12 eligible и 11/11 UNKNOWN; temporal compositions: 5/5 и 2/2. Сводный safety PASS не закрывает потерю полноты.

Entities — 106/108, syntax calls — 44/44. Две overload signatures по-прежнему отсутствуют. 447 других claims out of scope; их семантическая правильность этим отчётом не установлена. Authority violations, invalid/extra/duplicate target predictions — 0; completeness остаётся UNVERIFIED.

Отдельный повтор первого spent корпуса сохранил **27/27 eligible, 16/16 UNKNOWN, 0 unsafe, 135/135 supported claims и 25/25 temporal checks**. Все target predictions совпали с v3 regression. Его прежний quality gate — PASS.

Оба запуска завершены: 12 проектов / 17 состояний и 8 проектов / 14 состояний, без ошибок producer, таймаутов, parser diagnostics, skipped files или incomplete projection flags. Это source-level static audit; исходники fixtures парсятся и индексируются, а их программный код не исполняется.

## Что изменено

- [Tree-sitter traversal](../packages/core/src/native/languages/tree-sitter.ts) читает binding names через языковые AST hooks, без regex по началу параметра. [Python](../packages/core/src/native/languages/python.ts): tuple/list/splat, typed/default parameters, assignment и loop targets. [TypeScript](../packages/core/src/native/languages/typescript.ts): object/array/rest/default patterns, parameter aliases, assignment и for-in/of targets. Keys, значения default и type annotations не становятся bindings. Имена вложенной функции остаются в её scope; неизвестные локальные значения блокируют внешнее имя и recursion shortcut.
- [Scoped resolver](../packages/core/src/native/scoped-resolver.ts) проверяет receiver binding/context перед own-member lookup. Наличие аргумента `self` в staticmethod не доказывает instance receiver. Вызов результата property/getter не превращается в вызов getter implementation. Используются уже извлечённые decorator/header/body facts; полноценного descriptor/data-flow анализа нет.
- Type-only imports и re-exports явно сохраняются как `typeOnly` и не предоставляют runtime value target для CALLS/base lookup. Это консервативное value resolution, не полноценный TypeScript type resolver.
- Алгоритм — `scoped-resolver-v4`; scoped parser suffixes — `scoped-bindings-v2` / `export-bindings-v2`. Поэтому при неизменном source SHA старые binding facts и derived edges пересчитываются, а старая Evidence projection получает `STALE / EXTRACTOR_CHANGED_REVALIDATE`.

Legacy parser identity/import representation и observe-only сохранены. CCE lifecycle, Task Contract, Ledger, receipts и CWS не изменялись. Static inference остаётся INFERRED/UNVERIFIED.

## Проверки и воспроизведение

[18 новых regression tests](../tests/scoped-binding-v4.test.ts): семь исходных случаев, дополнительные pattern/context/type-only controls, обычные вызовы/настоящая рекурсия, legacy representation и persisted-cache migration. Начальная RED-серия на неизменённом v3: 14 regression failures и отдельный выявленный syntax-fallback случай; один positive control проходил. Итоговая public suite — **231/231 PASS**.

`export type *` не поддерживается bundled grammar: отдельный тест требует явную диагностику text fallback и отсутствие AST claims, а не объявляет этот синтаксис поддержанным.

- `npm run typecheck`, `npm run build` — PASS.
- `npm run test:public` — 231/231 PASS; symlink assertion **NOT RUN: Windows EPERM**.
- Frozen evaluator/temporal controls — 26/26 PASS; diagnostic-v2 pure controls — 3/3 PASS.
- `npm run test:evaluation` — PASS, прежний public inventory 33 файлов сохранён.
- `npm run smoke:pi` — PASS, официальный установленный Pi SDK **1.5.0**, без LLM.
- Оба `run.ts --verify` — PASS: повторное вычисление сохранённых наблюдений плюс SHA и historical Git blob audit. Это арифметический/provenance verifier, не новый независимый semantic oracle.

Исторический unseen preflight, требующий ровно runtime v3, **NOT RUN на изменённом v4**; его pin не ослаблялся. Новый [wrapper](../scripts/graph-binding-v4/run.ts) проверяет исторические bytes через зафиксированные commits и разрешает только перечисленные runtime/whitelist differences. Frozen worker, corpus, review, scorer и thresholds не правились. Public report не содержит абсолютных рабочих путей; raw observations остаются в .bench.

[Протокол и команды](../evaluation/graph-binding-v4/protocol.md). Результаты хранятся раздельно:

| Артефакт | SHA-256 |
| --- | --- |
| [v4, 44 cases](../evaluation/graph-binding-v4/results.json) | `7f54a4b382535aeba28a3a2b6ba90b04198b5583591b257695396d557cba8f6b` |
| [v4, первый корпус / 43 cases](../evaluation/graph-binding-v4/previous-corpus-results.json) | `e7a9583d6f1caeb5832cc99c0a4b8a9330dc1d60e3e6f88642d26be18540f784` |
| Исходный v3 unseen FAIL | `66a13208c7f9e8eef94313fcf8f2815f441ed6e5413f7d11d1b6af80ed877677` |

Все четыре предыдущих result JSON сохранены с исходными SHA. Новый отчёт классифицирован **corrected-on-spent-regression**, не unseen validation: исправления уже учитывают ошибки этого корпуса. Независимость исходного gold review не превращает повтор в новый held-out. Linux execution, LLM/provider tokens, coding acceptance и fallback ablation — **NOT RUN**; fallback — **NOT IMPLEMENTED**.

## Следующий шаг

Отдельный небольшой slice для трёх TypeScript public/protected misses: явные AST facts для instance/static/accessor и наличия implementation вместо ослабления header regex. Сначала positive/negative regressions, затем оба spent replay. Overload entity extraction — отдельный известный gap. Новый unseen corpus имеет смысл после этих исправлений. Это не повод повышать доверие shared Native/Graph lineage или включать fallback.
