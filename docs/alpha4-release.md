# CCE 0.1.0-alpha.4 — semantic evidence and extensibility

Experimental alpha, using the existing **latest** npm channel. Defaults remain observe-only; lifecycle, vector retrieval, Evidence Graph and semantic observations require their documented opt-in.

## Changes / изменения

- Opt-in Evidence Graph: bounded source-backed claims with provenance, current/stale/missing handling and preserved history. Source binding, inference and live verification remain separate; no automatic recovery integration is introduced.
- Scoped Resolver v5 / Semantic Facts v1: AST-derived callable/member kind, visibility, declaration-only versus implementation, bounded single-base inherited/super lookup and compatible overload groups. Complex binding/receiver/type-only guards reject seven known unsafe resolutions. Legacy symbol-resolution mode remains available.
- Versioned parser/resolver identity invalidates old derived caches at unchanged source SHA.
- Semantic Provider API v0: typed contract, trusted-code registry, capabilities, source/config/analyzer identity and manual ContextEngine.observeSemantics(). Native observer plus custom-provider injection; disabled by default and observe-only. External results never merge into Native/Evidence Graph, Task State, receipts or recovery.
- [Setup / English](semantic-providers.md), [русская инструкция и свой коннектор](semantic-providers.ru.md), runnable Native config/host and a tested definitions-only normalizer example. No automatic module loader, shell or Pi/MCP semantic hook.
- Public graph sources/gold/scorers and immutable reports, including FAIL baselines, plus an offline graph arithmetic verifier. [Reproduction boundaries](graph-public-reproduction.md).

SCIP/LSP/TypeScript Compiler API/Pyright/Go/Rust connectors, full point-aware Binding Model, fallback and new unseen Gate C are not implemented/completed by this release. A provider registry is not an OS sandbox: cooperative async timeout is distinct from process/CPU isolation.

## Measured scope

| Corpus / observation | Target result | Unsafe guesses | Freshness |
| --- | --- | --- | --- |
| Original new-v3 first observation | 20/27 concrete precision, 20/23 eligible recall | 7/21 | 33/33 |
| v4 safety regression, same spent corpus | 20/20 precision, 20/23 recall | 0/21 | 33/33 |
| v5 semantic-facts regression, same spent corpus | 23/23 targets, 108/108 entities | 0/21 | 33/33 |
| First spent corpus regression | 27/27 targets, 68/68 entities | 0/16 | 25/25 |

Gold and previous results were not retuned. These are source-level static measurements, not a runtime callgraph guarantee, new unseen confirmation, coding superiority or demonstrated token savings. The existing continuity experiments retain their original model/agent/version conditions; this release does not claim a fresh live-model trial.

## Install / обновление

```sh
npm install --ignore-scripts @sanmen87/core@0.1.0-alpha.4 @sanmen87/pi-extension@0.1.0-alpha.4 @sanmen87/mcp@0.1.0-alpha.4
```

Use one extension source and reload Pi. Pi compatibility remains tested with **1.5.0**. See the [lifecycle guide](lifecycle-setup.ru.md) and [Semantic Provider SDK](semantic-providers.ru.md): installing the extension alone enables neither lifecycle nor semantic observation.
