import {readFileSync,writeFileSync,existsSync} from 'node:fs';
import {join} from 'node:path';
import assert from 'node:assert/strict';

const out = process.argv[2];
assert(out, 'Pass the build directory');
const src = readFileSync('beneficiary.js','utf8').replaceAll('\r\n','\n');
const base = 'https://raw.githubusercontent.com/hababi-dev/beneficiary-autofill/release/';
const meta = src.match(/^\/\/ ==UserScript==\n[\s\S]*?^\/\/ ==\/UserScript==$/m)?.[0];
assert(meta && src.startsWith(meta), 'Missing userscript header');
const values = key => [...meta.matchAll(new RegExp('^// @'+key+' +(.+)$','gm'))].map(m=>m[1].trim());
assert.deepEqual(values('match'),['https://*.alahliecorp.com/*']);
assert.deepEqual(values('grant'),['none']);
assert.deepEqual(values('namespace'),['http://tampermonkey.net/']);
assert.deepEqual(values('name'),['Auto Fill Bank Beneficiary (Custom Daily Schedule & Always USD)']);
assert.deepEqual(values('updateURL'),[base+'beneficiary.meta.js']);
assert.deepEqual(values('downloadURL'),[base+'beneficiary.user.js']);
assert.deepEqual(values('version'),['3.3.0']);
assert(!/^\/\/\s*@(require|connect|include|resource)\b/m.test(meta));
const previous = join(out,'previous.meta.js');
let patch = 0;
if (existsSync(previous)) {
    const m = readFileSync(previous,'utf8').match(/^\/\/ @version +3\.3\.(\d+)\s*$/m);
    assert(m,'Unexpected previous version');
    patch = Number(m[1]);
}
const version = '3.3.'+(patch+1);
const header = meta.replace(/^(\/\/ @version +)3\.3\.0$/m,(_,key)=>key+version);
const label = '<span id="version">3.3.0</span>';
assert.equal(src.split(label).length,2);
const code = header + src.slice(meta.length).replace(label,label.replace('3.3.0',version));
writeFileSync(join(out,'beneficiary.user.js'),code);
writeFileSync(join(out,'beneficiary.meta.js'),header+'\n');
console.log('Release '+version);
