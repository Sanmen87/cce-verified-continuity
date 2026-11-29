# Scoped Semantic Facts v1 — Gate B regression

Дата: 2026-11-29. Ветка feat/evidence-graph-v1, без package release, LLM, fallback, новых языков и изменения lifecycle.

Gate A уже выполнен в scoped resolver v4: 7 unsafe → 0 на 44 spent cases, recall 20/23; первый spent corpus 27/27. Этот slice — Gate B, AST-derived callable declaration facts и осторожное увеличение покрытия. Новый resolver semantic identity — scoped-resolver-v5, parser component callable-facts-v1; исторические v3/v4 fingerprints не переиспользуются.

Проверяемый контракт парсера: CallableDeclarationFact — вид callable (function/instance/static/class/getter/setter/constructor/unknown), implementation/declaration-only, public/protected/private/unspecified и AST overload-signature flag. Facts не являются доказательством runtime dispatch/правильности программы. CCE storage/graph schema, Claim authority и INFERRED/UNVERIFIED не меняются.

Ожидаемый Gate B: 3 TS public/protected targets восстановлены (23/23 на 44 cases), 2 declaration-only overload signatures извлечены (108/108 entities), unsafe guesses=0, support precision=1, прежние положительные/отрицательные и 33/33 temporal checks сохранены. На первом spent корпусе: 27/27 eligible, 16/16 UNKNOWN, 0 unsafe, 25/25 temporal. Несколько implementation bodies, несовместимые signature groups, body-less declarations, type-only values, inherited private/static/accessor и неизвестный receiver не получают concrete implementation. Overload-group selection не подменяет разрешение dynamic dispatch.

Порядок: RED regression на v4 → implementation → unit/integration/typecheck/build → commit/freeze → два sequential replay в свежих рабочих папках. Producer worker, corpus/gold/review, semantic evaluator, primary target scorer и temporal oracle неизменны. Все 6 исторических JSON и их Git input blobs аудируются; текущие допустимые differences перечислены явно. Новые report/protocol/wrapper files получают собственный hash freeze. Raw .bench не публикуется.

Основной semantic regression gate требует указанного target/entity coverage, отсутствия unsafe/unsupported claims, завершения всех states и temporal checks. Исходный quality gate thresholds также вычисляется без изменений, включая per-language recall. Любой новый FP/FN/ошибка сохраняется, gold не исправляется под outputs.

Повтор — corrected-on-spent-regression, не новое unseen подтверждение. Gate C NOT RUN: новый author-aware corpus с независимым blind gold review/freeze нужен отдельно после фиксации producer. Полный span/scope/point-aware Binding Model v2 не реализуется этим slice; текущие parameter/local name arrays сохраняются и не объявляются полноценным анализом доступности binding в точке вызова.

Команды после commit:

```sh
node --experimental-strip-types scripts/graph-semantic-facts/run.ts --prepare
node --experimental-strip-types scripts/graph-semantic-facts/run.ts --run
node --experimental-strip-types scripts/graph-semantic-facts/run.ts --report
node --experimental-strip-types scripts/graph-semantic-facts/run.ts --verify
# Для первого spent corpus добавить --previous ко всем командам.
```

Результаты: results.json и previous-corpus-results.json в этом каталоге; прежние артефакты не заменяются.
