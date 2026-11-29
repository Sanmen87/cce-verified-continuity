# Native rank preservation regression

28 November 2026. [Protocol](protocol.md), [validation](../../docs/evidence-rank-validation.md), [machine results](results.json). All datasets are spent regression; there is no new held-out or coding-quality claim.

From a clean experimental checkout with Node >=22.19, Git and rg:

```sh
npm ci
npm run typecheck
npm test
node --experimental-strip-types --test scripts/evidence-rank/rank.test.ts scripts/evidence-v11/adapters.test.ts scripts/evidence-v11/budget.test.ts scripts/evidence-benchmark/scoring.test.ts
npm run build
npm run smoke:pi
node --experimental-strip-types scripts/evidence-rank/run.ts --prepare
node --experimental-strip-types scripts/evidence-rank/run.ts --dev
node --experimental-strip-types scripts/evidence-rank/run.ts --freeze
node --experimental-strip-types scripts/evidence-rank/run.ts --run
node --experimental-strip-types scripts/evidence-rank/report.ts
```

After dependency installation no model, LM Studio, embeddings service, Docker or network is required. The sole approved execution is the authored numeric check. This is trusted model-free harness code, not an OS sandbox for arbitrary agents.

Fresh run artifacts live under `.bench/evidence-rank/<run>/`; `.bench/evidence-rank-latest.json` points to the latest run. `queue.json`, per-worker `progress.json` and `execution.json` show progress/faults. Each worker has a 180-second deadline. COMPLETED means process completion, separately from query success. Frozen inputs and all attempts are retained; previous v1/v1.1 results and raw archives are not overwritten.

The client changes only order of returned claims before normalization/packing, using actual Native symbol IDs. Raw graph ID/cursor order and source/authority fields remain intact. Unseeded/same-rank claims retain their raw order. It does not reconstruct claims or bodies omitted by an upstream byte/page cap. No-seed requirement-group priority is unchanged.

The adverse-order test pairs the frozen v1.1 reference and corrected client on identical payloads in four independent scopes. It forces the relevant large source last without changing evidence and checks delivery at 4096 bytes, explicit omission at 1536, immutable raw responses/proofs and stale handling. The ordinary fresh-copy series then evaluates natural graph order with four repetitions of the same old corpora.

Workers archive actual `nativeSeedIds` and pre-pack `candidates`, as well as raw projection replies, packed records and independent file/receipt truth. The report replays packing exactly, re-grades every response, checks raw ID order and source/authority, and audits Native rank monotonicity. The seed trace is not inserted into packed context. Byte budgets are UTF-8 payload limits, not provider tokens; both budgets reuse one retrieval's candidates/latency.

Source-aware retrieval remains experimental. Complete query success is primary: partial mandatory coverage and a smaller incomplete payload are not wins. Fresh copies may still change no-seed group ordering and partial coverage. Filesystem cache is uncontrolled; historical timing comparisons are descriptive. Linux, real LLM/provider tokens, lifecycle/coding acceptance and release publication are NOT RUN.
