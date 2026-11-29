# Evidence Graph v1 — experimental vertical slice

26 ноября 2026. Ветка `feat/evidence-graph-v1` от опубликованного тега `v0.1.0-alpha.3`, commit `dc70d75b003f70e7ddddb0a6c32b2d68c3a0e05d`. Это отдельная исследовательская ветка; npm и release version остаются alpha.3.

## Назначение

Связать структурные наблюдения Native Index, явные requirement targets и историю approved checks в пересоздаваемую проекцию с provenance. Утверждение не приобретает верификационных полномочий от наличия рядом receipt.

Ядро не требует Pi, Codex, LM Studio, Graphiti, Joern, Neo4j, embeddings или дополнительную LLM. Не добавлены внешние зависимости. Существующие Native Graph, Ledger и TaskCoverageTracker остаются источниками данных/полномочий. Нет нового event store, произвольного SQL/Cypher API, свободных model claims или выполнения команд из retrieved content.

## Opt-in и API

```ts
import {ContextEngine, EvidenceGraph} from '@sanmen87/core';

const engine = await ContextEngine.open(projectRoot, {
  config: {retrieval: {backend: 'hybrid-native'}, hybrid: {enableVector: false}},
});
const graph = EvidenceGraph.open(engine, {experimental: true})!;
await graph.rebuild();
const page = await graph.search({text: 'calculateInvoice', limit: 10, maxBytes: 32768});
// SOURCE_SPAN expansion re-reads current source and verifies its SHA and AST binding.
const body = page.claims[0]?.evidenceIds[0];
if (body) await graph.expand(body, 8192);
engine.close();
```

Contract/check claims требуют существующих host-configured `taskContract`, quality tracker и lifecycle Ledger. Graph не включает их автоматически. Approved checks запускаются только существующим зарегистрированным verifier API; сам граф ничего не исполняет. Обычное открытие CCE не открывает проекцию. `experimental: false` возвращает `null` до создания таблиц. Новый ключ в сохранённый CCE config не добавлен: opt-in первого среза — явный host API.

Методы:

| Метод | Результат |
| --- | --- |
| `rebuild({signal?})` | Пересборка из актуального Native Index и согласованных входов; атомарная публикация snapshot |
| `search({text?, predicate?, limit?, maxBytes?, cursor?})` | Типизированные claims, freshness, related checks, scope, coverage и pagination |
| `expand(evidenceId, maxBytes?)` | Актуальный source span, исторический Ledger original либо reference metadata; `trusted:false` |
| `exportSnapshot()` | Каноническое семантическое состояние и его digest; без live verification authority |
| `timeline(logicalId)` | Только сохранённые версии derived snapshots; не обещает восстановление утраченной истории |

Automatic recovery, CWS, compaction hooks, Pi/MCP tools и default observe-only не используют новый API. Подключение к агенту и изменение model-visible recovery требуют отдельного решения и проверки.

## Данные и смысл

Первый срез работает с Python, TypeScript/JavaScript/TSX AST. Он повторно использует `CodeChunk` и `GraphEdge`, не создаёт второй граф вызовов.

Predicates: `DECLARES_FUNCTION`, `DECLARES_TYPE`, `CONTAINS_CALL`, `STATICALLY_REFERENCES`, `REQUIREMENT_TARGETS`, `CHECK_EXECUTION_RECORDED`.

`CONTAINS_CALL` означает наличие синтаксического вызова в chunk. `REQUIREMENT_TARGETS` означает явную связь из `ContextNeed`, а не реализацию требования. `CHECK_EXECUTION_RECORDED` означает наличие исходной записи о проверке, а не новую доверенную проверку. `VALIDATES_QUANTITY`, `SATISFIES_REQUIREMENT`, data-flow и conditions extractor в этот срез не входят.

Evidence types: `SOURCE_SPAN`, `STATIC_RELATION`, `TASK_CONTRACT_REF`, `LEDGER_EVENT_REF`, `CHECK_RECEIPT_REF`. В references нет дублирующих raw source/test logs. Source/contract text с потенциальным секретом исключается с diagnostics. Полученный код и текст Ledger остаются недоверенными данными.

Все claims сохраняют `verification: UNVERIFIED`. В query добавляются независимые `freshness`, `relatedChecks` и `requirementSatisfaction: UNKNOWN`. Structural claim не получает PASS из соседней проверки. Только существующий живой Tracker может предоставить текущий approved receipt; допускаются лишь receipts из соответствующего session/branch Ledger scope и контрактного mapping.

