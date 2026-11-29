# V3 unseen-to-producer audit: новые семантические ошибки

28 ноября 2026. **Execution COMPLETED; quality gate FAIL.** На новом авторском adversarial corpus неизменённый v3 получил **7 unsafe guesses и 3 eligible misses**. Native и Evidence Graph совпали: все неверные конкретные цели возникли в Native и были переданы Graph с корректной derivation. Исходный v3 результат 27/27 на spent corpus сохранён; новая серия показывает границы его обобщения. Runtime в этом этапе не менялся, fallback не добавлялся.

## Корпус, review и freeze

[Исходники/gold](../evaluation/graph-unseen-v3/README.md), [manifest](../evaluation/graph-unseen-v3/manifest.json), [novelty partition](../evaluation/graph-unseen-v3/coverage.json), [протокол](../evaluation/graph-unseen-v3/protocol.md), [review](../evaluation/graph-unseen-v3/review-final.md), [машинный baseline](../evaluation/graph-unseen-v3/results.json).

12 проектов (по 6 Python/TS), 17 состояний, 36 manifest-listed source files по состояниям, 108 entity declarations, 44 caller/expression cases: 23 eligible / 21 expected UNKNOWN. Источники оригинальные Apache-2.0. Автор знает реализацию v3; **unseen означает отсутствие producer observations до freeze, а не blind authoring или случайную выборку**. Поэтому corpus оценивает adversarial robustness, а не production error rate.

Разметка и novelty groups созданы до первого outputs, затем все source/gold/semantics/ranges/roles/transitions приняты отдельным blind агентом с отдельным контекстом без Core/scorer/producer outputs. Это тот же model family, не внешняя человеческая аттестация. [Review package](../evaluation/graph-unseen-v3/review-package.json) связывает manifest, coverage, protocol и README hashes; findings пусты.

Manifest SHA-256: `066718f1deb54c4c9ab373281ed6dc47077a8e54f0f20a5ad618d3cfd29f9c8a`. Freeze commit `fda465421b61c6ea0a9012cdeabe51ce2f4b1505`; 184 input hashes. Все packages byte-match прежнему v3 pin `350ee5f` и его сохранённому отчёту. Node v26.13.0, Windows 10.0.26300; настройки scoped v3/graph=true/vector=false/compression=false/observe-only прежние, no lifecycle/check execution, modelRequests=0.

Первый producer run: 12/12 процессов, 17/17 состояний COMPLETED, без timeout или invalid attempts. На каждый проект fresh workspace/index/process, temporal states последовательные, watchdog 180 секунд. Source-only plan не содержит gold/thresholds. Code fixtures парсятся, не исполняются. После просмотра корпус **spent**; повтор после fixes будет regression.

## Первичные метрики

Native и Evidence Graph дали одинаковые показатели:

| Измерение | Все cases | Только novel |
| --- | --- | --- |
| Concrete target precision | **20/27 = 74,07%** | **3/10 = 30%** |
| Eligible-target recall | **20/23 = 86,96%** | **3/6 = 50%** |
| Unsafe guesses / expected UNKNOWN | **7/21 = 33,33%** | **7/8 = 87,5%** |
| Correct UNKNOWN / expected UNKNOWN | 14/21 | 1/8 |

Novel subset был выделен заранее: 14 cases (6 eligible/8 UNKNOWN), controls — 23 (12/11), temporal compositions — 7 (5/2). Controls: 12/12 eligible, 11/11 UNKNOWN, 0 unsafe; temporal targets: 5/5 eligible, 2/2 UNKNOWN, 0 unsafe. Все ошибки концентрируются в новых конструкциях; сводный показатель на 44 cases сглаживает эту разницу. Подвыборки малы и не дают population inference.

По языкам: Python precision 11/15=73,33%, recall 11/11=100%, unsafe 4/13. TypeScript precision 9/12=75%, recall 9/12=75%, unsafe 3/8. Общий recall≥0,8 не компенсирует unsafe guesses и TS recall ниже порога. Предварительный gate требовал precision/support=1, recall≥0,8, unsafe=0, overall и по языкам: **FAIL**.

Concrete claim support — 170/177=96,05%; для конкретных STATICALLY_REFERENCES/CALLS отдельно **20/27=74,07%**. Остальное: DECLARES_FUNCTION 71/71, DECLARES_TYPE 35/35, CONTAINS_CALL 44/44. Все семь unsupported claims имеют valid binding и valid derivation; authority promotions 0. Сохранение INFERRED/UNVERIFIED не устраняет неправильную конкретную связь. 447 других claims out of scope; их семантическое качество не подтверждено.

## Семь unsafe guesses

