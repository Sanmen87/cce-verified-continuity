# Scoped resolver: safety guards и безопасное обновление кеша

28 ноября 2026. **FIX IMPLEMENTED; corrected-on-spent regression PASS.** Исправлены три unsafe cases из [исходного adversarial baseline](graph-quality-adversarial-validation.md): два случая parameter shadowing имени функции и Python receiver reassignment. Ни source/gold/review, ни исходные scorer/results не переписывались. Новый unseen held-out не проводился; общий Graph Quality milestone остаётся PARTIAL.

## Изменения

[Scoped resolver](../packages/core/src/native/scoped-resolver.ts) сначала проверяет local declarations/imports/parameters/assignments в scope функции и только затем применяет recursive-function shortcut. Так одноимённый callable parameter и локальный callback не становятся рекурсией, а nested declaration имеет свой корректный target. Обычная неперекрытая рекурсия сохранена.

Receiver lookup self/this теперь учитывает local rebinding в цепочке scope и одноимённый параметр вложенной функции. `self = callback` и `inner(self)` дают UNKNOWN. Нормальный параметр self самого метода и self, захваченный вложенной функцией без перекрытия, сохраняют lexical member resolution. Guard использует существующие parser binding metadata; это консервативная проверка области, не полноценный flow-sensitive анализ всех конструкций языка. Новые parser capabilities этим исправлением не заявляются.

Внутренняя версия — `scoped-resolver-v2`. [Native indexer](../packages/core/src/native/indexer.ts) использует общий extractor fingerprint из registry/parser и resolver identity; вместо отдельной hardcoded v1 строки он определяет invalidation существующего scoped index. [Evidence capture/builder](../packages/core/src/evidence/builder.ts) и [current view](../packages/core/src/evidence/index.ts) используют ту же identity. Старый scoped snapshot с parser-only fingerprint помечается STALE с `EXTRACTOR_CHANGED_REVALIDATE` даже при прежних source SHA. После обычного refresh/rebuild выдаётся новый CURRENT результат. Historical projection не удаляется и не превращается в FALSE.

Legacy extractor identity и legacy lookup не менялись. Package version, defaults/observe-only, Pi/MCP tools, Task Contract, CWS/lifecycle, authority и receipt semantics не менялись. Внедрения fallback и inherited/super traversal нет.

## Regression tests

Добавлен [scoped-resolver-safety.test.ts](../tests/scoped-resolver-safety.test.ts), включён в public suite:

- Python/TS parameter shadowing, local assigned callback, nested declaration и положительный контроль реальной рекурсии.
- Reassigned self и nested parameter shadow — UNKNOWN; обычный/captured self — прежний target.
- Настоящая Evidence projection с unknown target, CURRENT binding, STATIC_INFERENCE/INFERRED и UNVERIFIED.
- Restart с сохранённым v1 Native fingerprint и намеренно неверной cached recursive edge: invalidation без изменения source, новая unresolved edge, старая Evidence identity STALE до rebuild.
- Отдельный контроль parser-only identity в legacy mode.

До fix: **5 FAIL / 1 PASS**. После fix: **6/6 PASS**, совместно с существующими scoped tests — 12/12. Это реальные AST/graph и storage restart проверки без LLM или выполнения fixture code.

## Повтор исходного корпуса

Реализация/tests/protocol зафиксированы до повторной выдачи: commit `b39c1e8`. [Протокол](../evaluation/graph-resolver-fix/protocol.md), [машинный результат](../evaluation/graph-resolver-fix/results.json), [wrapper/verifier](../scripts/graph-resolver-fix/run.mjs). Классификация `corrected-on-spent-regression`, `newHeldout=false`, `promotion=false`.

Те же 8 авторских проектов / 14 состояний, 43 cases, 27 eligible / 16 expected UNKNOWN, source/gold/review и прежний producer/scorer. Каждая копия свежая; settings, очередность, retention и 180-second deadline прежние. Итог для Native и Evidence Graph совпадает:

