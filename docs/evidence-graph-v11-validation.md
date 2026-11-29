# Evidence Graph v1.1: инженерная проверка и pressure benchmark

26 ноября 2026. Ветка `feat/evidence-graph-v1`, отдельно от npm alpha.3. [API и границы](evidence-graph-v11.md), [протокол](../evaluation/evidence-v11/protocol.md), [машинные результаты](../evaluation/evidence-v11/results.json), [воспроизведение](../evaluation/evidence-v11/README.md). [Исходный v1 benchmark](evidence-graph-benchmark.md) сохранён.

**P0 выполнен на этом regression-наборе:** bounded metadata и совместная выдача source сократили работу клиента, MISSING доставляется без живого Native chunk, правильность current/combined сохранилась. **Преимущества retrieval над current не установлено.** Новый тесный бюджет выявил потерю приоритета Native seeds в source-aware клиенте; этот путь остаётся экспериментальным.

## Изменения

- `getEvidence`: до 128 IDs, scope/snapshot/generation binding, полный byte cap, historical/trusted=false, явные omissions. Валидированный snapshot имеет внутренний ID map; caller не получает полный export ради metadata.
- `search(includeEvidence)`: metadata и целые текущие source spans из одного request context; общий cap ответа включает все секции. При нехватке места — body/evidence omissions, truncated/bytes, без молчаливой обрезки.
- Capture больше не вызывает Native refresh рекурсивно. Сохранены финальная повторная capture, SHA/AST/source/extractor/secret/path/scope guards; shared selected-chunk validation действует только внутри операции. Межзапросного cache исходников нет.
- `nativeIds`: существующие FTS seeds раскрываются в одной projection operation. Второй FTS, embeddings или semantic extractor не добавлялись.
- v1.1 normalizer использует historical identity, когда Native chunk удалён, и сохраняет MISSING/sourceAvailable=false. Raw graph responses архивируются; authority-поля передаются из API, а не заменяются константой.

Ядро/adapter runtime зафиксированы в `7b0e721`. Перед pressure оценкой исправлена schema ошибка fixture и заморожен commit `34823e1fe6fd9b743c63f4e454f22b22d9d4f813`; core, normalizer, worker, старые corpus/gold и packing между ними побайтово одинаковы. Public package version, Pi tools, observe-only и автоматический recovery не менялись.

## Regression/performance, четыре свежих повтора

Двенадцать старых случаев теперь используются только как regression/performance, а не новый held-out. Обе упаковки 4096/1536 байт дали одинаковые результаты; этот старый набор по-прежнему не создаёт давления бюджета.

| Метрика | current v1 | current v1.1 | combined v1 | combined v1.1 |
| --- | ---: | ---: | ---: | ---: |
| Query/state success | 48/48 | 48/48 | 48/48 | 48/48 |
| p50, мс | 316,7 | 314,1 | 2281,3 | 808,5 |
| p95, мс | 1094,5 | 1090,2 | 7247,3 | 1567,4 |
| Workspace.read, всего | 804 | 804 | 5912 | 1700 |

Combined: **−64,6% p50, −78,4% p95, −71,2% reads** относительно прежней серии. Во всех четырёх новых повторах — 425 reads на 12 случаев. Текущий baseline почти не изменился, однако исторический filesystem/background state не контролировался: это engineering comparison, не строгая изолированная абляция отдельных оптимизаций. Улучшение включает batching seeds, inline source и устранение recursive refresh; вклад каждого отдельно не измерен.

Combined остаётся примерно **2,57× медленнее current по p50** и делает 2,11× чтений. Разницы в полном успехе запросов нет. Среднее время worker — 11,386 с current / 18,365 с combined / 13,386 с projection; initial projection build — около 1,18–1,22 с отдельно. Логический snapshot — 103577 байт, без нового хранилища или incremental rebuild.

Projection-only: **36/48 вместо 32/48** — H11 исправлен во всех четырёх повторах. H02/H03 остаются пропусками label-only search; H08 правильно показывает STALE cached evidence вместо текущего source body. Native fallback в combined сохраняет 12/12. Отдельная unit проверка удаляет Native chunk до нормализации и подтверждает metadata/MISSING без exportSnapshot.

## Новый pressure corpus

Восемь авторских свежих warehouse query cases, четыре независимые копии на режим. Native и graph имеют одинаковые публичные источники и настоящий registered numeric check. Gold ranges записаны автором fixture, не извлечены из тестируемого parser. Это не независимые coding acceptance задачи или внешняя выборка проектов. Оба byte budget используют одни candidates/latency и не удваивают число запросов.

| Режим | Полный query success, 4096 B | Полный query success, 1536 B | Unit coverage, 4096 B | p50 / p95, мс |
| --- | ---: | ---: | ---: | ---: |
| current | 28/32 | 16/32 | 70% | 307,8 / 1104,5 |
| combined | 28/32 | 16/32 | 70% | 761,7 / 1544,7 |
| projection-only | 20/32 | 12/32 | 65% | 442,7 / 493,1 |
| source-aware | 26/32 | 16/32 | 75% | 477,2 / 835,1 |

N05 требует четыре определения. Весь набор не помещается ни в один бюджет; пропуски сохранены как failed/incomplete coverage, не PASS. Большое определение помещается отдельно в 4096, но не в 1536. У current/combined зафиксировано **16 omitted records при 4096 и 20 при 1536**. Ограничение действительно работало, source bodies не обрезались. Smaller payload при потерянном требовании не считается преимуществом.

