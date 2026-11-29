# Graph Quality coverage matrix — first dev subset

28 November 2026. Four authored Apache-2.0 projects, seven LF-normalized files. Gold is manually specified from source, not generated from Native; same-author review is explicit, blind/second independent review NOT PERFORMED. No external project/generalization claim. Held-out corpus: **NOT PREPARED / NOT RUN**.

| Pattern / level | Python dev | TypeScript dev | Remaining scope |
| --- | --- | --- | --- |
| Functions, classes, methods | py-static, py-dynamic | ts-static, ts-methods | Real external projects |
| Interface/method signature | N/A | Runner, Runner.execute, declaration-only | Abstract declarations/overloads |
| Imported aliases | clean→normalize | tune→calibrate→adjust | Namespace/wildcard/default exports |
| Re-export target | NOT INCLUDED | barrel.ts→lib.ts | Cyclic/multiple ambiguous barrels |
| Nested function | outer.clean | NOT INCLUDED | TS closures |
| Lexical/parameter shadow | outer.clean; shadow(clean) | Dynamic receiver parameter | TS lexical reassignment/shadow |
| Decorator span | @mark on dispatch | NOT INCLUDED | Decorator calls, effects, TS decorators |
| Same-name methods | Left/Right.execute | Base/Child/Other.execute | Mixins/multiple inheritance |
| Static member target | NOT INCLUDED | Child.run→Child.execute | Inherited member lookup |
| Dynamic/callback target | receiver.execute, callback | interface receiver.execute | Higher order, factories, reflection |
| Repeated syntax call | run calls clean twice | NOT INCLUDED | Callsite localization UNSUPPORTED |
| File/module imports | app→maths | main→barrel, barrel→lib | External modules |
| Base declaration | NOT INCLUDED | Child→Base | Python base aliases |
| REFERENCES/framework relations | NOT ANNOTATED | NOT ANNOTATED | Separate gold before scoring |
| Temporal/receipt/requirement claims | NOT IN THIS DEV | NOT IN THIS DEV | Separate corpus; old unit tests are not new gold |

Gold totals: **26 entities**, **9 unique caller/expression pairs**, **10 call occurrences**, **5 unique-static target cases**, **4 expected-unresolved cases**, **3 source-file/module import pairs**, **1 inheritance binding**. Module/import/property chunks are excluded from entity denominators; interfaces and method signatures are included as declarations, without implying implementation.

Claim scope: DECLARES_FUNCTION, DECLARES_TYPE, CONTAINS_CALL, plus STATICALLY_REFERENCES for CALLS/IMPORTS/INHERITS only. Other reference/framework claims are reported out of scope, not silently scored against incomplete gold. Requirement/check predicates await separately annotated controls. All supported source claims remain UNVERIFIED.

Gold `name` is the lexical path within its file (Child.run, outer.clean); Native qualifiedName is normalized by stripping only the source-manifest modulePrefix. Opaque IDs never determine matching. Declaration identity includes file/name/kind/definition line; end/evidence-start bounds are checked separately for supported claims. A decorated definition starts at def for entity identity and at decorator for its full evidence span.

Syntax metrics deduplicate caller/expression, while preserving occurrence counts as diagnostics; no occurrence/callsite recall is claimed. Resolved CALLS metrics include non-null attempted targets versus five known-static gold targets. UNKNOWN placeholders are abstention, not false target predictions; expected-unresolved behavior is reported separately. Imports deduplicate file/module/target; duplicate physical module/import-chunk edges are diagnostic. Static claim coverage counts unique known caller/target, file/module/target imports and source/expression/base bindings.
