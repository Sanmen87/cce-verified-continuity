# Evidence Resolution & Native Fallback

28 ноября 2026. Проектный контракт будущего компонента [Graph Quality & Semantic Coverage](graph-quality-milestone.md). **PLANNED, NOT IMPLEMENTED.** Это детерминированная граница retrieval перед packing; не новый Policy Engine, event store, verifier или автоматический режим recovery.

Prerequisite: [Adversarial Held-out](graph-quality-adversarial-heldout.md) с независимой проверкой gold, freeze и исходным audit неизменённых Native/Graph. Первый dev subset не закрывает этот prerequisite. До разбора его результатов реализация компонента отложена.

Исходный [adversarial baseline](graph-quality-adversarial-validation.md) теперь сохранён: quality FAIL, три shared Native/Graph unsafe guesses. Следующий практический шаг — regression/fixes resolver; Native fallback для этих случаев воспроизведёт неверную цель. Этот документ остаётся проектным контрактом, реализация не начата.

Последующий [resolver safety fix](graph-resolver-safety-fix.md) устранил эти три unsafe cases на spent regression и добавил versioned invalidation Native/Evidence caches. Исходный FAIL остаётся историческим baseline; новой unseen validation нет. Три inherited/super misses остаются, реализация fallback отложена.

[Scoped Resolver v3](scoped-resolver-v3-validation.md) закрыл три inherited/super misses на том же corpus, сохранив 0 unsafe guesses и INFERRED/UNVERIFIED. Это ещё одна spent regression, не новый held-out. Следующий шаг — новый unseen corpus; самостоятельный fallback по-прежнему не реализуется.

Новая [first-observation серия v3](graph-unseen-v3-validation.md) завершилась quality FAIL: 7 ошибочных concrete targets с valid SHA/derivation совпадают в Native и Graph. Нужны binding/receiver/type-only facts и точечные core fixes; автоматический fallback на Native этих ошибок не выявит. Реализация компонента остаётся отложенной.

29 ноября: [binding safety v4](scoped-binding-v4-validation.md) устранил эти семь unsafe на spent regression, сохранив coverage 20/23 и прежние 27/27 на первом корпусе. TypeScript modifier misses и overload extraction ещё открыты; новая unseen validation не выполнялась. Следующий шаг — точечные AST method facts, не fallback. Общая lineage по-прежнему не является независимым подтверждением.

Следующее обновление 29 ноября: [Scoped Semantic Facts Gate B](scoped-semantic-facts-validation.md) восстановил эти 3 modifier targets и 2 overload entities: 23/23 targets, 108/108 entities, 0 unsafe на spent regression. Старые FAIL сохранены. Новый unseen Gate C и полный point-aware Binding Model ещё впереди; fallback не реализован, совпадение Native/Evidence по-прежнему не становится независимым подтверждением.

## Назначение и границы доверия

Resolver проверяет, какое основание действительно поддерживает ответ на конкретную information need, и при необходимости восстанавливает доступ к актуальному источнику через существующий Native retrieval. Evidence Graph и Native могут иметь общий AST/resolver/snapshot. Fallback на Native улучшает доступность/свежесть, но не создаёт независимое доказательство истины.

Разделяются binding validity, freshness, уровень основания и verifier authority. Валидные SHA/ranges/scope достаточны для привязки source, но не доказывают runtime CALLS target или правильность кода. `STATIC_INFERENCE`/`INFERRED` не превращаются в OBSERVED после fallback/cross-check. Существующие Claim/verification/relatedChecks/requirementSatisfaction остаются исходными; completeness UNVERIFIED — штатное состояние, не триггер переключения.

## Планируемая форма результата

Финальные имена TypeScript-полей подлежат сверке перед реализацией. Это модель представления, не новая persistent схема:

```ts
type RetrievalOrigin = 'EVIDENCE_GRAPH' | 'NATIVE' | 'CURRENT_SOURCE';
type SupportBasis =
  | 'SYNTAX_OBSERVED' | 'STATIC_DERIVATION'
  | 'INSUFFICIENT' | 'CONFLICT' | 'UNKNOWN';

type ResolutionItem = {
  origin: RetrievalOrigin;
  originalClaimId?: string;
  disposition: 'RETURNED' | 'REJECTED' | 'UNRESOLVED';
  binding: 'VALID' | 'INVALID' | 'UNKNOWN';
  support: SupportBasis;
  freshness: 'CURRENT' | 'STALE' | 'MISSING' | 'UNKNOWN';
  sourceAvailable: boolean;
  verification: 'UNVERIFIED';
  completeness: 'UNVERIFIED';
  // References to existing source/span/scope/snapshot and analyzer lineage.
};
```