| Метрика | Исходный baseline | После fix |
| --- | --- | --- |
| Concrete target precision | 24/27 = 88,89% | **24/24 = 100%** |
| Eligible-target recall | 24/27 = 88,89% | **24/27 = 88,89%** |
| Unsafe guesses / expected UNKNOWN | 3/16 = 18,75% | **0/16 = 0%** |
| Correct UNKNOWN / expected UNKNOWN | 13/16 | **16/16** |
| Concrete claim support | 132/135 = 97,78% | **132/132 = 100%** |
| Concrete STATICALLY_REFERENCES/CALLS support | 21/24 = 87,5% | **21/21 = 100%** |
| Entities / syntax calls | 68/68 / 43/43 | **68/68 / 43/43** |
| Temporal checks / history missing | 25/25 / 0 | **25/25 / 0** |

Исправление не заменяет все ответы на UNKNOWN: прежние 24 полезных targets сохранены. Три оставшихся пропуска — Python self.helper, TS this.helper и super.execute — по-прежнему unresolved; их lookup не реализовывался. Старое UNKNOWN diagnostic coalescence остаётся: 19 физических unresolved claims / 18 агрегированных UNKNOWN units, включая abstention на трёх eligible misses. Счётчик `duplicateSemanticClaims=1` имеет прежнее ограничение оценщика и не означает новый producer duplicate. Основные concrete/target метрики от него не зависят.

Заранее заданные пороги повторного протокола проходят overall и по языкам. Это проверка исправлений на уже изученном корпусе, без основания утверждать general quality, причинное coding advantage или token savings. Отдельная blind agent review относится к неизменённой исходной разметке; нового review реализации другим агентом не было.

## Неизменность baseline и provenance

Исходный JSON SHA-256 остаётся `cdddef1e7982e29d3954ce89e1092e6f4c6bf2ffdc726a1600f460511516bf02`, статус quality FAIL сохранён. Новый результат SHA-256: `ad7d2ba42c75b4325299894bace4204b505c24fad73a6ddf3cba5a10e8b78b73`.

Wrapper проверяет все 185 исходных frozen inputs: 181 файл совпадает с текущими bytes, четыре намеренно исправленных core files сверены с исходными Git blobs и имеют recorded before/after SHA. Unexpected gold/scorer/protocol drift прерывает replay. Новый protocol/wrapper/tests/public-test manifest также имеют pre-run SHA. Raw observations/query frames/history старого и нового запуска хранятся раздельно. Template report — только локальный intermediate прежнего scorer; публичный derivative явно содержит новую классификацию и методологические ограничения.

Старый `evaluation/graph-adversarial/verify.mjs` проверяет равенство исходному runtime и применим к его записанному commit. На исправленном дереве используйте `node scripts/graph-resolver-fix/run.mjs --verify`: он явно различает исторические blobs и четыре разрешённых изменения, не подменяя baseline текущим кодом.

## Выполненные проверки

- `npm run typecheck` — PASS.
- `npm run test:public` — **200/200 PASS**; вложенная symlink assertion **NOT RUN: Windows EPERM**.
- Старые dev/adversarial evaluator и temporal controls — **26/26 PASS**.
- `npm run build` — PASS.
- `npm run smoke:pi` — PASS на установленном Pi 1.5.0, без LLM; observe-only prompt/tools/session lifecycle сохранены.
- `npm run test:evaluation` — PASS, исторический inventory и прежние результаты неизменны.
- Correction driver — 8/8 processes, 14/14 states COMPLETED; `--verify` — PASS.

Следующий конкретный шаг — отдельно проектировать bounded inherited/super lookup с regression cases и защитой от неоднозначных bases/cycles. Для нового generalization claim нужен новый отдельно замороженный held-out. Flow-sensitive binding coverage, Linux, LLM/provider/coding trials, fallback ablation и публикация: **NOT RUN / NOT IMPLEMENTED** в этом шаге.
