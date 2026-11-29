# Graph research: public reproduction limits

Alpha.4 includes opt-in Evidence Graph, Scoped Resolver v5 and Semantic Provider API v0. Research baselines and negative results remain immutable. Graph Quality is PARTIAL: the latest successful measurements are corrected-on-spent regression, not new unseen validation or coding acceptance.

The sanitized public repository contains authored source/gold corpora, reviewed manifests, frozen evaluators, deterministic tests and eight historical target-resolution reports. It deliberately does not import the research Git history or private raw .bench observations.

```sh
npm run test:public
npm run test:graph
npm run test:evaluation
```

- test:public checks current runtime behavior, cache invalidation, Native/Evidence authority/isolation and the Semantic Provider boundary.
- test:graph checks eight immutable report SHA values, source/gold hashes, primary target scores against frozen gold and aggregate arithmetic. Original FAIL results must stay FAIL. It does not reconstruct withheld raw observations, independently re-prove every claim derivation, or run an analyzer/model.
- test:evaluation preserves the older 33-file published inventory, MCP scoring and token/acceptance arithmetic. It is not a new CRM hidden-oracle run.

The historical graph run/verify wrappers and reports retain their original commit pins. Some commands require private research commits or generated .bench artifacts and **cannot run unchanged from this sanitized public history**. Their historical protocol text has not been rewritten. Use the public commands above for saved-artifact checks. A new producer run needs a new explicit freeze and fresh workspaces; it must not overwrite an old report or be labelled the original held-out.

Evidence Graph retrieval benchmarks and timing reports also describe their original environments. Neither matching Native/Graph lineage nor a current SHA independently establishes semantic correctness. New unseen resolver Gate C, external SCIP/LSP/Compiler API quality and coding/token-efficiency experiments remain separate milestones.
