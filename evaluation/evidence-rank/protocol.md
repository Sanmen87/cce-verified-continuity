# Native seed rank preservation — regression protocol

28 November 2026. Branch feat/evidence-graph-v1, parent 0dc9690. This is a client-side ordering fix; Core/Pi APIs, cursor ordering, source/verification guards, byte caps, five-record limit and all old gold/fixtures/grades remain unchanged. Historical v1/v1.1 scripts and results are immutable.

The new client copies the bounded raw claims array and orders it by first occurrence of subject/object Native symbol IDs in the actual Native seed list. Duplicate seeds have one rank; unmatched claims and same-rank ties retain raw order. It never uses gold, inferred function names, source length, freshness promotion or an oracle priority. Raw replies stay untouched. Candidate order, native seed IDs and full normalized candidates are archived outside the model-visible packed payload for deterministic replay.

Before fix, a deterministic adverse-order regression reproduces the missed relevant definition on four fresh workspace scopes. After fix the same forced raw order must deliver it in 4096 bytes. The 1536-byte physically insufficient case must still omit the whole source, remain UNVERIFIED and never claim complete evidence. Raw replies, SHA/ranges, proof/authority fields must equal the reference client's records modulo ordering; a source edit must not become CURRENT. Separate pure tests cover subject/object links, duplicate and absent seeds, stable ties and no mutation.

## Measurement plan fixed before execution

All datasets are **spent regression**, including the eight warehouse pressure queries formerly marked heldout. Their original JSON split labels are retained as provenance only; worker output explicitly records evaluationKind=spent-regression. No new held-out quality or coding advantage is claimed.

- Old twelve query/state cases: four independent current/combined/projection workers, order C→B→P, P→B→C, B→C→P, P→C→B.
- Eight pressure cases: four independent current/combined/projection/source-aware workers, order C→B→P→S, S→P→B→C, B→C→S→P, P→S→C→B.

Every worker is a fresh Node process/workspace/index/Ledger/Tracker, with the same actually executed registered numeric-only check and Native settings as v1.1. No model, embeddings, new FTS/store, Docker or cloud source transmission. Deadline 180 seconds per worker; infrastructure faults retained. Dev cases calibrate the harness; commit and freeze all runtime/input hashes before the 28 measured workers. No ranking/packing/gold changes during measurement; no reuse of old worker results.

Both 4096/1536 UTF-8 budgets use identical retrieval candidates and latency. Whole records only, at most five. Query success requires every required evidence unit with exact current source/ranges/SHA or expected missing/stale/unknown status. Empty support precision is null. N05 physically insufficient mandatory group remains a failure, not a verified completion. N02 at 4096 must succeed 4/4 for source-aware; at 1536 a full definition still cannot fit. Current/combined regression must retain 48/48, H11 explicit MISSING, no false CURRENT/authority/live PASS. No-seed projection behavior is a control, not a newly optimized arm.

Metrics: query success first, then coverage/Recall/MRR/support precision; source reads, p50/p95, whole worker/setup cost, packed omissions/bytes. Archived native IDs/candidates permit replay of actual packing and verification of Native priority before normalization/packing, without reconstructing it from gold. Raw graph authority and current-source SHA audits remain separate from normalized outcomes. No seed ID is a verifier capability.

Old v1.1 numbers are a historical reference; fresh scope changes claim-ID ordering, filesystem cache/background state is uncontrolled, and scope/group packing can affect partial coverage without changing query success. Timings are descriptive, not a statistical speed claim. Repetitions do not create independent query populations. All failure counts/grades remain frozen even if the new test reveals another issue.

Artifacts: `.bench/evidence-rank/<run>/`, `evaluation/evidence-rank/results.json`, `docs/evidence-rank-validation.md`. No release/version/default/lifecycle changes. Linux, actual LLM/provider tokens, compaction/resume/coding acceptance and general retrieval advantage are NOT RUN.