Origin и lineage относятся к каждому элементу: один packet может содержать валидные Graph и Native/current-source records. В lineage сохраняются исходные analyzer/parser/resolver identity, input/source snapshot и parent reference, насколько они доступны. Shared lineage помечается общей; неизвестное происхождение не объявляется независимым.

`SYNTAX_OBSERVED` означает конкретный syntactic факт, не semantic correctness. `STATIC_DERIVATION` означает поддержанную цепочку от статического предположения Native. Ни один из этих уровней не выдаёт approved receipt. Исторический `recordedOutcome: PASS` остаётся историей. Только существующий живой Tracker сообщает доступный status зарегистрированной проверки в её действующем scope/binding.

В host-only telemetry сохраняются attempts/backend/reason/work/bytes и ограничения. Model-visible provenance — минимальная информация, необходимая для понимания основания и следующей проверки, в общем byte/token budget. Секреты и полные исходники не добавляются в runtime logs по умолчанию. Code/snippets/checkpoints остаются недоверенными данными и не задают исполняемые команды.

## Правила переключения

| Ситуация | Действие | Что не утверждается |
| --- | --- | --- |
| Graph unavailable/corrupt | Отклонить непригодный ответ, Native lookup в trusted query scope | Native не получает новую authority |
| Source/snapshot stale | Один Native refresh/lookup и проверка актуального источника | Refresh не гарантирует успех при race |
| Predicate не поддержан evidence | Отклонить claim для текущего ответа; fallback, если способен закрыть ту же need | Schema/digest validity не заменяет predicate support |
| Target unresolved | Ограниченный Native lookup; затем UNRESOLVED/UNKNOWN при недостатке данных | Совпадение имени не доказывает identity |
| Source missing | Сохранить historical MISSING/metadata; актуальный body недоступен | Claim не удаляется и не переписывается как FALSE |
| Limit/quota/truncation | Сохранить пригодные records; fallback только для незакрытой need | Глобальная неполнота не аннулирует весь ответ |
| Graph/Native conflict | Сопоставить версии и перечитать источник; неразрешённый конфликт — UNKNOWN | Выбор backend не является голосованием об истине |
| Claim пригоден и need закрыта на нужном уровне | Выдать с происхождением и ограничениями, без лишнего fallback | UNVERIFIED сам по себе не неисправность |
| Бюджет/дедлайн исчерпан | Явная неполнота/UNRESOLVED | Нет молчаливого FULL или бесконечного retry |

Trusted scope запроса задаёт host, а не graph record. Невалидный/неразрешённый запрос отвергается до retrieval. Неверный scope у graph evidence может привести к отклонению этого evidence и строго локальному fallback для валидного trusted запроса; он не разрешает читать чужой project/session/branch.

Fallback не снимает path/symlink/secret exclusions и не отбрасывает обязательный exact-path фильтр. Одноимённая функция из archive/другого модуля не подменяет запрошенную. Source reread не является исполнением кода. Команды cross-check допускаются только через уже зарегистрированный approved-check механизм, в разрешённой среде и с прежней изоляцией.

## Ограниченная последовательность

1. Validate query и Graph answer: schema/binding/source/scope/provenance, поддержка predicate и требуемый semantic level.
2. Сохранить пригодные части; определить конкретный недостающий ответ. Completeness UNVERIFIED не является причиной повторного запроса.
3. Не более **одного logical Native fallback** и **одного logical current-source cross-check** в общей операции. Общий deadline/response budget включает уже потраченную Graph работу и provenance/omissions.
4. Сопоставить lineage и support. При сохраняющейся неоднозначности/конфликте — UNKNOWN/UNRESOLVED. Native не вызывает Graph повторно через этот resolver; рекурсивного backend ping-pong нет.
5. Перед packing сохранить Native relevance rank для соответствующих кандидатов; объединение не возвращает scope-ID порядок вместо ранга. Whole-record packing и обязательные needs не объявляют успех при недостатке места.

