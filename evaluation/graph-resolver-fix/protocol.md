# Scoped resolver safety fix — corrected-on-spent regression

28 November 2026. Planned replay after two safety guards and resolver fingerprint correction. **Not a new held-out cohort or a quality promotion.** Preserve original adversarial baseline JSON, all source/gold/review/scorer files, original query frames and local artifacts. Baseline report SHA-256: cdddef1e7982e29d3954ce89e1092e6f4c6bf2ffdc726a1600f460511516bf02.

Production changes are limited to scoped-recursion binding precedence, receiver rebinding/shadow detection and cache identity. Existing direct member lookup is retained; three inherited/super misses are expected to remain UNKNOWN. No fallback implementation, changed source gold, claim authority promotion, default-mode change or release. Regression tests must preserve real recursion, nested declaration precedence, ordinary/captured self and legacy extractor identity.

Before replay: six new safety tests (five RED/one PASS on original code; all must pass after fix), old scoped resolver tests, public suite, typecheck/build and old evaluator controls. A persisted v1 graph with a wrong recursive target must rebuild on version change; old parser-only Evidence fingerprint must return STALE before a new rebuild, even without source changes. No project code/LLM is executed.

Commit code/tests/protocol/wrapper first. Wrapper audits all 185 original frozen inputs: unchanged files against current bytes; the four deliberately changed core files against original commit blobs, with both before/after SHA recorded. An unexpected gold/scorer/protocol change aborts. This avoids treating an authorized core fix as historical baseline tampering. The old verifier's current-tree equality check remains unchanged and is applicable at its historical commit.

Use unchanged source manifest/review and the frozen original producer/scorer via graph-adversarial/run.ts and report.ts. Each project gets a fresh process/workspace/index; temporal stages remain sequential. Same source order, settings, default retention, 180-second/project deadline and metrics. The report template retains first-observation wording internally; its raw result is a local intermediate only. Wrapper publishes a separately classified corrected-on-spent result, with original intermediate SHA and explicit newHeldout=false/promotion=false. It does not alter matching or recompute a new gold.

Predeclared regression criteria: all three original unsafe cases become UNKNOWN, positive target recalls do not decrease, no added unsupported claims, temporal 25/25 remains intact. Resolved precision=1 and unsafe=0 are expected on this spent cohort; eligible recall is expected to remain 24/27. Original category/predicate metrics and the existing UNKNOWN-only coalescence diagnostic remain available. No claim of general graph correctness or coding improvement follows from passing this replay.

```sh
# After clean commit and checks:
node scripts/graph-resolver-fix/run.mjs --prepare
node scripts/graph-resolver-fix/run.mjs --run
node scripts/graph-resolver-fix/run.mjs --report
node scripts/graph-resolver-fix/run.mjs --verify
```

Public output: evaluation/graph-resolver-fix/results.json. Existing output is never overwritten. Original adversarial files stay immutable; subsequent work needs a new output location. New unseen held-out, inherited/super implementation, Linux, provider/model/coding trials and fallback ablation remain NOT RUN/NOT IMPLEMENTED in this step.
