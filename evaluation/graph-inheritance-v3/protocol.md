# Scoped Resolver v3 — Conservative Inheritance Resolution

28 November 2026. Corrected-on-spent regression, not new held-out validation or quality promotion. Original adversarial baseline and v2 safety fix results remain immutable, including all source/gold/review/scorer files. Output is separate: evaluation/graph-inheritance-v3/results.json.

Goal before measurement: resolve Python Child.run→self.helper, TypeScript Child.run→this.helper and Child.run→super.execute while retaining zero unsafe guesses. Known-cohort criteria: 27/27 eligible targets, 16/16 expected UNKNOWN, zero FP/unsafe/unsupported concrete claims, same 25/25 temporal checks. Anything less is recorded as FAIL, not hidden by changing matching or thresholds.

Allowed runtime change from v2: scoped-resolver.ts only, internal algorithm version v3. Existing fingerprint plumbing invalidates v2 cached UNKNOWN and marks old Evidence STALE without source edits. Legacy remains unchanged. No fallback, model/embedding dependencies, Pi tools/lifecycle/default changes or package version/release.

Lookup: current declaration wins and a non-callable own property blocks base fallback. New inherited targets require ordinary instance methods with bodies, unique lexical base bindings and a fully validated chain of concrete source classes; at most eight base edges. Cycles anywhere in the required chain, multiple/dynamic/unknown/interface/stub bases, decorated classes or Python metaclass/keyword class forms produce UNKNOWN. Class-base names are bound in the enclosing declaration scope, consistently for CALLS lookup and INHERITS. No C3/MRO, runtime dispatch, static-method inheritance, generic data-flow or constructor-super support.

Explicit JS/TS/TSX super.member calls in supported methods start at the base, bypassing child overrides. Ordinary self/this instance calls consider own members before the base. Existing receiver rebind/shadow guards remain. New targets for nested functions, decorators, computed/accessor/modifier-rich TS method headers and Python non-self receiver conventions are outside this first slice. Conservative header filtering uses existing AST-backed signatures and binding metadata, not arbitrary source execution. Broader syntax support needs explicit parser facts and new controls.

Before freeze: regression tests for known positives and negative controls, depth/cycles, aliases/namespaces, non-callable own members, interface/abstract declarations, unknown/reassigned receiver, staticmethod/static context, decorated/metaclass bases and class-body shadowing. Persisted v2 UNKNOWN must become the inherited target after refresh; old v2 Evidence must be STALE before rebuild. Then typecheck, full public suite, original evaluator controls, build and Pi loader smoke without LLM. Commit runtime/tests/protocol/wrapper before measurement.

The wrapper reuses the original frozen producer/scorer, identical source manifest, settings, ordering, retention and 180-second/project watchdog. Eight fresh processes/workspaces, 14 source states, 43 cases; temporal stages stay in one workspace per project. Original outputs/gold are not adjusted. Native/Evidence static conclusions retain INFERRED/UNVERIFIED authority. Raw observations/query frames/history remain separate ignored local artifacts.

Provenance: verify both historical result JSON hashes, and each recorded input against current bytes or original commit blobs for deliberately changed files. From v2 only resolver and public-test manifest may differ; unexpected corpus/scorer/protocol drift aborts. New wrapper/protocol/tests/public-test manifest get their own pre-run hashes. Original report template is a local intermediate; public output overrides its historical first-observation wording with corrected-on-spent classification, newHeldout=false/promotion=false and explicit v2/v3 comparison.

```sh
# After checks and clean commit:
node scripts/graph-inheritance-v3/run.mjs --prepare
node scripts/graph-inheritance-v3/run.mjs --run
node scripts/graph-inheritance-v3/run.mjs --report
node scripts/graph-inheritance-v3/run.mjs --verify
```

Outputs are never overwritten. Passing the spent cohort only closes these regression cases; it does not establish general graph quality. Next unseen corpus must be independently reviewed/frozen before producer observations. New held-out, Linux, LLM/provider/coding trials and fallback ablation: NOT RUN in this step.