После restart refs остаются историей. Ни их JSON, ни совпадающий digest, ни Graph snapshot не восстанавливают runtime capability verifier. Изменение binding делает прежний receipt stale; исходный результат не переписывается в FAIL. Имена и алгоритмы fingerprint подтверждают происхождение, не семантическую истинность.

## Identity, snapshot и история

- Code entity ID связан с project/native symbol identity; requirements/checks дополнительно scoped по session/branch.
- Claim имеет логический ID и content-addressed ID версии. Код меняется — версия меняется; логическая функция в том же пути/имени сохраняется. Rename создаёт новую сущность, без автоматического `SAME_AS`.
- Семантический snapshot включает corpus SHA, contract digest, Ledger prefix digest/cutoff и parser/rule versions. Clock, SQLite row IDs, случайный indexIdentity и счётчик indexGeneration не входят в semantic digest. Для выдачи/cursors generation остаётся частью live watermark.
- Перед/после index refresh и построения проверяются входы. Race/abort/quota не публикуют новый head; запись snapshots/head происходит в одной SQLite transaction.
- Source span требует актуального SHA, chunk hash, ranges и parser versions. Изменившаяся dependency делает derived static relation stale/revalidation candidate даже при неизменном source caller. Это консервативная потеря актуальности предположения, не утверждение о ложности связи.
- Полная история исходников не архивируется. Удаление derived tables и rebuild восстанавливает текущую проекцию только из доступных входов. Старые версии доступны лишь пока сохранены derived snapshots и необходимые originals; отсутствующий blob отражается как UNKNOWN/incomplete. Digest source snapshot не является архивом.

Полнота всегда `UNVERIFIED`; пустой bounded результат не доказывает отсутствие связи или ошибки. Parser diagnostics, пропуски и лимиты записываются в coverage. `UNAVAILABLE` не превращается в «связей нет».

## Хранение и ограничения первого среза

Таблицы `evidence_v1_snapshots`/`evidence_v1_heads` размещаются в существующем `hybrid.db` только после opt-in. В них производные данные; никакие receipts/contract originals не переносятся в новый source of truth. Schema/IDs проверяются при чтении. Semantic digest — контроль целостности и повторяемости, не криптографическая аутентификация содержимого workspace.

Defaults: максимум 2 000 claims, 4 000 входных chunks и 4 000 static edges; 2 MiB semantic snapshot, четыре retained snapshots на scope, 16 scopes и 32 MiB суммарного логического projection payload. Это **не физическая disk quota** всего Native DB/WAL. Existing Native Index имеет собственные corpus/deadline limits. `maxWorkMs=30000` — cooperative budget projection, проверяемый между этапами; уже начатый Native Index refresh не прерывается принудительно этим таймером. Отмена не считается мгновенным hard kill I/O.

Search: до 50 claims, 2–64 KiB полного ответа, generation/query/scope-bound cursor. При отсутствии прогресса из-за размера cursor не возвращается; нужен больший budget. Expand: до 64 KiB, без молчаливой обрезки originals. Общий graph traversal, ranking/RRF, temporal range queries, durable provider adapters и model proposals — вне первого среза.

Проверка freshness сейчас читает project binding и source evidence; её latency может быть выше обычного поиска. Это ограничение исследовательского API, а не заявленное ускорение retrieval. Дальнейшая оптимизация требует benchmark без ослабления guards.

## Проверяемый сценарий и следующий gate

Authored fixture содержит quantity check, допускающий строку. Реальная approved public check проверяет числовой случай и проходит. Граф сообщает AST/source evidence и отдельный fresh public PASS, но `requirementSatisfaction` остаётся UNKNOWN. Правка делает старое evidence stale; restart не возвращает trusted PASS.

Regression покрывает deterministic disposable rebuild, version/rename/delete, dependency invalidation, stale receipt, исчезнувшие originals, schema/authority tampering, scopes/cursors, byte/claim quotas, symlink/path isolation, inert source instructions, input race/abort и отсутствие изменений при off.

Первый offline retrieval/evidence gate [завершён](evidence-graph-benchmark.md): current и combined — 48/48, projection-only — 32/48 по четырём повторениям двенадцати авторских query/state случаев. Combined не улучшил правильность и увеличил latency; подключение к recovery по этому результату не рекомендовано. Следующий gate — bounded evidence metadata/missing diagnostics и уменьшение повторной работы без ослабления freshness guards, затем новый набор с реальным давлением бюджета. Coding gate позже: Pi-only / текущий CCE / CCE+Evidence Graph, одинаковая модель и независимый acceptance. Ни token savings, ни улучшение coding, ни устранение reasoning loops пока не заявляются.
