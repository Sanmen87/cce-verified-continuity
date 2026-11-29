# Evidence Graph v1.1 preregistration

26 November 2026. Separate local research branch, no release/version/default/recovery changes. Model-free engineering gate. Historical v1 results and harness remain intact.

Treatment: bounded generation/scope-bound metadata; request-scoped snapshot plus final full capture race guard; inline metadata/current source bodies under the complete response byte cap; at most three Native seed IDs expanded in one graph operation; MISSING normalization independent of live chunks. No cross-request source cache. Immutable snapshot metadata has a validated raw-payload cache and ID map; no cache entry grants verification. Public check bindings retain Native's exclusion of binary/unreadable/secret sources. Metadata is explicitly historical; its generation token is not a disk-freshness or verifier capability.

P1 source-aware arm reuses Native FTS seeds, with no new full-text index/embeddings. A label-only projection arm remains separate. Raw projection responses are archived, and authority fields pass through normalization. Initial unit regressions detected/fixed a binding mismatch on excluded binary input before benchmark freeze. No performance tuning or grade changes after freeze.

## Series

1. Old 12 v1 cases: **regression/performance only**, four fresh repetitions of current/combined/projection. Order: C→B→P, P→B→C, B→C→P, P→C→B. Compare historical Windows p50/p95/reads cautiously; historical OS/backend state is uncontrolled. No claim of new held-out accuracy on these cases.
2. Eight new authored fresh warehouse cases in pressure-corpus/pressure-queries.json: first evaluation only after freeze, four fresh repetitions. Order C→B→P→S, S→P→B→C, B→C→S→P, P→S→C→B, where S is source-aware. Seed data are hidden from adapters except public query fields, just as gold is hidden. Source ranges are authored, not extracted from the tested parser. This is a small authored held-out diagnostic, not an external population sample.

All workers run in isolated fresh Node/workspace/index/Ledger/Tracker instances, 180-second external watchdog, no LLM. The same registered approved numeric-only check is actually executed for all arms. It establishes only its own numeric result, not semantic requirement satisfaction. Source access, five-record cap and whole-record budgets of 4096/1536 UTF-8 bytes are identical. Both packing assessments reuse candidates and latency. No truncation of source bodies to fit. Worker completion is separate from answer success.

The new corpus contains a 37-line routing definition and a four-definition explicit contract. A preflight unit test must confirm that the large definition fits 4096 but not 1536 and that the full mandatory group exceeds either budget even without receipt overhead. Missing required evidence must remain a failed/incomplete coverage result with explicit omitted counts and UNVERIFIED completeness. This is context/evidence pressure, not a test of lifecycle mandatory recovery or provider token capacity.

Metrics: exact source/SHA/ranges and expected freshness/status, all-required query success, supported coverage, relevant Recall@5/MRR, delivered support precision, false CURRENT/authority/live PASS, body/metadata/packed omissions, unavailable originals, actual Workspace.read count, p50/p95, setup/build/worker cost, partial instrumented API bytes and full packed bytes. Raw projection authority/scoped receipt checks are assessed separately from normalized records. Empty support precision stays null. Correct absence control preserves NOT_PROVEN. Reads and timings exclude grader work.

## Freeze and acceptance

Run old dev cases to calibrate the harness, then commit and freeze all package/input hashes before either measurement series. The new corpus receives no evaluation before freeze. Preserve infrastructure failures; don't repair quality failures on the held-out set. Historical results are read-only. New artifacts use `.bench/evidence-v11/<run>/` and evaluation/evidence-v11/results.json, with a separate docs/evidence-graph-v11-validation.md report.

P0 gate: old current/combined retain 12/12 per repetition, projection H11 returns MISSING/sourceAvailable=false with historical metadata, no false CURRENT/PASS/authority, combined reads and p50/p95 fall relative to v1 without weakened guards. Lower latency alone is not proof of retrieval/coding advantage. Pressure gate: observed omissions on both budgets, correct failure of unsatisfied mandatory coverage and no false verification. Do not reward smaller payloads caused by missing evidence. Shared source availability and unchanged quality are prerequisites to interpreting cost.

No incremental rebuild, Graphiti, Joern, mini-LLM, new Policy Engine, cloud source transmission or automatic recovery integration. Linux/LLM/provider tokens/coding acceptance are NOT RUN. If useful retrieval gain is absent, investigate corpus difficulty, client routing, bounded representation and claim expressiveness; one small negative set cannot identify the sole cause.

## Infrastructure amendment before pressure assessment

The first frozen run at `7b0e721` completed all 12 regression workers. Its first pressure worker was rejected by Task Contract schema validation before any query/index/check: the authored clause was not a verbatim substring of parent contract text. Preserve this invalid attempt with **zero quality queries**. Fix only the parent contract sentence to quote that clause and add schema validation to budget preflight. Source files, queries, gold, runtime core/adapters/worker and packing remain unchanged.

Before evaluating pressure, create a new committed freeze. Reuse the already completed regression results only after proving exact SHA equality of all runtime/old-corpus inputs across freezes; copy result/execution JSON only, never a live engine/workspace. Archive the source freeze, source failed pressure queue and reuse manifest. Explicit exceptions are pressure fixture parent text, its authoring/preflight files, this amendment, and driver/report provenance handling. Report the preserved invalid attempt separately; do not pool it into quality denominators or hide it as a PASS. Default reproduction on the corrected commit needs no reuse: both series can run fresh.
