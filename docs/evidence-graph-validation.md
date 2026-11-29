# Evidence Graph v1 — validation

26 ноября 2026. Local-only experimental branch `feat/evidence-graph-v1`, exact parent tag `v0.1.0-alpha.3` (`dc70d75b003f70e7ddddb0a6c32b2d68c3a0e05d`). [Design/API/limits](evidence-graph-v1.md).

The original working directory had no Git commits or tags. Implementation uses a separate clone of the published tag, preserving the existing development workspace and private benchmark archives. No local experimental changes were silently included in the alpha baseline.

## Result

| Check | Baseline alpha.3 | Feature branch |
| --- | --- | --- |
| `npm run typecheck` | PASS | PASS |
| `npm test` | 181/181 PASS | 189/189 PASS |
| `npm run build` | PASS | PASS |
| `npm run smoke:pi` | PASS | PASS |
| `git diff --check` | clean | clean |

Pi smoke uses the real pinned Pi 1.5.0 loader, checks observe-only prompt/tool preservation and tool/command lifecycle, and makes no model request. Tests run against the isolated checkout's own lockfile installation, not the development workspace's node_modules.

Eight new regression scenarios are included in the normal public test runner:

1. Experimental off creates no projection tables and leaves Task State/default observe-only unchanged; unavailable Native backend is explicit.
2. Actual Python/TypeScript AST definitions/calls, SHA-bound source expansion, strict authority schema, and identical canonical output after discarding the projection and force-rebuilding Native Index.
3. A deliberately incomplete quantity validator passes a real registered numeric-only public check while accepting a wrong type. Graph requirement satisfaction remains UNKNOWN; check evidence is separately scoped. An external edit invalidates source/receipt and cursors.
4. Restart, other sessions and branch switching cannot restore live verification from cached references or read another projection scope.
5. Dependency edits invalidate static relationship assumptions; logical ID survives a source edit while version ID changes; rename creates a new entity and missing source is explicit.
6. Missing Ledger original produces UNKNOWN/incomplete; modified serialized authority is rejected.
7. Bound pagination/response bytes, claim quota, invalid limits, path/symlink isolation and inert prompt-like source text. Symlink assertions report NOT RUN if Windows denies link creation.
8. A source race during rebuild, an already-aborted signal and snapshot byte quota leave the previously published head intact.

New files: core `evidence/{contracts,canonical,builder,index}.ts`, `tests/evidence-graph.test.ts`, design and validation documents. The root core index exports the host-only class/types; README identifies the experimental branch; the public test list includes the new tests. No runtime dependency, version, verification policy, parser, CWS/compaction hook, Pi tool or MCP surface changed.

## Limits and next gate

This is a deterministic integrity/feasibility result on authored fixtures, not an IR or coding-quality benchmark. The current implementation projects existing structural facts and explicit requirement targets. It has no semantic quantity-validation detector, entailment engine, new graph traversal, model-proposal ingestion, full historical source archive or physical disk quota. The Native refresh phase retains its own cooperative limits. The new API is intentionally not connected to automatic recovery.

Offline retrieval benchmark: **COMPLETED**, [results and limits](evidence-graph-benchmark.md). Four fresh repetitions per arm: current 48/48, combined 48/48, projection-only 32/48; combined adds query latency with no quality gain on this authored set. These are twelve distinct query/state cases per arm, not 48 independent coding tasks. New LLM/coding/compaction/cross-agent benchmarks: **NOT RUN**. Claimed token savings or prevention of reasoning loops: **NONE**. npm/GitHub publication: **NOT RUN**.

Next concrete gate: address bounded evidence metadata resolution/missing diagnostics and repeated freshness work, retaining the current integrity guards. Re-evaluate against a new preregistered set with real context pressure before deciding on an opt-in read tool or recovery integration. Existing recovery diagnosis remains a separate task.
