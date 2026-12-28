import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, readdirSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';

const phpAvailable=spawnSync('php',['-v']).status===0;
const script=resolve('scripts/publish-editorial.php');
const image=Buffer.from('UklGRkQAAABXRUJQVlA4TDcAAAAvr0SdAAfQ//73v/8BIUHi//U2Ivqf8Z///Oc///nPf/7zn//85z//+c9//vOf//znP//5z/9zAA==','base64');
function setup(t) {
  const root=mkdtempSync(join(tmpdir(),'journal-publisher-'));t.after(()=>rmSync(root,{recursive:true,force:true}));
  const site=join(root,'site'),batch=join(root,'batch'),backups=join(root,'backups');
  for(const x of [join(site,'api'),join(site,'uploads'),join(site,'seo-pages','blog'),join(batch,'covers')])mkdirSync(x,{recursive:true});
  const store=join(site,'api','posts.json'),old=[{slug:'existing',title:'Keep original',status:'draft',content:'Original content',extra:true}];
  writeFileSync(store,JSON.stringify(old));const oldBytes=readFileSync(store);
  const body=Array.from({length:4},(_,i)=>'<h2>Section '+i+'</h2><p>'+'A hypothetical business example used for unit tests in the journal publisher. '.repeat(18)+'</p>').join('')+'<p><a href="https://example.com/a">A</a><a href="https://example.com/b">B</a><a href="/contact">Contact</a></p>';
  function article(slug='new-guide'){const imageFile='covers/'+slug+'.webp';writeFileSync(join(batch,imageFile),image);return {slug,title:'Example article '+slug,excerpt:'A substantive test description for editorial validation.',category:'Business',readTime:'4 min read',imageAlt:'Original illustration',imageCredit:'Arlotech',imageLicense:'Original',content:body,imageFile,imageSha256:createHash('sha256').update(image).digest('hex')}}
  const doc={version:1,mode:'publish',batch_id:'2027-01-01',articles:[article()]};
  function run(){writeFileSync(join(batch,'manifest.json'),JSON.stringify(doc));return spawnSync('php',[script,'--batch',batch,'--site-root',site,'--backup-dir',backups],{encoding:'utf8'});}
  function unchanged(){assert.deepEqual(readFileSync(store),oldBytes);assert.deepEqual(readdirSync(join(site,'uploads')),[]);assert.equal(existsSync(backups),false);}
  return {root,site,batch,backups,store,old,oldBytes,doc,article,run,unchanged};
}
test('PHP journal publisher probes without modifying data',{skip:!phpAvailable},t=>{const x=setup(t);x.doc.mode='probe';x.doc.articles=[];const r=x.run();assert.equal(r.status,0,r.stderr);assert.equal(JSON.parse(r.stdout).writes,0);x.unchanged();});
test('PHP journal publisher adds a post and cover, backs up and skips an exact retry',{skip:!phpAvailable},t=>{const x=setup(t);let r=x.run();assert.equal(r.status,0,r.stderr);assert.deepEqual(JSON.parse(r.stdout).created,['new-guide']);let all=JSON.parse(readFileSync(x.store));assert.deepEqual(all.slice(1),x.old);assert.equal(all[0].author,'Christopher Segun Ekundayo');assert.equal(all[0].status,'published');assert.equal(readdirSync(join(x.site,'uploads')).length,1);assert.deepEqual(readFileSync(join(x.backups,readdirSync(x.backups)[0])),x.oldBytes);const previous=readFileSync(x.store);r=x.run();assert.equal(r.status,0,r.stderr);assert.deepEqual(JSON.parse(r.stdout).skipped,['new-guide']);assert.deepEqual(readFileSync(x.store),previous);assert.equal(readdirSync(x.backups).length,1);});
test('PHP journal rejects existing draft or legacy routes',{skip:!phpAvailable},t=>{const x=setup(t);x.doc.articles=[x.article('existing')];assert.notEqual(x.run().status,0);x.unchanged();x.doc.articles=[x.article('historical')];writeFileSync(join(x.site,'seo-pages','blog','historical.html'),'Legacy');assert.notEqual(x.run().status,0);x.unchanged();});
test('PHP journal rejects duplicate batch slug and dangerous HTML',{skip:!phpAvailable},t=>{const x=setup(t);x.doc.articles.push(x.doc.articles[0]);assert.notEqual(x.run().status,0);x.unchanged();x.doc.articles.pop();x.doc.articles[0].content+='<script>alert(1)</script>';assert.notEqual(x.run().status,0);x.unchanged();});
test('PHP journal rejects unsafe link and mismatched cover digest',{skip:!phpAvailable},t=>{const x=setup(t);const orig=x.doc.articles[0].content;x.doc.articles[0].content+='<a href="javascript:alert(1)">bad</a>';assert.notEqual(x.run().status,0);x.unchanged();x.doc.articles[0].content=orig;x.doc.articles[0].imageSha256='0'.repeat(64);assert.notEqual(x.run().status,0);x.unchanged();});
test('PHP journal rejects conflict with an owner-edited auto-published post',{skip:!phpAvailable},t=>{const x=setup(t);let r=x.run();assert.equal(r.status,0,r.stderr);let data=JSON.parse(readFileSync(x.store));data[0].content='Owner edit';writeFileSync(x.store,JSON.stringify(data));const bytes=readFileSync(x.store);assert.notEqual(x.run().status,0);assert.deepEqual(readFileSync(x.store),bytes)});
