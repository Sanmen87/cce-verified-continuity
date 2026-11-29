# Native seed rank: исправление доставки при тесном бюджете

28 ноября 2026. Ветка `feat/evidence-graph-v1`, baseline `0dc9690`, frozen implementation `27a639e7756c0c2ae8f6abed55f1316092cf658b`. [Протокол](../evaluation/evidence-rank/protocol.md), [машинные результаты](../evaluation/evidence-rank/results.json), [воспроизведение](../evaluation/evidence-rank/README.md), [предыдущая диагностика](evidence-graph-v11-validation.md).

**Известная потеря Native relevance rank устранена в экспериментальном клиенте подготовки контекста.** N02 доставлен в 4/4 свежих pressure-копиях при 4096 байтах; source-aware получил 28/32 вместо исторических 26/32. Это устранение regression, не новое held-out доказательство пользы графа или улучшения coding.

## Граница изменения

Исправление в `scripts/evidence-rank/order.ts` и новом normalizer `adapters.ts`. Ранг берётся из фактического списка Native symbol IDs, а не из gold, имён функций или длины source. Совпадение учитывает subject/object. Дубли seeds имеют один ранг, ties и unseeded claims сохраняют прежний взаимный порядок. Сортируется копия массива **до** нормализации, двадцатизаписного candidate cap и whole-record packing.

Raw claims, opaque IDs и ID-пагинация Core остаются исходными. Proofs, SHA/ranges, freshness и authority не меняются. В журнал добавлены actual native seed IDs и все bounded candidates перед packing; эти trace поля не вставляются в packed payload. Historical v1/v1.1 scripts/results оставлены без изменений. Packages/Core/Pi, observe-only, Task Contract, Ledger, CWS, automatic recovery и npm alpha.3 не изменялись. Новый клиент находится только в исследовательском harness, не включён в установленные Pi/MCP tools.

## Детерминированное воспроизведение

До исправления новая регрессия упала во всех четырёх workspace scopes: клиент терял первое Native определение при принудительно неблагоприятном raw порядке. После исправления reference v1.1 и новый клиент сравниваются на одинаковом содержимом ответа/источниках:

- Reference воспроизводит потерю 4/4; новый клиент доставляет нужный целый source 4/4 при 4096 B.
- Raw responses и все нормализованные records, кроме порядка, совпадают. Native precondition проверяется реальным поиском: нужный seed действительно первый до projection.
- При 1536 B нужный source не помещается даже отдельно. Он остаётся omitted, полнота UNVERIFIED; код не режется ради PASS.
- Внешняя правка не становится CURRENT; исходники и authority не меняются из-за ранга.
- Отдельный pure test проверяет subject/object links, дубли, отсутствующие seeds, стабильные ties и отсутствие мутации.

Тест с неблагоприятным порядком — контролируемая регрессия механизма, а не оценка частоты естественного сбоя. Обычные свежие копии затем проверяют natural Core ID order отдельно.

## Серия на уже использованных случаях

Все двенадцать исходных и восемь warehouse cases — **spent regression**. Original JSON split сохранён как provenance; каждый новый worker явно помечен `evaluationKind=spent-regression`, `split=regression`. Нового корпуса/LLM/coding acceptance в этой работе нет.

Изолированные процессы/workspace/index/Ledger/Tracker, одинаковый approved numeric check, четыре заранее зафиксированных порядка, 180 секунд на worker. Ничего не переиспользовано из старых live workspace или worker results. После commit/freeze код/набор/оценки не менялись.

| Полный query success | v1.1, 4096 B | Rank fix, 4096 B | v1.1, 1536 B | Rank fix, 1536 B |
| --- | ---: | ---: | ---: | ---: |
| Pressure current | 28/32 | 28/32 | 16/32 | 16/32 |
| Pressure combined | 28/32 | 28/32 | 16/32 | 16/32 |
| Pressure projection-only | 20/32 | 20/32 | 12/32 | 12/32 |
| Pressure source-aware | 26/32 | **28/32** | 16/32 | 16/32 |
| Source-aware N02 | 2/4 | **4/4** | 0/4 | 0/4 |

