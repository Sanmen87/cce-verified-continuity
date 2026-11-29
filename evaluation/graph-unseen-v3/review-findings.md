# V3 blind source/gold review findings

- Date: 2026-11-28
- Reviewer: `unseen-v3-gold-review`
- Status: **ACCEPTED**
- Manifest SHA-256: `066718f1deb54c4c9ab373281ed6dc47077a8e54f0f20a5ad618d3cfd29f9c8a`
- `producerOutputsSeen=false`
- Findings: `[]`
- Independence: a separate reviewer agent/context from author `codex-root-unseen-v3`, from the same model family; not an external human reviewer. The reviewer did not author this cohort.

## Scope and method

Read the complete README, protocol, manifest and coverage file, every manifest-listed source file, and every matching gold file. This covers all 12 projects, all 17 states, 36 source-file versions, 17 gold files, 108 entity declarations and 44 state/caller/expression call groups. Implementation/core, collector/parser/scorer scripts, producer outputs and benchmark results/logs were not read. No Native/CCE/fixture parser or fixture code was run. Official language documentation was used for semantic checks.

Manual review checked every entity's lexical identity, kind, role and inclusive line range, including class ends, decorators, nested declarations, overload signatures and interface declarations. Every explicit call inside a callable declaration was matched to its caller and expression, occurrence count and eligible concrete target or UNKNOWN rationale. Import/re-export composition, base scope, shadowing, conventional instance receivers, descriptors and all five temporal transitions were reviewed from source. Implicit decorator/descriptor invocation is outside the expressly declared syntax-call scope.

Read-only PowerShell JSON/data checks recomputed all source/gold SHA-256 values and checked metadata, duplicate IDs, caller/target references, concrete target implementation roles, target/basis consistency, line bounds, coverage references and partition completeness. Declared unchanged hashes were compared with preceding stages; absent paths were checked against current file lists. No source-file reparse points were found. These checks do not derive semantic gold through a fixture-language parser.

## Semantic findings

No correction is requested. Gold is consistent with the recorded concrete source-level declaration/body contract. It does not assert that static member association proves runtime dispatch or execution.

