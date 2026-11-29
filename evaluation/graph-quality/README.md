# Graph Quality — first dev audit

Four original Python/TypeScript projects, manual source annotations and a model-free evaluator. This is a partial development audit, not a held-out gate or evidence of runtime correctness. Native/Evidence Graph are measured unchanged before fallback implementation.

- [Coverage and matching units](coverage-matrix.md)
- [Frozen protocol](protocol.md)
- [Source/gold manifest](manifest.json), [gold JSON Schema](gold.schema.json)

From the repository root, with dependencies installed:

```sh
node --experimental-strip-types --test scripts/graph-quality/evaluate.test.ts
# Commit clean corpus/evaluator/producer before first observation:
node --experimental-strip-types scripts/graph-quality/run.ts --prepare
node --experimental-strip-types scripts/graph-quality/run.ts --dev
node --experimental-strip-types scripts/graph-quality/report.ts
```

The driver makes fresh workspaces/indexes and validates frozen SHA-256 inputs; gold is never passed to the producer collector. Raw observations and execution records stay in ignored `.bench`. The report exports denominators, failures, producer diagnostics and hashes without private paths. Existing summaries are not overwritten; to reproduce after publication, pass a new output path to report.ts, e.g. `.bench/graph-quality-dev-reproduction.json`. [First dev results](dev-results.json) are recorded after the frozen initial run. Held-out: **NOT PREPARED / NOT RUN**.

`author-dev.mjs` records the original hand-authored source/labels. It is not needed to run the audit and refuses to overwrite existing files. `synthetic.ts` makes ideal observations only for evaluator unit tests; it is never a Native baseline. Gold is independent of extractor output, but authored/reviewed by the same author as the fixtures: **no blind external review**.
