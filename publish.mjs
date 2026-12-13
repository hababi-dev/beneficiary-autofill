import {execFileSync} from 'node:child_process';
import {mkdtempSync,rmSync,realpathSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,basename,dirname} from 'node:path';
import assert from 'node:assert/strict';

// Only read the source as data. Never check out or run remote code.
const remote = 'https://github.com/hababi-dev/beneficiary-autofill.git';
const base = 'https://raw.githubusercontent.com/hababi-dev/beneficiary-autofill/release/';
const temp = mkdtempSync(join(tmpdir(), 'beneficiary-publish-'));
const env = {...process.env,
    GIT_AUTHOR_NAME:'hababi-dev', GIT_COMMITTER_NAME:'hababi-dev',
    GIT_AUTHOR_EMAIL:'hababi-dev@users.noreply.github.com',
    GIT_COMMITTER_EMAIL:'hababi-dev@users.noreply.github.com'};
function git(args,input) {
    return execFileSync('git',['-c','credential.username=hababi-dev',...args],
        {cwd:temp,env,input,encoding:'utf8',timeout:90000,windowsHide:true,stdio:['pipe','pipe','inherit']});
}
function publish(){
    git(['init','-q','--bare']);
    git(['fetch','--quiet','--no-tags','--depth=1',remote,'+refs/heads/*:refs/remotes/origin/*']);
    const main='refs/remotes/origin/main', release='refs/remotes/origin/release';
    const head=git(['rev-parse','--verify',main]).trim();
    const parent=git(['for-each-ref','--format=%(objectname)',release]).trim();
    const src=git(['show',head+':beneficiary.js']).replaceAll('\r\n','\n');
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
    const label = '<span id="version">3.3.0</span>';
    assert.equal(src.split(label).length,2);
    function build(patch){
        const version = '3.3.'+patch;
        const header = meta.replace(/^(\/\/ @version +)3\.3\.0$/m,(_,key)=>key+version);
        const code = header + src.slice(meta.length).replace(label,label.replace('3.3.0',version));
        return {version,code,header:header+'\n'};
    }
    let patch = 0;
    if(parent){
        const previous=git(['show',parent+':beneficiary.meta.js']);
        const m = previous.match(/^\/\/ @version +3\.3\.(\d+)\s*$/m);
        assert(m,'Unexpected previous version');
        patch = Number(m[1]);
        const current=build(patch);
        if (current.code===git(['show',parent+':beneficiary.user.js']) && current.header===previous){
            console.log('Already current: '+current.version);
            return;
        }
    }
    const {version,code,header}=build(patch+1);
    execFileSync(process.execPath,['--check','-'],{input:code,encoding:'utf8',cwd:temp,windowsHide:true});
    const blob=text=>git(['hash-object','-w','--stdin'],text).trim();
    const entries='100644 blob '+blob(header)+'\tbeneficiary.meta.js\n100644 blob '+blob(code)+'\tbeneficiary.user.js\n';
    const tree=git(['mktree'],entries).trim();
    const revision=git(['commit-tree',tree,...(parent?['-p',parent]:[]),'-m','Release '+version+' from '+head.slice(0,12)]).trim();
    assert.equal(git(['ls-remote',remote,'refs/heads/main']).split('\t')[0],head,'Source changed during build. Retry.');
    git(['push',remote,revision+':refs/heads/release']);
    assert.equal(git(['ls-remote',remote,'refs/heads/release']).split('\t')[0],revision,'Could not confirm release');
    console.log('Published '+version+'\n'+base+'beneficiary.user.js');
}
try { publish(); } finally {
    const actual = realpathSync(temp);
    if (dirname(actual) === realpathSync(tmpdir()) && /^beneficiary-publish-[a-zA-Z0-9]{6}$/.test(basename(actual))) {
        rmSync(actual,{recursive:true,force:true});
    }
}

