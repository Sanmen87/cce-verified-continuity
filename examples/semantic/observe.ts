// Trusted SDK host example. Normal indexing is explicit; observation never updates the index.
import {readFile} from 'node:fs/promises';
import {ContextEngine} from '../../packages/core/src/index.ts';
import {parseJson} from '../../packages/core/src/config.ts';
const [root,configFile]=process.argv.slice(2);
if(!root||!configFile)throw Error('Usage: observe.ts <project-root> <trusted-config.json>');
const config=parseJson(await readFile(configFile,'utf8')),engine=await ContextEngine.open(root,{config});
try{
 if(engine.config.semantic.enabled)await engine.reindex();
 const report=await engine.observeSemantics();
 // No source bodies are printed; results contain relative source ranges and hashes.
 process.stdout.write(JSON.stringify(report,null,2)+'\n');
}finally{engine.close();}
