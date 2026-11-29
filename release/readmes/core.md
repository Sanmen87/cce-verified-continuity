# CCE core — experimental alpha

Local AST/FTS/graph, bounded context, source hashes, checkpoints and verified task state. Compiled ESM and TypeScript declarations are included. Requires Node >=22.19.0, Git and ripgrep; no Pi or model download.

```js
import { ContextEngine } from '@sanmen87/core';
const engine = await ContextEngine.open('.');
try { console.log(await engine.searchCode('MyFunction')); } finally { engine.close(); }
```

See bundled QUICKSTART.md. Default observe-only; lifecycle and vector retrieval require explicit opt-in. CWS can be disabled with `lifecycle.currentWorkEnabled: false`. No proven general token savings, coding advantage or automatic loop prevention. Adapter-support internal exports are unstable.

Alpha.4 adds opt-in Evidence Graph/Scoped Resolver v5 and the manual Semantic Provider API v0. `ContextEngine.observeSemantics()` is disabled by default; trusted implementations register via semanticProviders and configured IDs select observations. No automatic graph/recovery merge or external analyzer execution. [Setup and connector authoring](https://github.com/Sanmen87/cce-verified-continuity/blob/main/docs/semantic-providers.md), [русская инструкция](https://github.com/Sanmen87/cce-verified-continuity/blob/main/docs/semantic-providers.ru.md).

Apache-2.0 for original CCE code; incorporated MIT notices retained.
