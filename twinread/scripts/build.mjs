import {readFileSync as read, writeFileSync as write} from 'node:fs';
import assert from 'node:assert/strict';
const html=read('ui.html','utf8');
const slot='/*ENGINE*/';
assert.equal(html.split(slot).length,2);
const built=html.replace(slot,()=>read('engine.js','utf8'));
assert.ok(!/<script[^>]*\bsrc=|<link[^>]*\bhref=|\bfetch\(|XMLHttpRequest|navigator\.sendBeacon/i.test(built));
if(process.argv.includes('--check')) assert.equal(read('TwinRead.html','utf8'),built);
else write('TwinRead.html',built);
