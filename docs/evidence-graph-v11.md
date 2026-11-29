# Evidence Graph v1.1 — bounded metadata and request-scoped reads

26 ноября 2026. Исследовательская ветка `feat/evidence-graph-v1`; package version остаётся alpha.3. [Предыдущий gate](evidence-graph-benchmark.md), [новый протокол](../evaluation/evidence-v11/protocol.md).

## API

```ts
const graph = EvidenceGraph.open(engine, {experimental: true})!;
const result = await graph.search({
  text: 'acceptInbound', predicate: 'DECLARES_FUNCTION',
  includeEvidence: 'source', maxBytes: 32768,
});
// result.evidence: historical metadata for returned claims.
// result.sourceBodies: whole current source spans that fit the total byte cap.
// evidenceOmitted/bodyOmitted are independent of the omitted claim count.
if (result.binding) {
  const ids = result.claims.flatMap(c => c.evidenceIds).slice(0, 128);
  const metadata = await graph.getEvidence(ids, {
    binding: result.binding, maxBytes: 8192,
  });
  // metadata.historical === true; metadata.trusted === false.
}
```

`includeEvidence` отсутствует — выдаются только claims; `metadata` включает metadata, `source` также включает целые current source bodies. Общий cap 2–64 KiB распространяется на весь ответ, не отдельно на каждую секцию. Metadata/body omission выставляет `truncated=true`, `stopReason=bytes`. `omitted` и cursor относятся к claims; недоставленные metadata/body нужно получить отдельным bounded lookup/expand или повтором с большим cap. Никакие source bodies не обрезаются. Fresh metadata claim не означает, что его body поместился; отсутствие body не является полным покрытием контракта.

`getEvidence(ids, {maxBytes?, binding?})` принимает до 128 IDs, удаляет дубли, проверяет scope/snapshot/Native generation и возвращает bounded `entries`, `omitted`, `truncated`. Неизвестный ID даёт `evidence:null`, но отсутствие остаётся `NOT_PROVEN`. При другом head/index/scope старый binding отклоняется. Если binding не задан, возвращается metadata текущего head с новым binding. Физическое изменение файла без обновления индекса не обязано менять generation: **metadata всегда историческая**, не несёт CURRENT или verification authority. Для свежего source нужны search/expand guards.

Metadata разрешается по ID map валидированного snapshot. SQLite по-прежнему хранит один bounded payload; новый persistent index/store не добавлен. На неизменном raw payload повторно не выполняются полная schema/digest проверка и построение Map. Изменение payload сразу инвалидирует этот cache и проходит прежнюю валидацию. Чтение blob из SQLite/сравнение raw string всё ещё имеет стоимость; API не обещает O(1) disk I/O. Возвращаемые значения клонируются, чтобы caller не изменил внутреннее состояние.

## Read context и границы свежести

Один search использует общий read context для claims, metadata и bodies. Он включает разрешённый inventory, SHA/тексты, Git binding, Ledger prefix, contract digest, extractor fingerprint и index generation. Убрана рекурсия `capture → Native files → refresh → capture reads`. Native refresh остаётся явной операцией и используется существующим Native FTS перед seed search.

**Финальная повторная capture сохранена.** Это два наблюдения диска вокруг одной операции, а не обещание единственного чтения или атомарного filesystem snapshot. Между ними выбранный chunk дополнительно проходит `Native index.fresh`; повторяющиеся ссылки на один chunk разделяют одну такую проверку в рамках операции. Сохраняются SHA/ranges/parser/algorithm, dependency snapshot, secret/path/symlink, Ledger original и scope guards. Изменение правил extractor делает cached claims STALE. Внешняя правка во время выдачи, смена projection head/scope/generation не получают CURRENT ответ.

Тексты ограничены 128 MiB на capture и живут только в операции; общий inventory — до 20000 путей. Binary/unreadable/secret/over-limit files исключаются так же, как в Native binding, чтобы не инвалидировать правильные receipts только из-за изменения способа сбора состояния. Таймеры остаются cooperative, не hard cancellation уже выполняемого I/O. Кратковременная ABA-правка между наблюдениями не обнаруживается гарантированно, как и раньше; filesystem lock не вводился.

## Native seeds и MISSING

`search({nativeIds})` принимает до 20 Native symbol IDs и объединяет соответствующие subject/object claims с обычными text matches в рамках predicate. IDs фиксируются в cursor query hash. Пустой список без text даёт пустой результат. FTS остаётся существующим Native FTS; сам Evidence Graph не создаёт второй текстовый индекс. Новая source-aware benchmark ветвь явно выбирает FTS seeds. Combined расширяет до трёх seeds в одной операции вместо нескольких search/expand.

При удалении исходника cached claim и SOURCE_SPAN metadata сохраняются с `MISSING`, без source body. Нормализатор v1.1 использует сохранённую entity identity, когда Native chunk уже отсутствует, и возвращает `sourceAvailable:false`. Он не создаёт живой chunk или подтверждённую реализацию из исторической записи. Check/receipt references остаются историей; только действующий Tracker предоставляет live status.

## Граница изменения

Pi 1.5.0 API и adapter tools не менялись; observe-only остаётся default. Нет нового хранилища, FTS, embeddings, mini-LLM, incremental rebuild, Policy Engine или автоматического включения Evidence Graph в recovery. Старые benchmark files сохраняются. Старые двенадцать случаев теперь regression/performance; новый восьмислучайный корпус проверяет реальный byte pressure. Это отдельно от lifecycle MANDATORY-упаковки, provider tokens и независимого coding acceptance.
