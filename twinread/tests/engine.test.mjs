import {test} from 'node:test';
import assert from 'node:assert/strict';
import {evaluate,fixture} from '../scripts/cases.mjs';
import {readFileSync as read} from 'node:fs';
const check=(s,encoding='auto',key=0)=>TwinRead.inspect(Buffer.from(s),{encoding,key});
const has=(r,code)=>r.findings.some(f=>f.code===code);
const marked=s=>Buffer.from('\uFEFF'+s);

test('21 bytes, two strict decoders, three outcomes',()=>{
  assert.equal(fixture.length,21);
  assert.deepEqual(evaluate().map(x=>x.keys),[[],['é','É'],['茅','脡']]);
  assert.equal(check(fixture).witness.hex,'c3 a9 2c 33 0d 0a c3 89 2c 35 0d 0a');
  assert.deepEqual(check(fixture).rows,[]);
  for(const label of ['utf-8','gb18030'])
    assert.deepEqual(check(fixture,label).rows.map(x=>x[1]),['3','5']);
});
test('plain ASCII shares a single interpretation',()=>{
  const r=check('sku,qty\nA01,6\nx,0');
  assert.deepEqual([r.decision,r.encoding,r.rules],['PASS','ascii',['sameoutput','clearcheck']]);
});
test('UTF-8 BOM chooses a valid reading and cannot be silently overridden',()=>{
  const b=Buffer.concat([Buffer.from('efbbbf','hex'),fixture]);
  assert.equal(check(b).decision,'REVIEW');
  assert.equal(check(b).witness.byteOffset,12);
  assert.ok(has(check(b,'gb18030'),'bomconflict'));
  assert.ok(has(check(Buffer.from('efbbbfc5a3c4cc','hex')),'bomconflict'));
});
test('actual GB18030 bytes for 牛奶 and an invalid explicit UTF-8 read',()=>{
  const b=Buffer.concat([Buffer.from('sku,item\nA,'),Buffer.from('c5a3c4cc','hex')]);
  assert.equal(check(b).encoding,'gb18030');
  assert.equal(check(b).rows[0][1],'牛奶');
  assert.ok(has(check(b,'utf-8'),'decodefault'));
});
test('neither decoder accepts FF, replacement and midstream BOM are held',()=>{
  for(const b of [Buffer.from([255]),marked('sku,name\nA,\ufffd'),marked('s,q\na,\ufeffgood')])
    assert.ok(has(check(b),'decodefault'));
});
test('single valid UTF-8 candidate and decoder fallback limits',()=>{
  const r=check('sku,qty\n茶,1');
  assert.equal(r.encoding,'utf-8');
  assert.ok(r.rules.includes('singlevalid'));
  assert.throws(()=>check('s,q\nA,1','big5'));
});
test('a first difference beyond the preview still appears in both windows',()=>{
  const prefix='sku,note\nP,'+'x'.repeat(550);
  const r=check(prefix+'茶叶');
  assert.equal(r.witness.byteOffset,prefix.length);
  assert.match(r.candidates[0].preview,/茶叶/);
  assert.ok(r.candidates.every(x=>x.preview.length<=400));
});
test('line breaks, escaped quotes, empty final field and record numbers',()=>{
  const r=check('sku,name,qty\r\n"A","B""C,\r\nQ",\r\nA,D,3\r\n');
  assert.deepEqual(r.rows,[['A','B"C,\r\nQ',''],['A','D','3']]);
  assert.deepEqual(r.findings.map(f=>f.row),[2,3]);
});
test('ragged, truncated and malformed input never produces a partial import',()=>{
  for(const s of ['a,b\n1','a,b\n1,2,3','a,b\n"open,x','a,b\na"b,c','a,b\n"x"y,z','sku','a,b','a, \nx,3','a,A\nx,3','x\ty\n1\t2']){
    const r=check(s);
    assert.ok(has(r,'recordshape'),s);
    assert.equal(r.rows.length,0);
  }
});
test('inspect the selected column and reject an absent column',()=>{
  const b='item,code\nA,42\nA,43\n';
  assert.equal(check(b).decision,'REVIEW');
  assert.equal(check(b,'auto',1).decision,'PASS');
  assert.equal(check(b,'auto',2).decision,'HOLD');
});
test('exact and folded repeats may overlap, all source keys survive',()=>{
  const ids=['A','A','Ａ',' a ','a','B'];
  const r=check(marked('sku,qty\n'+ids.map(s=>s+',3').join('\n')));
  assert.deepEqual(r.rows.map(x=>x[0]),ids);
  assert.deepEqual(r.findings.filter(f=>f.code==='exactrepeat').map(f=>f.row),[2,3]);
  assert.deepEqual(r.findings.filter(f=>f.code==='foldcollision').map(f=>f.row),[2,3,4,5,6]);
  assert.ok(has(r,'keyform'));
});
test('zeros, long IDs, scientific notation, invisibles and blanks',()=>{
  const r=check(marked('sku,qty\n00017,1\n123456789012345678,2\n1.0e+05,3\nX\u200B,4\n,5\n'));
  assert.deepEqual(r.findings.map(f=>f.code),['textonly','textonly','textonly','keyform','blankkey']);
  assert.equal(r.rows[1][0],'123456789012345678');
});
test('hard byte limits and binary input',()=>{
  for(const b of [[],[0],[255,254],Buffer.alloc(2097153,65)]) assert.ok(has(check(b),'filebounds'));
});
test('10,000 records are supported and 10,001 held',()=>{
  const rows=Array.from({length:10000},(_,i)=>'T'+i+',2\n').join('');
  assert.equal(check('sku,q\n'+rows).decision,'PASS');
  assert.ok(has(check('sku,q\n'+rows+'x,1'),'recordshape'));
});
test('50 column and field length boundaries',()=>{
  const row=Array.from({length:50},(_,i)=>'H'+i).join(',');
  assert.equal(check(row+'\n'+row).decision,'PASS');
  assert.ok(has(check(row+',extra\n'+row+',1'),'recordshape'));
  assert.equal(check('s,q\nA,'+'b'.repeat(32768)).decision,'PASS');
  assert.ok(has(check('s,q\nA,'+'b'.repeat(32769)),'recordshape'));
});
test('every returned code has a corresponding rule in the open pack',()=>{
  const code=read('engine.js','utf8');
  const docs=['dualvalid','foldcollision','clearcheck','explicitchoice','records','transport']
    .map(n=>read('rules/'+n+'.md','utf8')).join('\n');
  for(const m of code.matchAll(/(?:stop|flag|r\.rules\.push)\('([a-z]+)'/g)) assert.ok(docs.includes(m[1]),m[1]);
});