В каждом исправленном pressure-повторе source-aware — 7/8 при 4096 и 4/8 при 1536. N02 packed payload стал одинаковым на четырёх scopes: **3955 B** при 4096 и 1131 B с отсутствующим большим определением при 1536. Последний результат остаётся FAIL, не token-efficiency успехом.

Старые state cases сохранили **current/combined 48/48**, projection-only 36/48 на обоих бюджетах. H11 MISSING, STALE после правки и UNKNOWN после restart/потери original не деградировали.

N05 — четыре обязательных определения — всё ещё не помещается полностью. Это ожидаемый failed coverage result, не ошибка достоверности. При отсутствии Native seeds requirement-group ordering не менялся: partial unit coverage зависит от scope ID order. Поэтому наблюдаемые 90% unit coverage source-aware против прежних 75% нельзя целиком приписывать fix; полные query outcomes и отдельный N02 важнее. Unseeded projection coverage тоже изменилась с 65% до 55% при неизменных 20/32 полных успехах. Условия полной задачи не пересматривались.

## Стоимость и integrity

| Режим / набор | p50 / p95, мс | Workspace.read, всего |
| --- | ---: | ---: |
| current / state regression | 313,8 / 1081,0 | 804 |
| combined / state regression | 767,3 / 1593,2 | 1700 |
| source-aware / pressure | 443,0 / 788,0 | 680 |
| current / pressure | 301,9 / 1079,1 | 508 |

Число чтений совпало с v1.1. Сортировка не добавляет I/O. Timings описательные: исторический cache/background state не контролировался, а четыре повторения одних случаев не являются независимой выборкой задач. Source-aware по p50 всё ещё дороже current; преимущества общей retrieval/coding эффективности не заявляются. Дополнительные байты успешного N02 означают доставленный source, а не доказанную экономию токенов.

Report заново выполнил **все 544 grades и 544 exact candidate-packing replay**, проверил frozen hashes, source truth SHA и raw ID order. У seeded source records — **0 rank inversions / missing metadata**. В выданных records — **0 false CURRENT / false VERIFIED / unsupported live PASS**. В raw graph replies — 0 false authority, unsupported live PASS, false/unchecked current-source SHA. Для Native-only raw graph audit неприменим; его normalized output проверен общим grader. Историческая запись PASS не является живым verifier receipt.

## Проверки и сохранённые данные

- `npm run typecheck`: PASS.
- `npm test`: **194/194 PASS**.
- Новый rank regression + прежние normalizer/budget/common-grader tests: **12/12 PASS**, включая четыре workspace subtests.
- `npm run build`, `npm run smoke:pi`: PASS; реальный pinned Pi 1.5.0 loader, без LLM.
- Внутренняя symlink assertion: **NOT RUN: Windows EPERM**, как в предыдущих сериях.
- **28/28 workers COMPLETED**, infrastructure errors 0; query operations 272, packing assessments 544. Dev и adverse-order unit tests не смешаны с этими измерениями.

Raw archive `.bench/evidence-rank/2026-11-28T16-46-00-473Z/` содержит preregistration/freeze, очередь, result/execution/progress и исходные candidates/nativeIds/raw replies. JSON aggregate хранит SHA-256 input/result/execution artifacts, environment и historical comparison. Никакие прежние результаты или ошибки инфраструктуры v1.1 не переписывались. Абсолютные приватные пути и сырые runtime logs в public results не скопированы.

## Практический вывод и следующий gate

Воспроизводимая потеря уже найденного evidence при упаковке закрыта; исправленный source-aware на этих случаях сравнялся с current по полным успехам. Это ещё не превосходство над Native, не coding acceptance и не проверка локальной LLM.

Приоритет применяется только к claims, **уже полученным** из bounded API. Он не восстанавливает records/body, пропущенные на более ранней pagination/byte стадии; такие ограничения остаются явными. Следующий gate — новый независимый retrieval-набор с более крупным corpus и давлением именно upstream API cap; потом отдельное решение о коротком coding smoke через opt-in адаптер. Новые semantic claims, mini-LLM/Policy Engine, incremental rebuild и automatic recovery integration этим результатом не обоснованы. Linux, LLM/provider tokens, реальная compaction/resume/coding и публикация **NOT RUN**.
