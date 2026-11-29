# Semantic Provider API v0

Experimental API included in **0.1.0-alpha.4**, 2026-11-29. Disabled by default.

```sh
npm install --ignore-scripts @sanmen87/core@0.1.0-alpha.4
```

Application SDK imports use `@sanmen87/core`. Example runner/normalizer files live in the public source checkout, not a separately installed npm command.

See the [Russian setup and connector guide](semantic-providers.ru.md) for the complete walkthrough.

## Implemented surface

The source checkout exports `SemanticProvider`, `AnalysisRequest`, `SemanticResult`, fact/identity types, `SemanticProviderRegistry`, `NativeSemanticProvider`, and `ContextEngine.observeSemantics()`.

Semantic providers are diagnostic and **observe-only**. Native retrieval/indexing remains the primary execution path. Results are independent observations; they are never merged into Native/Evidence Graph, Ledger, Verified Task State, receipts or recovery.

Native uses the existing Tree-sitter/scoped resolver v5 snapshot. SCIP, LSP, TypeScript Compiler API, Pyright, Go and Rust transports are **planned, not implemented**. Selecting an ID in JSON does not install a package, load a module or execute a command.

## Configure and run

From the source checkout, with Node >=22.19, Git and ripgrep:

```sh
npm ci --ignore-scripts --no-audit --no-fund
npm run build
node --experimental-strip-types examples/semantic/observe.ts "/path/to/project" examples/semantic/native-observe.json
```

[Example config](../examples/semantic/native-observe.json):

```json
{
  "mode": "observe-only",
  "retrieval": {"backend": "hybrid-native"},
  "hybrid": {"symbolResolution": "scoped", "enableVector": false},
  "semantic": {"enabled": true, "mode": "observe", "providers": ["native"]}
}
```

The runner explicitly indexes the project into .context-engine, then prints the observation report. The observer itself never refreshes or writes the index. Redirect JSON outside the indexed project to avoid changing its inventory during analysis. Windows PowerShell accepts the same command with a quoted project path; use npm.cmd when npm.ps1 is blocked.

`semantic.enabled` defaults to false. Disabled observation returns DISABLED without reading source or invoking providers. Normal engine opening retains its existing storage behavior.

**No automatic Pi/MCP hook or model tool is added.** A CCE_CONFIG file alone does not run observers. A trusted host must call the SDK explicitly and await completion before closing the engine.

```typescript
import { ContextEngine } from "@sanmen87/core";
const engine = await ContextEngine.open(projectRoot, { config });
try {
  await engine.reindex();
  const report = await engine.observeSemantics();
} finally {
  engine.close();
}
```

Defaults: timeoutMs=5000, maxFiles=256, maxSourceBytes=8388608, maxFacts=10000, maxResultBytes=4194304. The config parser rejects unsupported modes, duplicate IDs, executable/module paths and invalid quotas. Counts/bytes are bounded per source request/provider result; report metadata is additional.

## Write a connector

Implement the actual [SemanticProvider contract](../packages/core/src/semantic/contracts.ts):

- Stable id/version and analysisFingerprint, including the real analyzer version and options.
- Explicit language/capability declarations.
- `analyze(request, AbortSignal)` returning COMPLETE, PARTIAL or UNAVAILABLE, normalized facts and bounded diagnostic codes.

Supported fact kinds: DEFINITION, REFERENCE, BINDING, RELATION. Definitions distinguish IMPLEMENTATION / DECLARATION_ONLY / UNKNOWN. Relations distinguish STATIC_RESOLVED / STATIC_INFERRED / UNKNOWN; an unknown relation has a null target. A resolved symbol or signature is not necessarily a runtime implementation.

Every fact is bound to an allowed relative path, SHA-256 and inclusive 1-based line range. Normalize external URI/offset encodings; the contract does not promise exact callsite columns. Out-of-snapshot source/target ranges are rejected.

[definition-connector.ts](../examples/semantic/definition-connector.ts) is a tested normalizer over your DefinitionClient. It is not a shipped external analyzer or transport. Supply your client in trusted host code, then:

```typescript
const connector = createDefinitionConnector(client);
const engine = await ContextEngine.open(projectRoot, {
  config: {
    retrieval: { backend: "hybrid-native" },
    hybrid: { symbolResolution: "scoped", enableVector: false },
    semantic: { enabled: true, providers: ["native", client.id] }
  },
  semanticProviders: [connector]
});
try {
  await engine.reindex();
  const report = await engine.observeSemantics({
    analysisConfig: { target: "your-target", features: ["your-feature"] }
  });
} finally {
  engine.close();
}
```

semanticProviders registers trusted code; semantic.providers selects IDs. The built-in native ID cannot be replaced. Unselected providers are not invoked; missing IDs report UNAVAILABLE independently of Native indexing.

For a standalone host, SemanticProviderRegistry exposes register/list/observe. That lower-level registry validates source/fact shapes and hashes; its caller is responsible for workspace authorization and capturing the snapshot. ContextEngine adds inventory/path/SHA/race checks.

## Identity, failures and trust

Request identity includes projectId, sourceSnapshot and analysisConfigSha256. Include dependency/configuration inputs or their pinned identities; hidden analyzer reads cannot be verified by this SDK. Go build tags/GOOS/GOARCH and Rust cfg/features/target affect analysis. v0 does not discover external dependencies.

Native requires an explicit refresh in the current process, a matching index fingerprint and complete current indexed-source closure. Its capability bindings=false is deliberate: no complete point-aware Binding Model is advertised. It emits definitions and aggregated CALLS/REFERENCES/INHERITS relations from existing Native data.

Provider observations may be COMPLETE, PARTIAL, UNAVAILABLE, TIMEOUT, ERROR, INVALID or STALE. Failures contain no fabricated UNKNOWN facts. Schema/capability/path/SHA/range/quota failures reject the entire provider response. Source edits during analysis discard successful facts as STALE. Automatically omitted binary/unreadable/redacted inputs mark successful observations PARTIAL; an explicitly requested unavailable input fails before provider invocation.

All observations retain INFERRED / UNVERIFIED / trusted=false. COMPLETE describes the response for accepted inputs, not proof of whole-project completeness, correct dispatch or coding acceptance. Results are returned to the caller; no automatic raw logs/ledger entries are added.

**The registry is not an OS sandbox.** Registered JavaScript is trusted code in the host process. Timeouts bound cooperative asynchronous work, not blocking CPU loops. External-process cancellation/kill, filesystem/network/memory limits and build-script/proc-macro policy belong to the connector host. Project code/checkpoints/config must not be interpreted as commands.

Required tests: unavailable tool, timeout/crash, duplicate IDs, unsupported capabilities, wrong source/target hashes/ranges/paths, stale/config/dependency inputs, quotas and unchanged Native/Evidence/recovery authority. Run typecheck, test:public and build. The current [validation](semantic-provider-api-validation.md) covers the v0 boundary, not external-engine semantic quality or resolver Gate C.
