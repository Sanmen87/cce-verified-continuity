# V3 unseen-to-producer adversarial corpus

28 November 2026. **PREPARED_UNREVIEWED; producer observation NOT RUN.** Twelve original Apache-2.0 projects, 17 source states, 108 entity declarations across states, 44 state/caller/expression cases: 23 eligible targets and 21 expected UNKNOWN. Six projects per language. Author knows v3 implementation; this is adversarial held-out from producer observations, not an unbiased random sample or independent corpus authorship. Sources have never been indexed by CCE during preparation.

[Manifest](manifest.json), [manual novelty groups](coverage.json), [protocol](protocol.md), [authoring record](../../scripts/graph-unseen-v3/author.mjs), [review](review.json). Old dev/adversarial/v2/v3 corpora and results are separate and unchanged. Runtime is pinned to the completed v3 implementation before this corpus was authored.

| Project pair / group | What is tested |
| --- | --- |
| py-unpack / ts-unpack | Tuple/array/object bindings, loop binding, normal/nested/shadowed callback controls |
| py-receiver / ts-modifiers | staticmethod receiver meaning; public/protected modifiers with valid concrete targets and child overrides |
| py-route / ts-route | Namespace + explicit/default re-export + inherited method composition |
| py-descriptor / ts-overloads | Property-result calls versus getter; overload declarations versus one implementation body |
| py-base-scope / ts-type-value | Enclosing class-base scope; type-only versus value imports; interface shape versus concrete implementation |
| py-base-history / ts-base-history | Base file move behind a facade; method delete/recreate; re-export changes with unchanged caller |

Cases are classified **before producer output** as 14 novel, 23 control and 7 temporal-composition cases. Novel group contains 6 eligible/8 UNKNOWN; it is reported separately so ordinary controls cannot hide failures in new constructs. Two overload declaration entities are separately tagged. Temporal states are correlated, not independent repetitions. Primary all-case and group/language/predicate counts are descriptive; no population inference.

Gold means source-level concrete declaration/body binding under the recorded information. Public/protected instance methods and their ordinary uses are eligible, even if v3 has conservative header limitations. A missing implementation, unknown callback/property result, erased type-only value binding or inappropriate static receiver requires UNKNOWN. Static source association is not runtime execution proof. TypeOnly-as-base is an intentional invalid value-use negative case; declarations may still be syntactically present. Overload signatures are declaration-only; the unique function body is the concrete call target.

Explicit calls inside callable declarations are annotated. Implicit descriptor/decorator invocation is not an extra explicit call. IMPORTS/INHERITS/framework/requirement/check claims remain out of scope at claim level; target resolution exercises their relevant semantics. Existing SHA/span/derivation/semantic support/authority separation is retained.

Independent review must read every source/gold state, this semantic contract and coverage groups, without Native/Core/scorer implementation or producer outputs. Verify that source ranges include decorators, class ends and overload declarations; inspect staticmethod/property/type-only rationale and public/protected eligibility. Record all disagreements before accepting the final manifest and package digest. Separate agent/context of the same model family is disclosed; no external human review is implied.

No benchmark, fixture execution, LLM/provider request, runtime fix, fallback or release is performed by corpus authoring/preflight. All runtime observations wait for accepted review and clean commit/freeze.
