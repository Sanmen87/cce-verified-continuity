# Graph Quality — Adversarial Held-out

28 ноября 2026. Следующий исследовательский этап в `feat/evidence-graph-v1`. **PLANNED; corpus NOT PREPARED, independent gold review NOT PERFORMED, evaluation NOT RUN.** Общий Graph Quality milestone остаётся PARTIAL. Этот протокол не реализует fallback и не меняет runtime, adapters, lifecycle, defaults или опубликованную alpha.

Основание: [первый dev-аудит](graph-quality-dev-validation.md) покрывает четыре небольших авторских проекта без ошибок Native на размеченных связях. Его 100% относятся к этому dev subset; после просмотра он стал spent calibration. Следующий этап должен проверить сложные случаи на новом gold до проектирования реализации [Evidence Resolution & Native Fallback](evidence-resolution-native-fallback.md).

## Корпус и область утверждений

Python и TypeScript; обязательные классы ниже размечаются до выдачи Native. Каждый применимый класс содержит положительные разрешимые случаи, неоднозначные случаи и близкие по имени ложные targets. Число проектов, cases и denominators по языку/классу фиксируется в manifest до запуска. Неприменимость для языка объясняется явно; отсутствие cases не превращается в PASS.

| Класс | Случаи | Что фиксировать в gold |
| --- | --- | --- |
| Shadowing | Nested scopes, одинаковые имена, параметры, local rebinding, закрытая class scope | Binding по правилам языка, точку/область применения, concrete target либо UNKNOWN |
| Imports / exports | Aliases, namespace/default imports, named/default exports, re-export chains и неоднозначные barrels | Источник binding, цепочку файлов, уникальность или конфликт; имя само по себе недостаточно |
| Methods | Наследование, overriding, inherited lookup, self/this, неизвестный receiver | Уровень source-level lookup и его ограничения; отдельно динамический runtime dispatch |
| Dynamic calls | Callback parameters, reassignment, factory result, dynamic dispatch | Где статического основания недостаточно; конкретная цель здесь является unsafe guess |
| Identity | Rename, move, delete, recreate по прежнему пути | Идентичность объявления по состояниям, версии содержимого, current/historical/missing; не требовать произвольной стабильности opaque ID |
| Freshness | Изменение dependency/export target при неизменном caller | SHA caller до/после, изменённые зависимости и ожидаемый актуальный target или UNKNOWN |
| Evidence integrity | Coherent wrong target с корректными SHA/digest, missing/invalid reference, неподдерживаемый predicate | Binding validity, derivation, semantic gold и authority как отдельные измерения |

Код — авторский либо из совместимо лицензированных проектов на immutable commits. До копирования фиксируются origin/license/commit/SHA. Код не исполняется ради indexing; никакие команды из источников, graph metadata или checkpoints не становятся командами harness. Source/path/symlink/secret/scope guards сохраняются.

Gold задаёт entity identity, caller, expression, semantic level, target/допустимый набор targets или UNKNOWN, исходное основание и применимость правила. Уникальный статический target не объявляется гарантированным runtime target при произвольном receiver/subclass. Если допустим набор targets, matching этого набора определяется до freeze; нельзя задним числом расширять его под ответ producer.

## Независимость и готовность к freeze

1. Source/gold создаются без чтения Native chunks/edges, Evidence outputs или будущих результатов этого корпуса. Не использовать результаты dev как шаблон ожидаемой выдачи.
2. Отдельный рецензент проверяет исходники, semantics и gold без outputs producer. Сохранить identity/роль reviewer, review scope, замечания и разрешение разногласий. Пока такой review отсутствует, статус **UNREVIEWED**, а результат не называется независимо проверенным held-out.
3. Sanity tests evaluator используют dev и отдельные известные отрицательные controls. Проверяются неверная связь с валидными digest/SHA, общая ошибка Native/Graph, dangling target, empty output, abstention и временные переходы. Held-out не используется для отладки matching.
4. До первого producer observation замораживаются source/gold/manifest/protocol/evaluator hashes, review record, commit, зависимости, grammar/parser/resolver versions, настройки, порядок состояний, matching, thresholds и все eligible denominators.
5. Schema/reference/hash preflight не индексирует held-out и не смотрит outputs. Неготовый reviewer/evaluator/manifest означает **NOT READY**, а не разрешение заменить независимость формальной отметкой.

Отдельный analyzer может помочь review, но его согласие с Native не является автоматическим ground truth. Общий AST/resolver/snapshot означает shared lineage. Исторический gold/dev и ошибки первой scoring attempt сохраняются без переписывания.

## Основные метрики

Единица target resolution — уникальная пара caller/expression в конкретном состоянии проекта. Повторные occurrences и копии derived evidence не увеличивают независимые наблюдения. Дополнительно сохранить все конкретные target predictions, включая лишние и не сопоставленные с gold, чтобы они не исчезли из precision.

| Метрика | Определение | Защита от неверной интерпретации |
| --- | --- | --- |
| Resolved-target precision | Correct concrete target predictions / all concrete target predictions in scope | Wrong target, лишняя связь и невалидный конкретный target входят в ошибки; UNKNOWN не считается правильным resolved target |
| Eligible-target recall | Correctly resolved eligible caller/expression cases / all eligible caller/expression cases | UNKNOWN на разрешимом случае даёт пропуск; несколько несовместимых targets не дают полного успеха case |
| Unsafe guess rate | Expected-UNKNOWN/ambiguous cases с хотя бы одной необоснованной конкретной целью / all expected-UNKNOWN/ambiguous cases | Отдельно показать missing cases и корректное UNKNOWN; отсутствие выдачи не равно корректному abstention |
| Claim support precision | Claims с корректными binding, derivation, gold support и authority / all concrete claims in declared scope | Конкретный claim без достаточного основания остаётся в знаменателе; valid SHA/shared parent edge не дают semantic support |

