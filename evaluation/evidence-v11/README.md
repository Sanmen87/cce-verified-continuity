# Evidence Graph v1.1 reproducibility

[Protocol](protocol.md), [API](../../docs/evidence-graph-v11.md), [validation/analysis](../../docs/evidence-graph-v11-validation.md), [results](results.json), [post-run packing audit](packing-diagnostic.json).

From a clean checkout of the corrected experimental commit, with Node >=22.19, Git and rg available:

```sh
npm ci
npm run typecheck
npm test
node --experimental-strip-types --test scripts/evidence-v11/adapters.test.ts scripts/evidence-v11/budget.test.ts scripts/evidence-benchmark/scoring.test.ts
npm run build
npm run smoke:pi
node --experimental-strip-types scripts/evidence-v11/run.ts --prepare
node --experimental-strip-types scripts/evidence-v11/run.ts --dev
node --experimental-strip-types scripts/evidence-v11/run.ts --freeze
node --experimental-strip-types scripts/evidence-v11/run.ts --regression
node --experimental-strip-types scripts/evidence-v11/run.ts --pressure-heldout
node --experimental-strip-types scripts/evidence-v11/report.ts
```

No model, LM Studio, embeddings, Docker or network access is needed after dependency installation. Checks execute only the authored registered numeric fixture. This harness is not a sandbox for arbitrary agent commands.

Each prepare creates a fresh ignored `.bench/evidence-v11/<run>/` and pointer `.bench/evidence-v11-latest.json`. Queue status is in `queue-regression.json` / `queue-pressure.json`; each child saves `progress.json`, `execution.json` and a separate `result.json`. The external limit is 180 seconds per child. COMPLETED means worker completion, not answer-quality PASS. A failed child is an explicit infrastructure error and is retained.

The old 12 cases are regression/performance only; the new 8 cases contain actual context pressure. Four fresh repetitions do not create independent query populations. 4096/1536 are UTF-8 byte budgets, with whole records and a common five-record maximum. Partial mandatory coverage fails even with valid individual sources. Provider tokens and coding acceptance are outside this run.

The recorded study preserved an initial pressure fixture schema error with zero quality queries, corrected the parent contract quote, committed/froze again, then evaluated pressure. Its completed regression results were reused after exact runtime/input hash comparison; see `regressionReuse` and `preservedPriorInfrastructureErrors` in JSON. The optional `--reuse-regression <archived-run>` exists for that audited recovery, copies only result/execution records, and requires matching runtime inputs plus the specific preserved zero-query schema failure. A normal fresh reproduction uses the two ordinary series above.

The report re-grades saved records against independent file/receipt truth, validates frozen package/input hashes and records SHA of raw artifacts. It writes a local `results.json`; retained raw archives allow separate inspection of every attempt. The post-run packing audit changes neither evaluated routing nor scores and performs no oracle reordering. Exact source-aware success counts may vary with workspace scope: opaque claim-ID order can change which whole records fit. This is a diagnosed limitation, not model/backend variance.

Linux and real LLM runs of v1.1 are **NOT RUN**. Historical v1 results remain in `evaluation/evidence-v1/` and are not overwritten by this harness.
