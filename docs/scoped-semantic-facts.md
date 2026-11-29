# Scoped Semantic Facts v1 — принятый этап разработки

29 ноября 2026. Ветка `feat/evidence-graph-v1`, экспериментальный producer/parser milestone. Это не новая версия npm и не включение Evidence Graph в recovery.

Направление: языковой AST adapter → структурные факты → осторожный Scoped Resolver → Native Graph → Evidence Graph. Недостающая семантика исправляется в producer; граф сохраняет происхождение и свежесть без повышения доверия. Полный SHA и shared derivation не делают неверный target истинным.

## Этапы

| Gate | Работа | Статус |
| --- | --- | --- |
| A | Patterns/loops, receiver/descriptor guards, type-only value guard; 7 известных unsafe | Выполнен в resolver v4 на двух spent corpus; [отчёт](scoped-binding-v4-validation.md) |
| B | Явные callable/member facts, public/protected, overload declarations отдельно от implementation | Реализовано; версия алгоритма v5, [отчёт и границы](scoped-semantic-facts-validation.md) |
| C | Новый corpus на зафиксированном producer, blind gold review/freeze перед первым output | NOT PREPARED / NOT RUN; следующие 100% на spent fixtures не заменяют этот этап |

Нумерация: v4 уже обозначает сохранённый safety-fix и его fingerprint. Новый набор callable facts имеет компонент `callable-facts-v1`, resolver — `scoped-resolver-v5`. Историческое значение v4 не переиспользуется после изменения семантики.

## Реализованная часть контракта

`CallableDeclarationFact` в [contracts.ts](../packages/core/src/native/contracts.ts) содержит:

- `kind`: FUNCTION, INSTANCE_METHOD, STATIC_METHOD, CLASS_METHOD, GETTER, SETTER, CONSTRUCTOR или UNKNOWN;
- `role`: IMPLEMENTATION (AST body присутствует) либо DECLARATION_ONLY;
- `visibility`: PUBLIC, PROTECTED, PRIVATE или UNSPECIFIED;
- `overloadSignature`: форма declaration-only overload в поддерживаемой grammar.

Факт принадлежит CodeChunk: parentId, source SHA, definition bounds и parserVersion задают происхождение/область декларации. Body означает наличие тела в исходнике, не PASS и не доказательство правильного dispatch. Декораторы описываются статически; пользовательские wrappers и descriptors не исполняются.

Resolver использует эти facts вместо regex заголовка метода. Обязательные guards: не назначать instance identity статическому аргументу self; не превращать вызов возвращённого accessor значения в вызов getter; не использовать type-only binding как runtime value. Неподдерживаемый member kind, отсутствующий fact или неоднозначный implementation дают UNKNOWN.

Для overload-группы разрешено одно тело с совместимыми declaration-only signatures того же path/parent/name/kind/member-kind/visibility. Несколько тел либо несовместимые declarations не объединяются. Signature сохраняется отдельной source entity; implementation target выбирается отдельно. Это не новый анализатор types/overload applicability и не data-flow engine.

## Binding Model v2 — отдельная незавершённая работа

Текущие AST-derived `parameterNames/localNames`, import typeOnly и scope parentage полезны для отказа от unsafe guesses, но **не являются полным span/scope/point-aware BindingFact API**. Приблизительный function-level shadow guard может дать лишний UNKNOWN для block-local TypeScript binding вне своего блока.

Следующий контракт нужно проектировать вместе с семантикой lookup:

- происхождение: path, source SHA, parser version, точный source span;
- идентичность declaration/scope, lookup region и правила shadowing;
- binding role (PARAMETER/LOCAL/LOOP/IMPORT), pattern shape/destructuring отдельно от роли;
- namespace VALUE/TYPE/BOTH и отсутствие value target у type-only binding;
- применимость к точке вызова, hoisting/TDZ и неизвестная identity после reassignment.

Просто добавить span к массиву имён недостаточно. Нельзя применять единое правило «declaration после call не действует»: Python assignment задаёт function-local binding для всего scope; JS var hoisted, let/const имеют block scope и TDZ. Нужно сначала написать positive/negative regression cases с ожидаемыми UNKNOWN и запретить ложные concrete targets. Наличие binding не означает известную runtime identity.

## Следующий unseen audit

Подготовить новый авторский adversarial corpus после freeze producer, независимо размечать источник, фиксировать novel/control/temporal partition и per-language denominators до outputs. Отдельный blind reviewer не получает Native/Evidence outputs. Frozen source/gold/scorer и first-observation result сохраняются, даже при FAIL.

Включить композиции modifiers/overloads с imports, shadowing, receiver reassignment, missing bodies и dependency edits; отдельно зарегистрировать неподдерживаемые block/point-aware bindings. Сохранять target precision/eligible recall/unsafe rate и claim support, entity ranges/roles, ошибки parser/harness и freshness. Частоту ошибок на специально подобранном corpus не переносить на реальные репозитории.

До этой проверки Graph Quality остаётся PARTIAL. Fallback, mini-LLM, embeddings, новые языки и автоматическая доставка Evidence Graph в recovery отложены. Общая линия разработки CCE — проверяемая непрерывность локальной LLM через сменяемых агентов — остаётся основной.
