# Graph Quality: первый dev-аудит

28 ноября 2026. **DEV COMPLETED; Graph Quality milestone PARTIAL.** Текущие Native и Evidence Graph проверены на четырёх небольших авторских проектах без изменения runtime. На заявленном уровне статического анализа новых ошибок extractor/resolver не обнаружено. Это первый dev subset, уже использованный для калибровки; held-out **NOT PREPARED / NOT RUN**, full quality gate не пройден.

## Артефакты и границы

- [Coverage matrix](../evaluation/graph-quality/coverage-matrix.md): что размечено и что ещё отсутствует.
- [Manifest](../evaluation/graph-quality/manifest.json), [gold schema](../evaluation/graph-quality/gold.schema.json), [протокол](../evaluation/graph-quality/protocol.md).
- [Итоговый машинный отчёт](../evaluation/graph-quality/dev-results.json): TP/FP/FN, language/kind/predicate breakdown, пропуски, producer diagnostics, версии и SHA.
- [Ошибка первоначального оценивания](../evaluation/graph-quality/invalid-attempts.md) и [неизменённый исходный отчёт](../evaluation/graph-quality/dev-initial-invalid-results.json).
- [Команды воспроизведения](../evaluation/graph-quality/README.md); [оценщик и regression tests](../scripts/graph-quality/evaluate.test.ts).

Корпус: семь файлов Python/TypeScript, Apache-2.0, 26 entities, 9 уникальных caller/expression, 10 occurrences, 5 однозначных статических targets и 4 динамических/callback/parameter cases. Source/gold вручную заданы до первой выдачи Native; Native IDs не используются как gold. Автор fixtures и evaluator один; **blind external review не выполнялся**. Это независимость разметки от outputs extractor, а не независимая внешняя аттестация.

Каждый проект получает свежий Node process, workspace и index. Collector получает только source manifest; gold не копируется в workspace и не передаётся producer. Проектный код не исполняется. Используется полный offline Native snapshot и одна Evidence export на workspace; retrieval/packing здесь не оцениваются. Это доверенный model-free harness, не OS sandbox для произвольного агента.

## Заморозка

Первый corpus/evaluator freeze: `5aea184`. Ошибка matching AST-column/line-span исправлена и зафиксирована в `bade903b25c7d73789c3bb1f84dd328becdf8d6b` до повторного запуска. Manifest, gold, исходники и packages между попытками не менялись; новых parser/resolver fixes нет. `git diff 3d7cb3c -- packages` пуст.

Окружение: Windows `10.0.26300`, Node `v26.13.0`, TypeScript `5.9.3`; установленный Pi pin `1.5.0`, host Pi в этом аудите не запускается. Producer: hybrid-native, scoped resolver, graph=true, vector=false, compression=false, observe-only, без task contract/check/lifecycle interventions.

В отчёте заморожено 116 input hashes; локальные observation/result/execution и freeze.json имеют отдельные SHA. Parser versions: Python grammar `0.25.0`, TypeScript `0.23.2`, web-tree-sitter `0.25.10`, `cce-ast-v1`, Python `scoped-bindings-v1`, TS `export-bindings-v1`; полные grammar hashes/fingerprints сохранены по проектам. `text-lines-v1` относится к host package.json/.gitignore, которые тоже видит индекс, и не увеличивает entity gold.

SHA-256 итогового отчёта: `90a09a9dec0658347b0cc383b1597aa9b4fc4eee84a47ba811d74daa26ff5a1f`.

## Native: результаты

| Измерение | TP | FP | FN | Precision / Recall |
| --- | ---: | ---: | ---: | --- |
| Entities | 26 | 0 | 0 | 100% / 100% |
| Уникальные syntax calls | 9 | 0 | 0 | 100% / 100% |
| Однозначные CALLS targets | 5 | 0 | 0 | 100% / 100% |
| File/module imports | 3 | 0 | 0 | 100% / 100% |
| Inheritance declaration | 1 | 0 | 0 | 100% / 100% |

Entities: 13 functions, 7 methods, 5 classes, 1 interface. В Python и TypeScript по 13 сущностей; по видам: Python 9/2/2/0, TS 4/5/3/1. Интерфейсная сигнатура является declaration-only; наличие её chunk не доказывает реализацию.

| Проект | Entities | Syntax calls | Known targets | Expected UNKNOWN | Imports | Base links |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| py-static | 6/6 | 3/3 | 2/2 | 1/1 | 1/1 | N/A |
| py-dynamic | 7/7 | 2/2 | N/A | 2/2 | N/A | N/A |
| ts-static | 3/3 | 2/2 | 2/2 | N/A | 2/2 | N/A |
| ts-methods | 10/10 | 2/2 | 1/1 | 1/1 | N/A | 1/1 |

