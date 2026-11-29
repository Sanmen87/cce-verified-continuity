# Blind source/gold review

- Date: 2026-11-28
- Reviewer: `adversarial-gold-review`
- Status: **CHANGES_REQUESTED**
- Manifest SHA-256: `7ce39c20a7c71d6c6fce7370e84bb373e391f0e38d7c757be453ba5853fa6c4e`
- `producerOutputsSeen=false`
- Independence: reviewer is a separate agent/context from source/gold author `codex-root`, from the same model family. This is not an external human review.

## Scope and method

Read the cohort README, manifest, and every manifest-listed source file and gold file for all eight projects and 14 states. No core implementation, collector/parser implementation, producer output, benchmark result or Native/Evidence log was read. No Native/CCE/parser was run against this cohort, and no fixture source was executed. Official Python, TypeScript and ECMAScript language documentation was consulted only for language semantics.

Manual checks covered every declaration's lexical identity, kind and inclusive line range, every syntax-call group and occurrence count, enclosing caller, static binding versus UNKNOWN, import/export chains, receiver rebinding, and all temporal transitions. PowerShell JSON/data checks verified the manifest's source/gold SHA-256 values, caller/target referential integrity, null-target/basis consistency, `unchanged` hashes against the preceding state, and absence of source-file reparse points. These checks do not parse the fixture languages or derive gold from a producer.

All listed source/gold hashes match. The cohort contains 68 entity declarations and 43 state/caller/expression call groups: 27 eligible and 16 UNKNOWN. Python has 13 eligible/9 UNKNOWN; TypeScript has 14 eligible/7 UNKNOWN. These totals match the README and satisfy its declared minimum counts. Every call group has one source occurrence; no implementation declaration or syntax-call group was found missing.

## Finding requiring correction

### F1 — `ts-methods/s0`: typed receiver UNKNOWN mixes static lookup and runtime certainty

Location: `ts-methods/s0/source/objects.ts:12`; gold call `objects.ts::dynamic@12::receiver.execute`.

The source parameter is `receiver: Base`. Gold assigns UNKNOWN with rationale `Type annotation does not prove runtime dispatch when subclasses may override.` The same gold assigns the known declaration `Base.execute` to `this.execute()` inside `Base.helper`, explicitly using source-level member lookup rather than a universal runtime target. The README likewise defines source-level static lookup and disclaims guaranteed runtime dispatch.

Under that stated contract, the annotation identifies the static member declaration `Base.execute`; possible subclass dispatch is not a sufficient reason to reject it while accepting the lexical `this` case. The TypeScript handbook permits derived objects through base references and overriding, which confirms that source-level member selection and runtime dispatch must remain distinct. This is a review inference about consistency of the corpus contract, not a claim about CCE behavior. [Official TypeScript classes documentation](https://www.typescriptlang.org/docs/handbook/2/classes.html#overriding-methods).

Requested resolution: keep this an UNKNOWN case by changing the parameter to a structural callable property, such as `receiver: { execute: () => number }`, whose concrete implementation is absent from the source, and update the rationale accordingly; alternatively, revise the expected static target consistently with the declared contract. Regenerate source/gold hashes and re-review the resulting manifest before acceptance. Source/gold/manifest were not changed by the reviewer.

## Complete coverage

| Project/state | Entities | Calls (eligible/UNKNOWN) | Manual semantic result |
| --- | ---: | ---: | --- |
| `py-shadow/s0` | 8 | 6 (3/3) | Nested `outer.route`, unshadowed recursion and module `route` are unique. Parameter `route`, same-name parameter `recurse`, and callback rebinding are UNKNOWN. Ranges/call coverage correct. |
| `ts-shadow/s0` | 8 | 6 (3/3) | Same binding distinctions hold for TypeScript function declarations, including the parameter shadowing the enclosing function's name. Ranges/call coverage correct. |
| `py-imports/s0` | 6 | 5 (3/2) | `clean` follows explicit re-export and caller aliases to `ops.normalize`; namespace lookup does likewise. Parameters shadow both imports. `decoy.normalize` is unrelated. |
| `ts-exports/s0` | 6 | 6 (4/2) | Default, explicit default re-export, named alias and namespace member targets are correct. Structural parameter property has unknown implementation. Conflicting stars give no unique valid binding. |
| `py-methods/s0` | 12 | 6 (4/2) | Lexical Base/Child member, override and inherited lookup fit the stated source-level convention. Bare `execute` resolves at module scope; a class block is not the lexical closure of its methods. Rebound `self` and untyped receiver are UNKNOWN. |
| `ts-methods/s0` | 10 | 6 (4/2) | Class/method ranges, lexical `this`, inherited method, override, `super` and callback are consistent. Typed receiver expectation requires F1 correction. |
| `py-evolution/s0` | 2 | 1 (1/0) | Explicit current import resolves to `service.work`. |
| `py-evolution/s1` | 2 | 1 (0/1) | Declaration renamed to `service.renamed`; byte-identical caller still imports missing `work`, so UNKNOWN is correct. |
| `py-evolution/s2` | 2 | 1 (1/0) | Same renamed declaration bytes move to `moved.py`; old path is absent and caller alias now selects `moved.renamed`. |
| `py-evolution/s3` | 1 | 1 (0/1) | `moved.py` deleted with byte-identical caller; prior target is unsupported, so UNKNOWN is correct. |
| `py-evolution/s4` | 2 | 1 (1/0) | `moved.renamed` recreated with changed body and unchanged caller. Same lexical identity resolves against current content; old content is not evidence. |
| `ts-dependency/s0` | 3 | 1 (1/0) | Relay exports `left` as `active`; caller alias `go` resolves to `core.left`. |
| `ts-dependency/s1` | 3 | 1 (1/0) | Relay switches to `right`; core/caller hashes remain unchanged and current target changes to `core.right`. |
| `ts-dependency/s2` | 3 | 1 (1/0) | `right` implementation changes while relay/caller remain byte-identical. Target declaration identity stays `core.right`, with current implementation bytes. |

Except F1, all entity identities, kinds, line ranges, call occurrences and targets were consistent with the declared scope. Empty `imports`/`inheritance` gold arrays are not omissions under this cohort's explicitly stated independently scored predicates; import/inheritance relationships are exercised through call resolution.

The lexical member convention is acceptable as a source-level relationship: it does not establish that `Base.helper` always dispatches to `Base.execute` at runtime. Reassignment of `self` invalidates that convention in the authored Python case. The F1 request preserves that distinction rather than changing the conventional receiver cases.

Python parameter/local shadowing and class-scope results agree with the [official Python execution model](https://docs.python.org/3/reference/executionmodel.html#resolution-of-names). The ambiguous-star UNKNOWN case is intentional invalid/ambiguous source, and is consistent with the [ECMAScript ResolveExport algorithm](https://tc39.es/ecma262/multipage/ecmascript-language-scripts-and-modules.html#sec-source-text-module-records-resolveexport), which reports ambiguity for competing bindings.

## Validation and disposition

- Manifest/source/gold SHA-256 checks: PASS.
- Gold internal references and null-target/basis checks: PASS.
- Temporal `unchanged` byte-hash checks and listed `absent` consistency: PASS.
- Manual source/gold coverage: COMPLETE, all eight projects/14 states.
- Typecheck, tests, build, fixture execution, Native/CCE collection and parser-derived validation: **NOT RUN**, outside this blind source/gold review.
- Remaining issue: F1. Acceptance is withheld for the manifest digest above. Re-review of the corrected manifest is required before **ACCEPTED**.
