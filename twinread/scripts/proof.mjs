// A fresh box build, stdio MCP query per decision rule, portable CLI export and replay.
import {readFileSync as read,writeFileSync as write,mkdtempSync,mkdirSync,copyFileSync,existsSync} from 'node:fs';
import {spawn,spawnSync} from 'node:child_process';
import {createInterface} from 'node:readline';
import {resolve,join} from 'node:path';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {evaluate,fixture} from './cases.mjs';

const tmp=mkdtempSync(resolve('.run-'));
const out=join(tmp,'box'), config=join(tmp,'config.json'), mount=join(out,'knolo-mcp-shared.json');
const file=(name)=>join(tmp,name);
const save=(p,x)=>write(p,JSON.stringify(x,null,2)+'\n');
const json=p=>JSON.parse(read(p,'utf8'));
const hash=b=>createHash('sha256').update(b).digest('hex');
const run=(tool,args,input,negative=false)=>{
  const bin=resolve('node_modules','@knolo',tool,'bin',tool==='cli'?'knolo.mjs':'knolo-'+tool+'.mjs');
  const r=spawnSync(process.execPath,[bin,...args],{encoding:'utf8',input,timeout:30000,
    env:{...process.env,HOME:tmp,USERPROFILE:tmp,GROK_HOME:tmp,KNOLO_BOX_AUTO_REBUILD:'0'}});
  if(r.error) throw r.error;
  if(negative) { assert.ok(r.status>0 && !r.stdout.trim(), r.stderr); return; }
  if(r.status!==0) throw Error(tool+' '+args[0]+' failed: '+r.stderr+' '+r.stdout);
  return r.stdout.trim();
};
const receipt=(...args)=>run('cli',['receipt',...args]);
save(config,{output:out,grokHome:process.cwd(),agents:['twinread'],agentId:'twinread',
  sessionId:'fixture',autoRebuild:false,scopes:{
    files:{roots:[resolve('rules')]},skills:{roots:[]},memory:{roots:[]},transcripts:{roots:[]}
  }});
run('box',['build','--config',config]);
const pins=json(join(out,'pins.json'));
assert.deepEqual(Object.keys(pins.scopes),['files']);
assert.deepEqual(pins.skipped,[]);
const {sha256,stateRoot}=pins.scopes.files;
const img=join(out,'files.v5');
assert.equal(hash(read(img)),sha256);
const results=evaluate();
const queries=[...new Set(results.flatMap(x=>x.rules))];
const calls=[{id:1,method:'initialize',params:{protocolVersion:'2025-11-25',capabilities:{},clientInfo:{name:'twinread',version:'1.0.0'}}},
  {method:'notifications/initialized'}, ...queries.map((query,i)=>({id:i+2,method:'tools/call',
  params:{name:'knolo_search',arguments:{query,imageIds:['files'],limit:5}}}))];
async function stdio() {
  const server=spawn(process.execPath,[resolve('node_modules/@knolo/mcp/bin/knolo-mcp.mjs'),'--config',mount],
    {stdio:['pipe','pipe','inherit'],env:{...process.env,HOME:tmp,USERPROFILE:tmp,GROK_HOME:tmp}});
  const lines=createInterface({input:server.stdout})[Symbol.asyncIterator]();
  const timer=setTimeout(()=>server.kill(),30000);
  const replies=[];
  try {
    for(const call of calls) {
      server.stdin.write(JSON.stringify({jsonrpc:'2.0',...call})+'\n');
      if(!call.id) continue;
      for(;;) {
        const line=await lines.next();
        if(line.done) throw Error('MCP stream ended before reply '+call.id);
        const r=JSON.parse(line.value);
        if(r.id!==call.id) continue;
        assert.ok(!r.error,JSON.stringify(r.error));
        replies.push(r);
        break;
      }
    }
  } finally {
    clearTimeout(timer);
    server.stdin.end();
    server.kill();
  }
  return replies;
}
const replies=await stdio();
const report={fixtureHex:fixture.toString('hex'),fixtureSha256:hash(fixture),byteOffset:9,sha256,stateRoot,results,evidence:{}};
const product=file('evidence');
mkdirSync(product);
copyFileSync(img,join(product,'twinread.v5'));
copyFileSync(join(out,'policy.json'),join(product,'policy.json'));
for(const [i,query] of queries.entries()) {
  const response=replies.find(x=>x.id===i+2);
  const s=response?.result?.structuredContent;
  if(!s||response.result.isError) throw Error(JSON.stringify(response||replies));
  assert.equal(s.hits.length,1);
  const hit=s.hits[0];
  assert.equal(hit.stateRoot,stateRoot);
  assert.ok(JSON.stringify(hit).includes('rules/'+query+'.md'));
  const bundle=join(product,query+'.json');
  receipt('export',hit.receiptId,'--config',mount,'--redact','--out',bundle);
  const verify=receipt('verify',bundle,'--pack',img);
  const cite=JSON.parse(receipt('cite',bundle,'--pack',img));
  assert.equal(cite.pack.stateRoot,stateRoot);
  assert.equal(cite.pack.byteSha256,sha256);
  assert.equal(cite.bundleSha256,'sha256-'+hash(read(bundle)));
  report.evidence[query]={verify:JSON.parse(verify),cite};
  console.log(query,JSON.parse(verify).integrity,cite.bundleSha256);
}
// Check that a corrupted local copy cannot emit a successful citation.
const changed=Buffer.from(read(img)); changed[changed.length-1]^=1;
write(file('changed.v5'),changed);
run('cli',['receipt','cite',join(product,'dualvalid.json'),'--pack',file('changed.v5')],undefined,true);
save(join(product,'report.json'),report);
console.log('Changed image rejected. Clean replay in '+product);
if(existsSync('evidence/report.json')) {
  const published=json('evidence/report.json');
  assert.equal(published.sha256,sha256);
  assert.equal(published.stateRoot,stateRoot);
  assert.equal(published.fixtureSha256,hash(fixture));
  assert.equal(published.fixtureHex,fixture.toString('hex'));
  assert.equal(published.byteOffset,9);
  assert.deepEqual(published.results,results);
  assert.deepEqual(read('evidence/twinread.v5'),read(img));
  assert.deepEqual(json('evidence/policy.json'),json(join(out,'policy.json')));
  for(const q of queries) {
    const args=['evidence/'+q+'.json','--pack','evidence/twinread.v5'];
    const prev=json(args[0]).receipt;
    const current=json(join(product,q+'.json')).receipt;
    assert.equal(prev.query,q);
    assert.equal(prev.hitCount,1);
    assert.deepEqual(prev.queryResult.hits,current.queryResult.hits);
    assert.deepEqual(JSON.parse(receipt('verify',...args)),published.evidence[q].verify);
    assert.deepEqual(JSON.parse(receipt('cite',...args)),published.evidence[q].cite);
  }
  console.log('All published receipts replayed.');
}
