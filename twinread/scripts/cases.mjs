import '../engine.js';
import assert from 'node:assert/strict';
export const fixture = Buffer.from('736b752c7174790d0ac3a92c330d0ac3892c350d0a','hex');
export function evaluate() {
  const specs = [
    ['auto','HOLD',['dualvalid']],
    ['utf-8','REVIEW',['explicitchoice','foldcollision']],
    ['gb18030','PASS',['explicitchoice','clearcheck']]
  ];
  return specs.map(([encoding,decision,rules])=>{
    const r=TwinRead.inspect(fixture,{encoding});
    assert.equal(r.decision,decision);
    assert.deepEqual(r.rules,rules);
    assert.equal(r.witness.byteOffset,9);
    return {encoding,decision,keys:r.rows.map(row=>row[0]),rules:r.rules};
  });
}
if(process.argv[1]?.endsWith('cases.mjs')) console.log(JSON.stringify(evaluate(),null,2));