Target resolution: attempted 5/5, correct 5/5, wrong 0, abstained 0; accuracy, coverage и recall по eligible targets 100%. Expected UNKNOWN: 4/4, unsafe guesses 0, missing unknown 0. Cases включают параметр, затеняющий импорт, callback и динамические receiver, в том числе interface receiver. Уникальная статическая связь `this.execute` означает source-level выбор метода Child, не универсальный runtime dispatch для любого возможного subclass.

Дубликаты отражены явно: один повтор syntax occurrence (`clean` вызывается дважды) и два физических import edges. Заранее объявленные семантические единицы их дедуплицируют; entity duplicates 0. Callsite/occurrence recall не заявляется. Source/range mismatches 0. Ни один файл не пропущен, parser diagnostics 0; projection issues пусты, incomplete=false во всех четырёх проектах. Число indexed files включает два host-authored файла на проект.

## Evidence Graph: поддержка claims

Всего producer создал 137 claims. По заранее заданным predicates/relations оценены 50, остальные 87 отмечены out of scope; их правильность этим результатом не установлена.

| Predicate | Оценено | Поддержано: binding + derivation + gold | UNKNOWN | Отклонено |
| --- | ---: | ---: | ---: | ---: |
| DECLARES_FUNCTION | 20 | 20 | 0 | 0 |
| DECLARES_TYPE | 6 | 6 | 0 | 0 |
| CONTAINS_CALL | 9 | 9 | 0 | 0 |
| STATICALLY_REFERENCES (CALLS/IMPORTS/INHERITS) | 15 | 11 | 4 | 0 |

Binding 50/50; shared derivation 50/50; gold semantic support 46/50, UNKNOWN 4/50, semantic unsupported 0. Inferred→observed authority violations 0. Уникальное покрытие declarations/syntax — 35/35; известных static links — 9/9 (15 физических static claims включают 4 UNKNOWN и 2 import duplicates). Все claims сохраняют UNVERIFIED; это не receipt о выполнении теста и не проверка правильности программы.

Совпадение Native и Evidence не считается двумя независимыми подтверждениями. В evaluator sanity tests намеренно неверный target с корректными canonical digest/source SHA отклоняется по derivation/gold. Когда тот же неверный target внесён и в Native parent edge, derivation остаётся корректной, но gold всё равно обнаруживает ошибку: resolved relation получает FP=1/FN=1. Отдельно проверены недопустимый predicate, promotion inferred→observed, пустая выдача, изменение source span и abstention с потерей recall.

## Сохранённая ошибка harness

Первый evaluator сравнивал полный текст строк с AST node.text. Это дало 10 ложных binding failures: отступы nested/method declarations и `;` после TS method signature находятся за column bounds узла. Исходный отчёт сохранён байт-в-байт с исходным COMPLETED execution status; его binding/coverage оценки явно помечены **INVALID_SCORING** в сопроводительном документе.

Исправление проверяет точное AST text внутри указанных строк с началом на первой и концом на последней строке span. Изменённый код или расширение на соседнюю строку по-прежнему не проходят. Это проверка line-granular source binding; отдельной оценки character ranges нет. После regression tests выполнены новый commit/freeze и четыре свежих запуска. Это повтор dev после исправления evaluator, не независимый unseen результат.

## Проверки и оставшаяся работа

Выполнено:

- `npm run typecheck` — PASS.
- `node --experimental-strip-types --test scripts/graph-quality/evaluate.test.ts` — 11/11 PASS.
- `npm run test:public` — 194/194 PASS; вложенная symlink assertion **NOT RUN: Windows EPERM**, хотя enclosing tests завершились успешно.
- `npm run build` — PASS.
- `npm run test:evaluation` — PASS: исторический inventory (33 файла), прежние MCP/usage/CWS результаты не изменены.
- Frozen dev driver — четыре проекта COMPLETED, внешних timeout/producer failures нет; первая scoring attempt сохранена как invalid harness attempt.

Модель/LLM/provider requests — 0. Coding acceptance, runtime cross-check, temporal updates, Linux, held-out и Native/Evidence/fallback ablation — **NOT RUN**. Resolver **NOT IMPLEMENTED**. Default режима, Pi/MCP adapters, lifecycle/CWS, старые benchmark/gold и package versions не менялись; публикации нет.

Следующий шаг: подготовить более широкий отдельно замороженный корпус с независимой проверкой разметки и отрицательными/неоднозначными случаями из remaining coverage matrix, включая одинаковые имена, namespace/default/re-exports, lexical reassignment, inherited lookup и stale/rename/delete. До просмотра held-out зафиксировать thresholds и matching. При обнаружении ошибок сначала сохранить их как baseline results и regression cases; затем делать небольшие parser/resolver fixes. Evidence Resolution & Native Fallback добавляется после исходного quality audit, с отдельной абляцией и учётом дополнительных reads/latency.