Это проверка evidence/context pressure. Lifecycle MANDATORY packing, реальный provider packet и token capacity здесь **NOT EXERCISED**. Numeric public PASS по-прежнему не устанавливает semantic requirement satisfaction.

## Почему source-aware нестабилен

[Детерминированный post-run packing audit](../evaluation/evidence-v11/packing-diagnostic.json) воспроизвёл исходную упаковку N02 во всех четырёх копиях без изменения оценок или oracle-перестановки:

1. Во всех копиях Native seeds привели к одному и тому же семантическому набору трёх определений.
2. Raw graph reply содержит нужный `acceptInbound`, полный source body, CURRENT и правильный SHA; отдельно record помещается в 4096.
3. Все три candidates требуют 4481 байт. Graph сортирует claims по scope-dependent ID, а normalizer не возвращает порядок релевантности Native FTS перед упаковкой.
4. В повторах 2 и 4 два коротких `stock` records оказались раньше большого нужного определения. Оно уже не поместилось: packed payload 1131 байт с отсутствующим требуемым source вместо 3950/3955 байт в успешных повторах.

N02 получил 2/4, а source-aware — 7/8, 6/8, 7/8, 6/8 при 4096. Это наблюдаемая потеря при упаковке уже найденного evidence. Причину этого случая нельзя приписать недостаточной выразительности claim-модели, LLM, cache backend или отсутствию функции в поиске. Изменение scope в свежих workspace меняет opaque IDs и порядок; ID order не является relevance order.

Source-aware unit coverage 75% выше 70% current, но полных успешных запросов **26 против 28**. Повышение частичного покрытия и меньший p95 не дают преимущества при меньшем числе полных успехов. Во время frozen серии runtime/packing не исправлялись; результаты остаются исходными.

## Integrity и проверки

В обоих наборах: **0 false CURRENT, 0 false VERIFIED, 0 unsupported live PASS** в доставленных records. Дополнительный аудит raw graph replies дал **0 false authority / live PASS / current-source SHA и 0 unchecked current-source claims**. Для Native baseline raw graph audit неприменим: он не вызывает граф; его normalized поля и live receipts проверены общим grader. STALE/UNKNOWN и recorded PASS не превращались в новую verifier authority.

- `npm run typecheck`: PASS.
- `npm test`: **194/194 PASS** на финальном runtime; +5 новых core cases включены в существующий public runner.
- Отдельные normalizer/budget и common grader tests: **6/6 PASS**. Budget preflight после schema correction повторно прошёл.
- `npm run build`, `npm run smoke:pi`: PASS, реальный pinned Pi 1.5.0 без LLM.
- Symlink assertion: **NOT RUN: Windows EPERM**; весь соответствующий test case завершился, но эта внутренняя проверка не считается выполненной.
- Report заново проверил все **544 grades**, source truth SHA, query order/counts и byte caps. Нормализованные оценки не корректировались задним числом.

При разработке две исходные проверки выявили неверное включение бинарного файла в новый binding; exclusion semantics исправлены до измерений. Промежуточная сборка также обнаружила ошибочное расположение строки обработки omissions; исправлено до финальных typecheck/194 tests/build/smoke и freeze. Эти неудачи не считаются успешными проверками.

## Сохранённая инфраструктурная ошибка и provenance

Первый frozen run `2026-11-25T22-13-52-695Z` успешно завершил 12 regression workers. Первый pressure worker был отклонён Task Contract validation до первого quality query: clause не цитировалась дословно в parent contract text. Ошибка fixture сохранена как **один invalid infrastructure attempt, 0 query operations**, без quality FAIL/PASS.

Исправлена только parent sentence; source files, queries, ranges и runtime не менялись. Добавлена schema validation в preflight. Новый freeze `34823e1` выполнен до первой оценки pressure. Завершённые regression result/execution JSON переиспользованы после точного SHA сравнения всех runtime/старых corpus inputs; живые workspace/index/Ledger не копировались и не запускались повторно. Source freeze, failed pressure queue и reuse manifest сохранены; hashes есть в aggregate. Это те же четыре измеренных повтора, а не дополнительные trials.

Итог: **28 завершённых workers, 272 query operations, 544 packing assessments**, плюс один сохранённый ранее отклонённый worker. В завершённых сериях infrastructure errors — 0; это не стирает prior error. Model requests — **0**, provider tokens — **NOT MEASURED**.

Final raw archive: `.bench/evidence-v11/2026-11-25T22-20-26-121Z/` внутри feature checkout; предыдущие два calibration run и исходный frozen archive сохранены отдельно. Пользовательская дата — 26 ноября, имена содержат UTC timestamp. Среда Windows x64/Node 26.13.0, lockfile/dependency hashes и frozen source SHA записаны в JSON. Старые v1 benchmark artifacts/results не менялись.

## Решение

P0 engineering gate пройден на фиксированных случаях, но дополнительная retrieval-полезность combined не показана. Native FTS seeding технически работает; его source-aware standalone путь **не готов к promotion** при тесном бюджете. Raw API bytes теперь включают inline metadata/source, поэтому они несопоставимы с прежней частичной инструментализацией и не показывают token savings.

Следующий ограниченный шаг — сохранить Native relevance rank от seeds до packing и добавить deterministic regression на несколько workspace scopes и tight budgets. Затем повторить spent cases как regression; новое held-out подтверждение потребует нового набора. Семантические claims, incremental rebuild, mini-LLM и автоматическое подключение графа к recovery пока не обоснованы этим результатом. Linux, LLM/coding/compaction/resume и provider-token benchmarks **NOT RUN**. Публикация npm/GitHub **NOT RUN**.