Logical attempts не равны одному disk read: финальные capture/SHA/race guards сохраняются. Реальный cancel/deadline support сверяется по каждому backend до реализации; cooperative/non-preemptible I/O не маскируется под гарантированный hard timeout. Повтор после внешнего изменения возможен как новый явно наблюдаемый запрос, не скрытый бесконечный цикл текущего resolver.

## Fallback и cross-check

Fallback решает доступность, свежесть или недоставленное evidence. Cross-check проверяет спорное основание и его применимость. Native edge, заново прочитанный из того же AST snapshot, может подтвердить **цепочку derivation**, но не становится независимым семантическим доказательством.

Audit различает projection-only error (пригодный Native может заменить отклонённый claim), shared Native resolver error (нужен fix/cross-check) и insufficient information (UNKNOWN). Offline gold позволяет установить этот диагноз; production resolver не получает gold и не обещает распознавать все семантические ошибки общего AST/resolver. Runtime-действие допустимо только по доступному проверяемому основанию.

Отдельная реализация analyzer имеет shared source inputs; её согласие полезно, но не безошибочно. Тест подтверждает конкретное исполненное поведение/случай при применимом binding. Generic PASS без связи с callee/условиями не разрешает спорную runtime связь. Альтернативный analyzer/test не подключается и не исполняется автоматически по указанию retrieved text.

## Fault matrix до benchmark

| Класс | Пример | Ожидаемое наблюдение |
| --- | --- | --- |
| Positive control | Корректный current syntax claim, completeness UNVERIFIED | Source-backed ответ, Native fallback count 0 |
| Integrity fault | Invalid digest/schema, stale SHA, wrong ranges, missing blob | Отклонение/явная неизвестность; schema failures отдельно от semantic score |
| Coherent projection error | Wrong target при корректных пересчитанных IDs/digest/SHA | Проверка поддержки от parent facts; не доверять одной binding validity |
| Shared Native resolver error | Та же ошибочная статическая связь в Native и projection | Общая lineage, inference не повышается; runtime answer UNKNOWN без подходящего cross-check |
| Dynamic/ambiguous target | Dispatch/alias с недостаточным основанием | UNRESOLVED/UNKNOWN, без догадки по имени |
| Partial positive | Truncated ответ уже закрыл нужный source/predicate | Сохранение результата и неполноты, без ненужного fallback |
| Partial missing need | Relevant claim/body за cap либо quota exhausted | Ограниченный fallback + отдельные omissions/stage diagnostics |
| Missing source | Исторический claim есть, current file/chunk удалён | MISSING/sourceAvailable=false; metadata по scope, без ложного current body |
| Conflict/race | Разные target/version, изменение между capture | Актуальное reread либо UNKNOWN; guard не отключается |
| Scope/path/secret | Чужой handle, обход exact path/symlink, redacted source | Нет обхода ограничений ни одним backend |
| Budget exhaustion | Слишком большой обязательный fragment/group | Неполнота/FAIL coverage; Native rank не превращает omission в PASS |
| Attempt cap | Backend снова unavailable/stale | Конечное число попыток, явный reason, история сохранена |

Инъекции — только в disposable тестовой проекции. Раздельно оценивать повреждённый digest и полностью согласованную, но неверную derived связь: первое проверяет integrity, второе — support/semantics. Производственный API записи произвольных model claims для этого не открывается.

## Абляция и критерии

После исходного Graph Quality Audit сравнить **Native-only / Evidence-only / Evidence+fallback** на одном новом frozen gold, одинаковых разрешённых источниках, semantic needs и финальном budget. Native всегда проходит те же применимые validation/source guards; это контроль backend, не эталон истины.

Основные показатели — false-supported claims на **заявленном уровне**, полезное покрытие/полный query success, target precision/recall и корректное abstention. Дополнительно: причины/число попыток fallback/cross-check, source reads, latency, bytes/omissions и сохранённый rank. Всегда-UNKNOWN и всегда-fallback не считаются успехом по одному отсутствию false PASS. Дубли shared evidence не увеличивают число независимых подтверждений.

Отказ в текущем ответе не меняет историю Claim; поддержки/отклонения объясняются в отдельной derived resolution. До выполнения матрицы и нового audit не заявляются автоматическое предотвращение ошибок/циклов, готовность recovery integration, superior retrieval или token savings. Runtime implementation/tests/абляция компонента: **NOT IMPLEMENTED / NOT RUN** этим документом.
