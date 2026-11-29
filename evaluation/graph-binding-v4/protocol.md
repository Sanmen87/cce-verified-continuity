# Scoped Resolver v4 — AST binding safety regression

Дата фиксации: 2026-11-29. Только experimental branch, без LLM, fallback и публикации.

Изменение: AST binding names для tuple/array/object/rest/default patterns и loop targets; запрет неявного instance receiver в static/decorated context и вызова результата property/accessor как getter; type-only imports/re-exports не предоставляют value targets. Scoped parser suffixes v2 и resolver v4 инвалидируют старые derived facts без изменения исходного SHA. Legacy adapter representation не меняется.

Сначала regression tests (RED на v3), затем fix и проверки. Два прежних корпуса — **spent**. Новая индексация в независимых чистых рабочих папках, тот же замороженный worker, gold, scoreTargets, semantic evaluator и temporal oracle. В новой серии используется неизменный diagnostic-v2 evaluator; его UNKNOWN key не изменяет concrete metrics. Старые first-observation FAIL и все предыдущие результаты сохраняются с проверкой SHA/Git blobs. Корпус, разметка и thresholds не редактируются.

Основной safety gate: завершены все states, concrete precision/support=1, unsafe guesses=0, отсутствие потери ранее корректных eligible targets, все temporal checks проходят без потери history. Полный прежний quality gate считается отдельно, включая per-language recall >=0.8. Три известные modifier misses и две overload entity misses не исправляются этим safety slice; ожидается PARTIAL milestone, даже при успешном safety gate.

Сохранять per-case predictions/claims, группы novel/control/temporal (только исходное разбиение второй серии), execution status, parser diagnostics/skips, source/protocol/scorer/runtime hashes и временные переходы. Устаревшие отношения получают STALE, UNKNOWN не превращается в отрицание исторического claim. Проверка SHA не является semantic/runtime oracle.

Команды после commit:

```sh
node --experimental-strip-types scripts/graph-binding-v4/run.ts --prepare
node --experimental-strip-types scripts/graph-binding-v4/run.ts --run
node --experimental-strip-types scripts/graph-binding-v4/run.ts --report
node --experimental-strip-types scripts/graph-binding-v4/run.ts --verify
# Для первого, также spent, корпуса: добавить --previous к каждой команде.
```

Результаты: results.json (44 cases) и previous-corpus-results.json (43 cases). Raw artifacts остаются в .bench; опубликованные исторические inventory и результаты не заменяются. Повторная оценка — corrected-on-spent regression, не unseen confirmation и не coding acceptance.
