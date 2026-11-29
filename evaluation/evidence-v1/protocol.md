# Evidence Graph v1 offline gate

26 November 2026. Preregistered before evaluation. Core implementation frozen at `eb85e27b6e8e344bf49070dbd2c4061050b65a06`, parent alpha.3. No inference, no embeddings, no runtime/production fixes during this series.

## Design

Authored small corpus: Python and TypeScript functions, a duplicate historical function, explicit requirement targets and one actually executed registered numeric-only public check. The check intentionally does not establish behavior for every input type. This is an evidence/API diagnostic, not a real-project IR generalization claim or coding acceptance benchmark.

Primary comparison: **current Native+Contract+Ledger+Tracker** versus **the same client plus Evidence Graph expansion**. Both have access to identical public sources and APIs. A third **projection-only** arm is diagnostic and is not the primary treatment. Native clients explicitly join the existing contract/ledger/tracker; they do not see gold or construct an Evidence Graph. Projection-only does not silently fall back to native full-text search.

All arms use isolated fresh copies, same model-free config, same registered check, and the same staged external edits/restart/delete. Project IDs and execution IDs differ naturally and are retained as provenance; semantic keys and file SHA are used for grading. The graph is built once while fresh, then intentionally left cached during the mutation stages to test freshness/fallback. Combined mode merges native candidates first, deduplicates by semantic key with CURRENT preferred to stale records, and adds graph candidates within the same bounds. These rules are fixed before held-out assessment.

`queries.json` defines four dev/calibration cases and twelve held-out query/state cases. Gold ranges are authored in `corpus.json`, not derived from the parser under evaluation. Dev and held-out share the small authored corpus and some related stateful tasks: this is a fixed diagnostic split, not an independent population sample. Adapters receive only kind/text/optional path, never required units or expected states. No tuning on held-out or retroactive score changes. Harness faults are retained as invalid attempts; quality failures remain results.

Candidate limit 20; at most 50 claims per projection call, at most one projection call for each of at most three native seeds in combined source search. All replies retain completeness UNVERIFIED and absence NOT_PROVEN. Identical common packing: maximum five records and **4096 UTF-8 bytes** including the envelope; secondary **1536 bytes** uses the same candidate list. Byte counts are not called provider tokens. Whole records only, no slicing code to fit. Raw API response bytes are reported separately. Unknown/unavailable is not an absence or PASS.

Development run is harness calibration. Then scripts/corpus/queries/protocol are committed and their hashes frozen before the first held-out run. Four independent repetitions, fixed order:

1. current → combined → projection
2. projection → combined → current
3. combined → current → projection
4. projection → current → combined

The primary pair leads in each direction twice. Each arm runs in a fresh Node worker and fresh workspace. OS filesystem caching is uncontrolled and reported as a limitation. No shared live trackers or index state. Each worker has an external 180-second deadline; cancellation/driver failure is infrastructure, never an answer-quality PASS.

## Metrics

For each budget and split: query success (all required units with expected scope/freshness), relevant Recall@5/MRR, packed evidence coverage (including exact ranges/SHA for required current source), evidence support precision, false CURRENT, false VERIFIED/satisfaction, unsupported live PASS, and unavailable-original handling. Empty answers do not obtain 100% precision. Controls with no required positive units are scored separately from retrieval recall denominators. Reference-only/missing evidence is not counted as delivered current source.

Per query: latency, real `Workspace.read` calls, instrumented API response bytes, packed bytes, omissions and errors. The `rawBytes` field sums canonical bytes of search results / selected call chunks / graph query / task state, plus projection search and exported snapshot where used. It excludes internal store/binding/ledger reads and source/ledger expansion bodies; a check-only native query has zero instrumented bytes, not zero API cost. This is a partial client instrumentation diagnostic, not total I/O, provider input, or a fair token-cost comparison. Packed bytes are counted in full for every arm. Native index/check setup and graph rebuild are measured separately; whole-worker elapsed and sampled RSS and logical/physical DB sizes are diagnostic. Sampled RSS is not claimed as a measured peak. Results preserve every registered arm, including failures, and both budgets. Raw rows retain independent file/receipt truth for audit.

Calibration history: the first development attempt completed all four cases in each arm. Two harness-only TypeScript issues were corrected (an unused import and narrowing of a receipt freshness string). Before any held-out execution, the scorer was strengthened for receipt scope and live CURRENT authority, and environment/queue/audit metadata was added. A second fresh development attempt validates that final harness. Neither attempt changed the core, fixtures, queries, gold, ranking, packing or retrieval rules. The first attempt remains in the ignored archive and is not pooled into final measurements.

## Gate

Any false verified/current or unsupported PASS blocks promotion. Equal correctness with higher latency does not establish a retrieval advantage. This slice may prove structural integrity/convenience while showing no additional retrieval quality. Automatic recovery, adapter tools and defaults remain unchanged regardless of result. LLM/coding/compaction experiments require a later decision and independent acceptance.

Raw run artifacts stay under `.bench/evidence-offline/<run>/`; committed aggregate results go to `evaluation/evidence-v1/results.json` and `docs/evidence-graph-benchmark.md`. Old evaluations are not overwritten. No external publication is part of this task.