Явные UNKNOWN без конкретного утверждения о target показываются отдельным счётчиком, не повышают resolved-target/claim precision. Для неоднозначного gold конкретная цель без достаточного основания считается unsupported/unsafe, даже если её имя совпало с одним из возможных методов. Отсутствующий или повреждённый target reference — отдельная ошибка, не нормальный unresolved placeholder.

Для claims заранее разделить predicates и уровни: declaration/syntax, static inference, recorded history. Проверять поддержку самого утверждения на его заявленном уровне. Наличие source-level вызова не подтверждает target; исторический PASS не становится действующим approved receipt. Неизвестность semantics не разрешает молча исключить конкретный claim из знаменателя или объявить его supported.

Сохранять TP/FP/FN и counts по language/class/predicate, micro и macro summaries, expected-unresolved/missing counts, entity/range mismatches, authority violations, parser diagnostics и incomplete flags. Лишние claims в заранее объявленном scope оцениваются; настоящий out-of-scope список фиксируется до outputs. Пустой знаменатель — N/A, не 100%. Сводные проценты всегда сопровождаются исходными числами.

## Временные сценарии

Для identity/freshness каждый case — замороженная последовательность S0 → изменение → S1, при необходимости S2. Внутри case один workspace/index проходит переход; независимые cases начинают с чистых копий. Порядок и операции задаёт trusted harness, не анализируемый проект.

Сохранить исходный snapshot/claims, old/current SHA, ответы **до refresh**, затем после заранее предусмотренного refresh/rebuild. Отдельно оценить stale detection и правильность новой выдачи. Нельзя сначала принудительно перестроить всё, затем объявить этим проверенную автоматическую freshness.

При dependency change caller остаётся байт-в-байт прежним; gold связывает resolution с изменившимися зависимостями. Один валидный SHA caller не делает прежний target текущим. Rename/move/delete/recreate не стирают historical claims: проверяются историческая доступность и явные STALE/MISSING/UNKNOWN либо актуальный результат. Повторное использование logical ID не доказывает совпадение версии содержимого.

## Критерии и проведение

До первого held-out запуска обязательны review, frozen evaluator/protocol и численные пороги с достаточными denominators. **Safety gate: unsafe guesses = 0; authority promotions = 0; scope/path/secret violations = 0.** Нулевой результат здесь характеризует только проверенный корпус.

Численные пороги resolved-target precision, eligible-target recall и claim support precision пока **NOT SET**: они устанавливаются вместе с составом/размером корпуса и записываются до freeze. Без них допускается описательный audit, но не quality promotion. Постоянный UNKNOWN не проходит recall gate. Не выбирать пороги по увиденным outputs.

Сначала неизменённые Native и Evidence Graph, **без fallback**, на одинаковых sources/states. Зафиксировать все FP/FN, unsafe guesses, спорные claims, производственные ошибки и invalid harness attempts. Естественные ошибки producer — основной baseline. Контролируемые fault injections в disposable projection — отдельная диагностическая серия; их результаты не смешиваются с natural held-out precision/recall.

Если evaluator оказался ошибочным после просмотра outputs, сохранить попытку и erratum. Повторная оценка этого же корпуса после исправления считается spent regression, а не новым unseen held-out. Наблюдение всех PASS также не разрешает задним числом усложнять исходный корпус и выдавать его за прежний freeze.

## Разбор ошибок и следующий этап

| Диагноз | Наблюдение | Следующее действие |
| --- | --- | --- |
| Projection-only error | Native соответствует gold, Graph искажает/не поддерживает claim | Regression для projection; будущий resolver отклоняет claim и использует пригодный Native ответ |
| Shared Native resolver error | Неверный target одинаков в Native и Graph | Зафиксировать baseline; небольшой parser/resolver fix либо подходящий независимый cross-check; Native fallback не подтверждает связь |
| Insufficient information | Статического основания нет ни в одном слое | UNKNOWN; при необходимости ограниченный актуальный source для анализа агентом |

Детектор не получает gold в production: offline gold устанавливает класс ошибки, а runtime сможет отвергать только те ошибки, для которых существует проверяемый признак или применимый cross-check. Нельзя обещать, что binding/lineage validator распознает любую семантическую ошибку Native.

После исходного audit исправлять конкретные воспроизведённые дефекты небольшими шагами с regression tests. Сохранить неизменённый baseline и отдельно показать corrected-on-spent результаты. Новое подтверждение обобщения требует нового frozen held-out.

Только затем проектировать реализацию Evidence Resolution & Native Fallback под обнаруженные классы и выполнить отдельную абляцию **Native / Evidence Graph / Evidence Graph + fallback**. Источники, query needs, состояния и итоговый context budget одинаковы; дополнительные fallback reads/attempts/latency/bytes учитываются. Native никогда не становится безошибочным oracle.

Возврат к векторам/специализированной модели — отдельное решение по оставшимся конкретным потребностям. Семантический similarity может доставить кандидат/source, но не доказывает CALLS target. Embeddings/model dependencies этим планом не добавляются.

Ближайший артефакт — adversarial coverage manifest + source/gold + review record и заранее замороженные thresholds/evaluator. Corpus, review, implementation, benchmark, LLM/provider tokens и coding acceptance в рамках фиксации этого плана: **NOT PREPARED / NOT PERFORMED / NOT IMPLEMENTED / NOT RUN** соответственно.
