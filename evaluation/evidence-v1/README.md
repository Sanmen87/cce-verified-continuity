# Evidence Graph offline benchmark

Preregistered 26 November 2026. See [protocol](protocol.md), [queries and gold keys](queries.json), [authored corpus and gold ranges](corpus.json), and [analysis](../../docs/evidence-graph-benchmark.md).

Run from a clean checkout of the frozen benchmark commit with Node >=22.19 and Git available:

```sh
npm ci
npm run typecheck
node --experimental-strip-types --test scripts/evidence-benchmark/scoring.test.ts
node --experimental-strip-types scripts/evidence-benchmark/run.ts --prepare
node --experimental-strip-types scripts/evidence-benchmark/run.ts --dev
node --experimental-strip-types scripts/evidence-benchmark/run.ts --freeze
node --experimental-strip-types scripts/evidence-benchmark/run.ts --heldout
node --experimental-strip-types scripts/evidence-benchmark/report.ts
```

No LM Studio, model, embeddings service, Docker or network access is required after dependency installation. The sole executed check is the authored numeric fixture under a fresh benchmark workspace; retrieved code/checkpoint content never supplies commands. This model-free harness is not an OS sandbox for arbitrary agent execution.

Each prepare creates a new ignored `.bench/evidence-offline/<run>/` and updates `.bench/evidence-offline-latest.json`. Do not reuse a completed arm's directory. Dev calibration and held-out data are separate; freeze refuses uncommitted evaluated inputs and records the benchmark commit and hashes before held-out. A worker's `COMPLETED` means the harness finished, not that all answers passed.

Follow `queue.json` and per-arm `progress.json`/`execution.json` in that run directory. The held-out driver stops and writes `INFRASTRUCTURE_ERROR` if a child fails or exceeds 180 seconds. Each arm is a fresh process/workspace with independent index, Ledger and Tracker. The four orders are fixed in the protocol. Do not change inputs or ranking during evaluation.

The report re-grades every stored answer against its saved independent file/receipt truth, verifies frozen inputs, validates row counts/budgets and writes `results.json`. It keeps SHA-256 of every raw result/execution file without copying local paths or private runtime logs into Git. Raw query rows include packed answers and truth for local audit. Aggregate results and fixtures suffice to rerun the authored diagnostic; raw archives are retained locally and are not included in the package.

There are twelve distinct held-out query/state cases per arm, repeated four times. Both byte budgets reuse each retrieval's candidate list, reads and latency: **144 query operations, 288 packing assessments**, not 288 independent requests. Relevant Recall/MRR and evidence support precision differ from current-source coverage and must be read together. A correct missing/unknown result does not supply source code or prove absence.

The committed run is Windows-only. Linux execution of this new benchmark is **NOT RUN**. Core cross-platform claims, provider-token efficiency, model adoption and coding/compaction outcomes are outside this experiment.
