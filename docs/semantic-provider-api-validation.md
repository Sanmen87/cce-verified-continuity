# Semantic Provider Architecture v0 — validation

2026-11-29, experimental source branch feat/evidence-graph-v1. Scope: contract, registry, diagnostic Native adapter, explicit SDK entry point, tests and connector/setup documentation. No external analyzer was installed or launched; no package version/publishing change.

## Delivered

- [Public contracts](../packages/core/src/semantic/contracts.ts): capabilities, versioned request/source/config identity, normalized definition/reference/binding/relation facts, diagnostics and separate observations.
- [Registry](../packages/core/src/semantic/registry.ts): explicit trusted-code registration/selection, unknown provider handling, async timeout/cancellation, exception containment, schema/capability/path/SHA/range/result-limit checks. Errors never create synthetic UNKNOWN facts for the entire project.
- [Native observer](../packages/core/src/semantic/native.ts): reads the existing scoped Native snapshot, checks complete indexed-source closure, index identity and generation. It does not refresh/reparse/merge results. Current-runtime refresh is an explicit precondition, not an automatic recovery action.
- [Observation service](../packages/core/src/semantic/service.ts): permitted inventory, source byte/file bounds, existing symlink/path/secret guards, source capture and post-analysis change detection. A successful result becomes STALE with no returned facts on detected changes.
- ContextEngine.open semanticProviders + observeSemantics; config semantic.enabled defaults false, observe is the only supported mode. No automatic call from retrieval, Pi/MCP, compaction or resume.
- [English guide](semantic-providers.md), [Russian guide](semantic-providers.ru.md), README links, runnable [Native host/config](../examples/semantic/observe.ts) and tested [definitions-only connector normalizer](../examples/semantic/definition-connector.ts).
- Public-source allowlist now carries the guides/examples required by the new public test import. No raw benchmark logs/hidden oracle/private .bench content is added to that allowlist.

All results retain INFERRED / UNVERIFIED / trusted=false. Native remains the primary indexing/retrieval path; external disagreement is returned separately. Native bindings capability=false: this does not implement the planned full point-aware Binding Model.

## Tests and checks

[19 deterministic tests](../tests/semantic-providers.test.ts) cover:

- Default disabled behavior and no provider invocation; observe-only config validation.
- Registration/selection, duplicate IDs, unavailable ID, exception, asynchronous timeout and cancellation.
- Frozen source request and analyzer/config identity; wrong source SHA/path/range and attempted authority promotion.
- Capability/fact/byte quotas; rejecting malformed results without partial success.
- Native/Evidence generation/snapshot/graph equality before and after observation, identical fixed-clock retrieval results, unchanged lifecycle/default mode.
- Independent conflicting custom observations with missing-provider isolation.
- Native source closure/index identity/workspace mismatch.
- Mid-analysis source edits/new inventory entries; source access exclusions/redaction/input quotas.
- The same example connector file linked in documentation, including UNKNOWN when body presence is not supplied.

Validation:

| Check | Result |
| --- | --- |
| npm run typecheck | PASS |
| npm run test:public | **263/263 PASS** |
| npm run build | PASS |
| npm run smoke:pi | PASS, installed official Pi SDK 1.5.0, no model |
| npm run test:evaluation | PASS, historical public inventory 33 files |
| npm run test:release | 4/4 PASS |
| npm run release:stage | PASS, 409 files scanned, no Git history copied, not published |
| Documented Native runner, isolated authored TS project | OBSERVED / native COMPLETE, 10 facts, UNVERIFIED |
| Symlink creation assertion | NOT RUN: Windows EPERM in existing public suite |
| Linux execution / external analyzer semantic benchmark / LLM trial | NOT RUN |

The runner exercise parsed/indexed fixture source and did not execute fixture program code. It wrote its ordinary CCE index only to a disposable .bench project and kept its JSON report outside that project's inventory.

## Limits

The in-process registry is **not an OS sandbox**. JavaScript implementations are trusted host code. Cancellation bounds cooperative async work; synchronous CPU hangs and arbitrary provider filesystem/network access require a separate controlled process. No shell/plugin loader/project command execution API is introduced.

Source/config identity describes captured inputs. Connector authors remain responsible for declaring all analyzer dependencies/configuration and implementing transport/process restrictions. Hidden analyzer inputs cannot be validated by the v0 host. COMPLETE describes provider delivery, not verified semantic support, whole-project completeness or code acceptance.

Binary/unreadable/redacted automatic inventory entries produce PARTIAL with a visible diagnostic; explicit inaccessible source requests fail before invocation. Native partial-source requests are unavailable instead of silently trusting cached cross-file relationships. Exact callsite columns, dependency discovery, persistent observation storage and automatic lifecycle integration are outside this slice.

SCIP/LSP/Compiler API/Pyright/Go/Rust connectors remain NOT IMPLEMENTED. The planned first external provider reads a pre-generated SCIP artifact without running an indexer. Resolver Gate C remains separate. Historical graph gold/scorers/results are not changed or regraded by this infrastructure task.