Public/protected methods remain eligible in `ts-modifiers`: subclass access to `Channel.baseOnly@3` is valid, `super.known` selects `Channel.known@2`, and `this.known` selects the child override. The public modifier on `Child.relay` does not change its body binding. These expectations follow the language and the stated contract, irrespective of producer header support. [Official TypeScript member visibility documentation](https://www.typescriptlang.org/docs/handbook/2/classes.html#member-visibility).

In `ts-overloads`, the declarations on lines 1 and 2 are `declaration-only`, and the sole concrete implementation is lines 3–5. The call `adapt(3)` has the concrete body target `format.ts::adapt@3`; the number overload at line 2 is a signature rather than a second implementation. This uses the package's explicitly declared body-target contract, while overload selection still governs valid source calls. [Official TypeScript overload documentation](https://www.typescriptlang.org/docs/handbook/2/functions.html#function-overloads).

In `py-descriptor`, reading `self.handler` implicitly invokes the property getter, but the explicit `self.handler()` syntax calls its returned, unspecified `_callback` value. UNKNOWN is correct for both direct and inherited property-result calls; the getter body is retained as an implementation entity. In `py-receiver`, `@staticmethod` gives no implicit instance argument, so the parameter named `self` has no privileged receiver identity. Decorator evidence starts correctly at lines 6/9 for the two static methods and line 2 for the property getter. [Official Python property and staticmethod documentation](https://docs.python.org/3/library/functions.html).

In `ts-type-value`, `Broken extends TypeOnly` is an intentional invalid value use: the erased type-only import cannot provide a valid concrete base target. The parallel ordinary value import does identify `Parent.calculate`. `Shape` and `Shape.calculate` are declaration-only; an interface-typed parameter supplies no concrete implementation. The syntactic presence of `Broken` and its method is correctly retained without claiming executable validity. [Official TypeScript type-only import documentation](https://www.typescriptlang.org/docs/handbook/release-notes/typescript-3-8.html#type-only-imports-and-export).

In `py-base-scope`, the function parameter shadows module `Parent` when evaluating `Local`'s base, so its inherited method target is UNKNOWN. In `Child(Parent)`, the base is evaluated before the class suite, so nested `Child.Parent` is a decoy rather than the selected base. [Official Python class definition semantics](https://docs.python.org/3/reference/compound_stmts.html#class-definitions).

## Complete state coverage

| Project/state | Entities | Calls (eligible/UNKNOWN) | Source/gold conclusion |
| --- | ---: | ---: | --- |
| `py-unpack/s0` | 7 | 5 (2/3) | Tuple assignment and loop binding shadow function names with unknown callables; module/nested declarations resolve, callback parameter does not. |
| `ts-unpack/s0` | 7 | 5 (2/3) | Array local and object-binding parameter shadow names correctly; ordinary/nested declarations and callback control are correct. |
| `py-receiver/s0` | 8 | 5 (2/3) | Instance and inherited members resolve; staticmethod arguments and reassigned receiver are UNKNOWN. Decorated ranges are complete. |
| `ts-modifiers/s0` | 8 | 5 (4/1) | Protected inherited calls, public caller, super and child override are eligible; structural receiver implementation is UNKNOWN. |
| `py-route/s0` | 7 | 3 (2/1) | Namespace alias plus explicit re-export selects concrete `Worker.calculate`; function aliases select `cleanup`; callback shadows imported alias. |
| `ts-route/s0` | 6 | 2 (2/0) | Namespace/default re-export composition selects concrete base member; explicit function alias selects `cleanup`. |
| `py-descriptor/s0` | 8 | 4 (1/3) | Property-result calls are UNKNOWN; ordinary method resolves; callback is UNKNOWN. Getter implementation and decorator evidence are present. |
| `ts-overloads/s0` | 5 | 2 (1/1) | Both overload signatures are declaration-only; unique body is concrete target; callback is UNKNOWN. |
| `py-base-scope/s0` | 10 | 3 (1/2) | Enclosing parameter base is unknown; module base precedes nested class decoy; arbitrary receiver is unknown. Nested ranges/identities are correct. |
| `ts-type-value/s0` | 9 | 3 (1/2) | Type-only invalid base is UNKNOWN; value base resolves; interface shape has no concrete implementation. Declaration-only roles are correct. |
| `py-base-history/s0` | 4 | 1 (1/0) | Facade binds current `base.Root.lookup`. |
| `py-base-history/s1` | 4 | 1 (1/0) | Base moves unchanged to `foundation.py`, facade changes, caller bytes stay unchanged; current target path changes. |
| `py-base-history/s2` | 3 | 1 (0/1) | Base method deleted; unchanged facade/caller cannot retain the old concrete target. Class end adjusts to line 2. |
| `py-base-history/s3` | 4 | 1 (1/0) | Method recreated with changed body; unchanged facade/caller resolve against current source, not the old body. |
| `ts-base-history/s0` | 6 | 1 (1/0) | Facade chooses `Alpha`; caller target is `Alpha.lookup`. |
| `ts-base-history/s1` | 6 | 1 (1/0) | Facade switches to `Beta` with unchanged roots/caller; current target becomes `Beta.lookup`. |
| `ts-base-history/s2` | 6 | 1 (0/1) | Selected `Beta.lookup` is replaced by `Beta.other`; unchanged facade/caller are UNKNOWN despite `Alpha.lookup` remaining as a decoy. |

All 44 explicit call groups have exactly one occurrence. No implementation declaration, declaration-only entity or in-scope explicit call was found missing. Empty gold `imports`/`inheritance` arrays are consistent with the package's claim-level scope; these semantics are still exercised by target resolution.

## Coverage and package consistency

Every gold call is covered exactly once in `coverage.json`; there are no extra or dangling coverage references. Both tagged novel entities are the two overload declarations.

| Group | Eligible | UNKNOWN | Total |
| --- | ---: | ---: | ---: |
| Novel | 6 | 8 | 14 |
| Control | 12 | 11 | 23 |
| Temporal composition | 5 | 2 | 7 |
| All cases | 23 | 21 | 44 |

Python has six projects, 11 eligible and 13 UNKNOWN cases; TypeScript has six projects, 12 eligible and 8 UNKNOWN cases. Declared overall/per-language minimums are satisfied. All 5 transitions agree with current source and declared unchanged file hashes. Temporal states remain correlated, as disclosed.

The manual novelty groups are pre-output design labels, not evidence of statistical independence or an unbiased sample. The package explicitly discloses author knowledge of v3 and avoids claiming blind authorship. This review accepts source/gold semantics and package consistency; it does not audit historical indexing logs or establish producer quality, runtime byte pinning, or benchmark completion.

| Accepted package file | SHA-256 |
| --- | --- |
| `manifest.json` | `066718f1deb54c4c9ab373281ed6dc47077a8e54f0f20a5ad618d3cfd29f9c8a` |
| `coverage.json` | `fbe4853e15e31d79499135c29025ae9047c89effe6fbe6dfc735f6a3d557cd90` |
| `protocol.md` | `570f537becdc4ff10f9d9eb473664107953b671b6981edc8887f7bf891333fb4` |
| `README.md` | `ce95db60dce324ed4ff2d1c687e9d6f9168524e79b4473b402c85e3c0016bc7d` |

## Disposition

**ACCEPTED**, findings `[]`, with `producerOutputsSeen=false`, bound to the hashes above. No source, gold, manifest, coverage, README or protocol changes were made by the reviewer. Any later change to those accepted artifacts requires re-review.

Manual review and read-only SHA/JSON/range/coverage/temporal checks: PASS. Typecheck, tests, build, fixture execution, fixture-language parser validation, Native/CCE production, queries/history observation and benchmark: **NOT RUN** by this reviewer. Runtime/harness freeze and first observation are subsequent work under the accepted protocol.
