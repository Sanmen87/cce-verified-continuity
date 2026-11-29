# Adversarial Held-out — prepared review bundle

28 November 2026. **CORPUS REVIEW ACCEPTED; Native/Evidence observation NOT RUN at freeze preparation.** Eight original Apache-2.0 projects, 14 source states, 68 entity declarations across states, 43 unique state/caller/expression cases: 27 eligible static targets and 16 expected UNKNOWN. State repetitions are correlated and are not 43 independent statistical samples.

The source/gold author is `codex-root`. Labels are explicit manual source-level semantics; source ranges are selected by hand-authored exact line anchors, never Native/parser output. [Authoring record](../../scripts/graph-adversarial/author.mjs). [Initial findings](review-findings.md), [final review](review-final.md) and [review record](review.json): a distinct agent/context accepted the corrected corpus without Native outputs. Same model family, no external human review. Manifest authoring status records the initial PREPARED_UNREVIEWED phase; readiness is determined by the separately accepted review tied to its exact digest. A source/gold SHA change invalidates that review.

| Project | Scope |
| --- | --- |
| py-shadow / ts-shadow | Nested binding, parameter shadows function/import, recursion, local rebinding |
| py-imports | Imported aliases, namespace binding, explicit re-export and same-name decoy |
| ts-exports | Default import/export, namespace, explicit re-export, conflicting star exports |
| py-methods / ts-methods | Source-level lexical member, inherited method, override, super, dynamic receiver/callback |
| py-evolution | Function rename → file move → deletion → recreation; unchanged caller in selected transitions |
| ts-dependency | Relay export target change and target implementation change; caller bytes unchanged |

`manifest.json` fixes every source/gold SHA, stage order, transitions and thresholds. `gold.json` uses schemaVersion 2, heldout split, explicit lexical identities and primary case categories. Collector receives sources only; gold is outside the tested workspace. Targets describe **source-level static lookup**, not guaranteed runtime dispatch on every subclass. Reassigned/unknown receiver cases require UNKNOWN. Conflicting star exports intentionally describe an invalid/ambiguous binding, not an executable valid application.

Predeclared gates: resolved-target precision=100%, eligible recall≥80%, concrete claim support precision=100%, unsafe guesses=0, authority violations=0. Minimums: 20 eligible/12 unknown overall, 8 eligible/6 unknown per language. This finite-corpus safety threshold is not a population guarantee. Unsupported extra/dangling concrete targets remain errors; missing cases do not earn correct UNKNOWN. UNKNOWN records are excluded from concrete precision denominators and separately reported alongside recall.

Claim scope is declarations, syntax-call assertions and STATICALLY_REFERENCES/CALLS in authored source files. IMPORTS/INHERITS edges are exercised through target resolution but not independently scored as claim predicates in this cohort. Requirements/checks/framework relations are out of scope. Controlled coherent projection/shared-Native/dangling faults are evaluator sanity tests, separate from natural held-out results.

Independent review: read source files and matching gold; verify bindings, ranges, the source-level semantic contract, UNKNOWN rationale and all temporal transitions. Do not read producer outputs or run Native on these files. Record reviewer identity/scope/findings; resolve disagreements in a visible revision and review the final manifest before acceptance. The author cannot accept their own gold as independent review.

[Frozen execution protocol and commands](protocol.md), [gold schema](gold.schema.json), [milestone](../../docs/graph-quality-adversarial-heldout.md). Existing dev corpus, frozen evaluator/results and historical benchmark files remain separate. Fallback, LLM/provider requests, source execution and coding acceptance: NOT IMPLEMENTED / NOT RUN.