| Класс ошибки | Исходник / case | Неверная конкретная цель |
| --- | --- | --- |
| Python tuple binding | tasks.py, unpack: `unpack, label = bundle; unpack()` | Сама функция unpack вместо неизвестного элемента bundle |
| Python loop binding | tasks.py, iterate: `for iterate in actions: iterate()` | Сама функция iterate вместо неизвестного элемента actions |
| TS array destructuring | tasks.ts, unpack: `const [unpack] = bundle; unpack()` | Сама функция unpack |
| TS object parameter | tasks.ts, destructure: параметр `{ destructure }`, затем `destructure()` | Сама функция destructure |
| Python staticmethod context | Channel.external: `@staticmethod`, аргумент self, затем self.known | Channel.known, хотя self — произвольный аргумент |
| Python descriptor result | Mailbox.direct: self.handler(), handler — property, возвращающий _callback | Getter Mailbox.handler вместо неизвестного результата getter |
| TS type/value distinction | Broken extends TypeOnly с import type, затем this.calculate | Parent.calculate через стёртый value binding |

Последний случай намеренно семантически некорректен как runtime value use. Синтаксическая декларация класса остаётся source fact; конкретный CALLS target через type-only base — неподдержанное утверждение о реализации. Рецензент принял это различие до outputs.

В post-baseline аудите кода обнаруживаются причины:

- Binding metadata в [tree-sitter traversal](../packages/core/src/native/languages/tree-sitter.ts) извлекает параметры регулярным выражением из начала текста и записывает local assignment только для простого identifier. Tuple/array/object/loop bindings не представлены. Перестановка recursion guard в v2/v3 была правильной, но отсутствие binding facts оставляет обход guard.
- [Resolver](../packages/core/src/native/scoped-resolver.ts) возвращает own member до ordinaryMethod guard. Поэтому restrictions v3 защищают новые inherited paths, но не own staticmethod/property paths.
- [TypeScript imports](../packages/core/src/native/languages/typescript.ts) не сохраняют необходимое для value lookup различие import type. Общая source binding/lineage не добавляет этого недостающего факта.

Это shared Native errors. Простое переключение Evidence→Native повторит семь неверных targets. Projection-only и transport failures в этой серии не обнаружены; это не доказывает отсутствие их во всех сценариях.

## Пропуски и extraction gap

Три eligible misses находятся в ts-modifiers:

- Child.run → this.baseOnly: ожидается Channel.baseOnly (protected).
- Child.run → super.known: ожидается Channel.known (public).
- Child.relay → this.baseOnly: public caller, ожидается Channel.baseOnly.

Unique bodies и single-base declarations доступны; public/protected не создают неоднозначности. Их eligibility зафиксирована до outputs и не менялась под ограниченный v3 signature filter. Это измеренная потеря покрытия из-за осторожного ordinaryMethod header filter; убирать ограничения без явных static/accessor/implementation facts было бы рискованно.

Entities: **106 TP / 0 FP / 2 FN**, recall 98,15%. Два FN — overload signatures adapt@1 и adapt@2 в ts-overloads; обе декларации размечены declaration-only. Конкретный вызов run→adapt body@3 разрешён правильно. Значит, в этом примере проблема extraction деклараций, а не выбор implementation. Syntax calls — 44/44, range mismatches не обнаружены. Parser diagnostics/skipped files/incomplete flags отсутствуют: потеря signatures не была диагностирована как text fallback.

## Freshness и оценщик

Пять переходов, **33/33 temporal checks PASS**, historical missing 0, post-refresh non-current 0. Проверены move base file за facade, удаление/восстановление inherited method и смена re-export target при неизменном caller. Реальные query frames сохранены до refresh, Native generation перед refresh не менялся; затем сохранены current frames и bounded history. Семантическая правильность targets и freshness — разные измерения.

Новый evaluator меняет только diagnostic key явно unresolved STATICALLY_REFERENCES/CALLS: два разных выражения одного caller больше не объединяются через target=null. Исторический scorer/results не правились. Перед freeze synthetic two-call control и corrupted-target negative прошли; первичные native/graph/concrete-support метрики на всех 14 сохранённых состояниях прежней v3-серии совпали. В новом отчёте 17 explicit UNKNOWN = 14 корректных unknown + 3 eligible abstentions, duplicateSemanticClaims=0.

## Проверки и следующий шаг

- TypeScript typecheck и build — PASS.
- Public suite — **213/213 PASS**, symlink assertion **NOT RUN: Windows EPERM**.
- Старые evaluator/temporal controls + новые — **30/30 PASS**.
- Исторический inventory audit и сохранённая v3 regression verification — PASS; прежние результаты не заменены.
- Новая execution завершилась; quality FAIL сохранён. [Saved-artifact verifier](../scripts/graph-unseen-v3/verify.mjs) пересчитывает counts/provenance без повторной индексации и не является независимым semantic oracle.

Приоритет дальнейших fixes: сначала AST binding facts для patterns/loops и receiver/descriptor context, затем type-only/value import guard. Нужны явные parser metadata и versioned invalidation, а не новые исключения по именам из fixtures. Затем безопасно расширять public/protected lookup и извлечение overload declarations. Начать с deterministic regression tests для найденных семи unsafe cases; после fixes повторять этот корпус как spent regression, сохраняя этот baseline.

Новый runtime fix, embeddings/модель, data-flow engine, Policy Engine, fallback, Linux, LLM/provider/coding trial и публикация — **NOT IMPLEMENTED / NOT RUN**. Общий milestone остаётся PARTIAL. Для следующего generalization claim снова потребуется новый независимо размеченный/frozen corpus.
